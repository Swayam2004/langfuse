import { useMemo, useState } from "react";
import { DataTable } from "@/src/components/table/data-table";
import { DataTableControlsProvider } from "@/src/components/table/data-table-controls";
import { ResizableFilterLayout } from "@/src/components/table/resizable-filter-layout";
import { DataTableToolbar } from "@/src/components/table/data-table-toolbar";
import { type LangfuseColumnDef } from "@/src/components/table/types";
import { LocalIsoDate } from "@/src/components/LocalIsoDate";
import TableLink from "@/src/components/table/table-link";
import useProjectIdFromURL from "@/src/hooks/useProjectIdFromURL";
import useColumnVisibility from "@/src/features/column-visibility/hooks/useColumnVisibility";
import { api } from "@/src/utils/api";
import { createColumnHelper } from "@tanstack/react-table";
import { formatIntervalSeconds } from "@/src/utils/dates";
import { type OrderByState } from "@langfuse/shared";
import {
  AgentsFilterSidebar,
  type AgentsFacetFilters,
} from "@/src/features/agents/components/agents-filter-sidebar";

type AgentRow = {
  name: string;
  traceCount: number;
  lastSeenAt: Date;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  errorCount: number;
};

const formatLatency = (ms: number | null) =>
  ms === null ? "-" : formatIntervalSeconds(ms / 1000);

const columnHelper = createColumnHelper<AgentRow>();

const SORTABLE_ACCESSORS: Record<string, (row: AgentRow) => number> = {
  traceCount: (row) => row.traceCount,
  lastSeenAt: (row) => row.lastSeenAt.getTime(),
  avgLatencyMs: (row) => row.avgLatencyMs ?? -1,
  p95LatencyMs: (row) => row.p95LatencyMs ?? -1,
  errorCount: (row) => row.errorCount,
};

const sortRows = (rows: AgentRow[], orderBy: OrderByState): AgentRow[] => {
  if (!orderBy) return rows;
  const accessor = SORTABLE_ACCESSORS[orderBy.column];
  if (!accessor) return rows;
  const direction = orderBy.order === "ASC" ? 1 : -1;
  return [...rows].sort((a, b) => (accessor(a) - accessor(b)) * direction);
};

const tracesFilteredByAgentLink = (projectId: string, agentName: string) => {
  const filter = encodeURIComponent(
    `traceName;stringOptions;;any of;${agentName}`,
  );
  return `/project/${projectId}/traces?filter=${filter}`;
};

const columns = [
  columnHelper.accessor("name", {
    header: "Agent",
    id: "name",
    size: 220,
    enableHiding: true,
  }),
  columnHelper.accessor("traceCount", {
    header: "Traces (7d)",
    id: "traceCount",
    size: 110,
    enableSorting: true,
    enableHiding: true,
  }),
  columnHelper.accessor("lastSeenAt", {
    header: "Last Seen",
    id: "lastSeenAt",
    size: 170,
    enableSorting: true,
    enableHiding: true,
    cell: (row) => <LocalIsoDate date={row.getValue()} />,
  }),
  columnHelper.accessor("avgLatencyMs", {
    header: "Avg Latency",
    id: "avgLatencyMs",
    size: 120,
    enableSorting: true,
    enableHiding: true,
    cell: (row) => formatLatency(row.getValue()),
  }),
  columnHelper.accessor("p95LatencyMs", {
    header: "p95 Latency",
    id: "p95LatencyMs",
    size: 120,
    enableSorting: true,
    enableHiding: true,
    cell: (row) => formatLatency(row.getValue()),
  }),
  columnHelper.accessor("errorCount", {
    header: "Errors (7d)",
    id: "errorCount",
    size: 110,
    enableSorting: true,
    enableHiding: true,
    cell: (row) => {
      const errorCount = row.getValue();
      const className =
        errorCount > 0 ? "text-destructive" : "text-muted-foreground";
      return <span className={className}>{errorCount}</span>;
    },
  }),
] as LangfuseColumnDef<AgentRow>[];

function AgentsTableInner() {
  const projectId = useProjectIdFromURL() ?? "";
  const [orderByState, setOrderByState] = useState<OrderByState>({
    column: "traceCount",
    order: "DESC",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [facetFilters, setFacetFilters] = useState<AgentsFacetFilters>({
    names: [],
  });

  const agents = api.agents.overview.useQuery(
    { projectId },
    { enabled: Boolean(projectId) },
  );

  const allRows: AgentRow[] = useMemo(() => agents.data ?? [], [agents.data]);

  const allAgentNames = useMemo(
    () => allRows.map((row) => row.name),
    [allRows],
  );

  const visibleRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = allRows.filter((row) => {
      if (
        facetFilters.names.length > 0 &&
        !facetFilters.names.includes(row.name)
      ) {
        return false;
      }
      if (!query) return true;
      return row.name.toLowerCase().includes(query);
    });
    return sortRows(filtered, orderByState);
  }, [allRows, facetFilters, searchQuery, orderByState]);

  const columnsWithLink = useMemo(
    () =>
      columns.map((col) =>
        col.id === "name"
          ? {
              ...col,
              cell: (row: { getValue: () => string }) => {
                const name = row.getValue();
                return (
                  <TableLink
                    path={tracesFilteredByAgentLink(projectId, name)}
                    value={name}
                    title={`View traces for ${name}`}
                  />
                );
              },
            }
          : col,
      ) as LangfuseColumnDef<AgentRow>[],
    [projectId],
  );

  const [columnVisibility, setColumnVisibility] = useColumnVisibility<
    AgentRow
  >("agentsColumnVisibility", columnsWithLink);

  return (
    <div className="flex h-full w-full flex-col">
      <DataTableToolbar
        columns={columnsWithLink}
        columnVisibility={columnVisibility}
        setColumnVisibility={setColumnVisibility}
        searchConfig={{
          updateQuery: setSearchQuery,
          currentQuery: searchQuery,
          metadataSearchFields: ["Agent"],
        }}
      />
      <ResizableFilterLayout>
        <AgentsFilterSidebar
          agentNames={allAgentNames}
          filters={facetFilters}
          onFiltersChange={setFacetFilters}
        />
        <div className="flex flex-1 flex-col overflow-hidden">
          <DataTable
            tableName="agents"
            columns={columnsWithLink}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            data={
              agents.isLoading
                ? { isLoading: true, isError: false }
                : agents.isError
                  ? {
                      isLoading: false,
                      isError: true,
                      error: agents.error.message,
                    }
                  : {
                      isLoading: false,
                      isError: false,
                      data: visibleRows,
                    }
            }
            orderBy={orderByState}
            setOrderBy={setOrderByState}
            cellPadding="comfortable"
          />
        </div>
      </ResizableFilterLayout>
    </div>
  );
}

export function AgentsTable() {
  return (
    <DataTableControlsProvider
      tableName="agents"
      defaultSidebarCollapsed={false}
    >
      <AgentsTableInner />
    </DataTableControlsProvider>
  );
}
