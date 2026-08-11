import { useMemo, useState } from "react";
import { DataTable } from "@/src/components/table/data-table";
import { DataTableControlsProvider } from "@/src/components/table/data-table-controls";
import { ResizableFilterLayout } from "@/src/components/table/resizable-filter-layout";
import { DataTableToolbar } from "@/src/components/table/data-table-toolbar";
import { type LangfuseColumnDef } from "@/src/components/table/types";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import useProjectIdFromURL from "@/src/hooks/useProjectIdFromURL";
import useColumnVisibility from "@/src/features/column-visibility/hooks/useColumnVisibility";
import { api } from "@/src/utils/api";
import { createColumnHelper } from "@tanstack/react-table";
import { Download, ExternalLink, Plus } from "lucide-react";
import {
  SkillsFilterSidebar,
  type SkillsFacetFilters,
} from "@/src/features/skills/components/skills-filter-sidebar";
import { AddSkillDialog } from "@/src/features/skills/components/add-skill-dialog";
import { useHasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import { showErrorToast } from "@/src/features/notifications/showErrorToast";
import {
  buildSkillPackageZip,
  buildWrapperZip,
  triggerBrowserDownload,
} from "@/src/features/skills/lib/skillPackage";

type SkillRow = {
  id: string;
  name: string;
  description: string;
  category: string;
  frameworks: string[];
  sourceUrl: string | null;
  content: string | null;
  hasPackage: boolean;
};

const columnHelper = createColumnHelper<SkillRow>();

const baseColumns = [
  columnHelper.accessor("name", {
    header: "Name",
    id: "name",
    size: 200,
    enableHiding: true,
  }),
  columnHelper.accessor("description", {
    header: "Description",
    id: "description",
    size: 400,
    enableHiding: true,
    cell: (row) => (
      <span className="text-muted-foreground">{row.getValue()}</span>
    ),
  }),
  columnHelper.accessor("category", {
    header: "Category",
    id: "category",
    size: 150,
    enableHiding: true,
    cell: (row) => (
      <Badge variant="outline-solid" className="w-fit">
        {row.getValue()}
      </Badge>
    ),
  }),
  columnHelper.accessor("frameworks", {
    header: "Frameworks",
    id: "frameworks",
    size: 220,
    enableHiding: true,
    cell: (row) => (
      <div className="flex flex-wrap gap-1">
        {row.getValue().map((framework) => (
          <Badge key={framework} variant="secondary" className="w-fit">
            {framework}
          </Badge>
        ))}
      </div>
    ),
  }),
  columnHelper.accessor("sourceUrl", {
    header: "Source",
    id: "sourceUrl",
    size: 80,
    enableHiding: true,
    cell: (row) => {
      const sourceUrl = row.getValue();
      if (!sourceUrl) return null;
      return (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary-accent hover:underline"
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      );
    },
  }),
];

function matchesFacets(row: SkillRow, filters: SkillsFacetFilters): boolean {
  if (
    filters.categories.length > 0 &&
    !filters.categories.includes(row.category)
  ) {
    return false;
  }
  if (
    filters.frameworks.length > 0 &&
    !row.frameworks.some((f) => filters.frameworks.includes(f))
  ) {
    return false;
  }
  return true;
}

function SkillsTableInner() {
  const projectId = useProjectIdFromURL() ?? "";
  const [searchQuery, setSearchQuery] = useState("");
  const [facetFilters, setFacetFilters] = useState<SkillsFacetFilters>({
    categories: [],
    frameworks: [],
  });
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [isExportingAll, setIsExportingAll] = useState(false);
  const hasCreateAccess = useHasProjectAccess({
    projectId,
    scope: "skills:create",
  });

  const utils = api.useUtils();

  const skills = api.skills.all.useQuery(
    { projectId, page: 0, limit: 100 },
    { enabled: Boolean(projectId) },
  );

  const allRows: SkillRow[] = useMemo(
    () =>
      (skills.data?.skills ?? []).map((skill) => ({
        id: skill.id,
        name: skill.name,
        description: skill.description,
        category: skill.category,
        frameworks: skill.frameworks,
        sourceUrl: skill.sourceUrl,
        content: skill.content,
        hasPackage: Boolean(skill.bucketPath),
      })),
    [skills.data],
  );

  const visibleRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allRows.filter((row) => {
      if (!matchesFacets(row, facetFilters)) return false;
      if (!query) return true;
      return (
        row.name.toLowerCase().includes(query) ||
        row.description.toLowerCase().includes(query)
      );
    });
  }, [allRows, facetFilters, searchQuery]);

  const buildSkillZipBlob = async (row: SkillRow): Promise<Blob> => {
    if (row.hasPackage) {
      const { url } = await utils.skills.getDownloadUrl.fetch({
        projectId,
        skillId: row.id,
      });
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to download package (${response.status})`);
      }
      return response.blob();
    }
    return buildSkillPackageZip(row);
  };

  const exportSkill = async (row: SkillRow) => {
    setExportingId(row.id);
    try {
      const blob = await buildSkillZipBlob(row);
      triggerBrowserDownload(blob, `${row.name}.zip`);
    } catch (error) {
      showErrorToast(
        `Failed to export "${row.name}"`,
        error instanceof Error ? error.message : "Unknown error",
      );
    } finally {
      setExportingId(null);
    }
  };

  const exportAll = async () => {
    setIsExportingAll(true);
    try {
      const entries = await Promise.all(
        visibleRows.map(async (row) => ({
          filename: `${row.name}.zip`,
          blob: await buildSkillZipBlob(row),
        })),
      );
      const wrapper = await buildWrapperZip(entries);
      triggerBrowserDownload(wrapper, "skills-export.zip");
    } catch (error) {
      showErrorToast(
        "Failed to export skills",
        error instanceof Error ? error.message : "Unknown error",
      );
    } finally {
      setIsExportingAll(false);
    }
  };

  const columns = useMemo(
    () =>
      [
        ...baseColumns,
        columnHelper.display({
          id: "export",
          header: "",
          size: 50,
          cell: ({ row }) => (
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={exportingId === row.original.id}
              title={`Export ${row.original.name}`}
              onClick={() => {
                exportSkill(row.original);
              }}
            >
              <Download className="h-4 w-4" />
            </Button>
          ),
        }),
      ] as LangfuseColumnDef<SkillRow>[],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- exportSkill closes over stable setters/utils only
    [exportingId],
  );

  const [columnVisibility, setColumnVisibility] = useColumnVisibility<SkillRow>(
    "skillsColumnVisibility",
    columns,
  );

  return (
    <div className="flex h-full w-full flex-col">
      <DataTableToolbar
        columns={columns}
        columnVisibility={columnVisibility}
        setColumnVisibility={setColumnVisibility}
        searchConfig={{
          updateQuery: setSearchQuery,
          currentQuery: searchQuery,
          metadataSearchFields: ["Name", "Description"],
        }}
        actionButtons={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={isExportingAll}
              disabled={visibleRows.length === 0}
              onClick={() => {
                exportAll();
              }}
            >
              <Download className="mr-1 h-4 w-4" />
              Export
            </Button>
            {hasCreateAccess && (
              <Button size="sm" onClick={() => setIsAddDialogOpen(true)}>
                <Plus className="mr-1 h-4 w-4" />
                Add Skill
              </Button>
            )}
          </div>
        }
      />
      <ResizableFilterLayout>
        <SkillsFilterSidebar
          rows={allRows}
          filters={facetFilters}
          onFiltersChange={setFacetFilters}
        />
        <div className="flex flex-1 flex-col overflow-hidden">
          <DataTable
            tableName="skills"
            columns={columns}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            data={
              skills.isLoading
                ? { isLoading: true, isError: false }
                : skills.isError
                  ? {
                      isLoading: false,
                      isError: true,
                      error: skills.error.message,
                    }
                  : {
                      isLoading: false,
                      isError: false,
                      data: visibleRows,
                    }
            }
            cellPadding="comfortable"
          />
        </div>
      </ResizableFilterLayout>
      <AddSkillDialog
        open={isAddDialogOpen}
        onOpenChange={setIsAddDialogOpen}
      />
    </div>
  );
}

export function SkillsTable() {
  return (
    <DataTableControlsProvider
      tableName="skills"
      defaultSidebarCollapsed={false}
    >
      <SkillsTableInner />
    </DataTableControlsProvider>
  );
}
