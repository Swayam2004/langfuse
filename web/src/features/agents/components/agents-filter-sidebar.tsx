import { useMemo, useState } from "react";
import { Accordion } from "@/src/components/ui/accordion";
import { CategoricalFacet } from "@/src/components/table/data-table-controls";
import { Button } from "@/src/components/ui/button";

export type AgentsFacetFilters = {
  names: string[];
};

const buildCounts = (values: string[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
};

/**
 * Agents Tab's filter sidebar, mirroring the Skills Tab's
 * `SkillsFilterSidebar` shape: the Prompts Management filter sidebar's
 * `CategoricalFacet` primitive, driven by local state rather than the full
 * FilterConfig/backend-filtering system, since the Agents Tab's 7-day
 * overview is a single bounded aggregation already loaded client-side.
 */
export function AgentsFilterSidebar({
  agentNames,
  filters,
  onFiltersChange,
}: {
  agentNames: string[];
  filters: AgentsFacetFilters;
  onFiltersChange: (filters: AgentsFacetFilters) => void;
}) {
  const [expanded, setExpanded] = useState<string[]>(["name"]);

  const nameOptions = useMemo(() => {
    const counts = buildCounts(agentNames);
    return { options: [...counts.keys()].sort(), counts };
  }, [agentNames]);

  const hasActiveFilters = filters.names.length > 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="text-sm font-bold">Filters</span>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs"
            onClick={() => onFiltersChange({ names: [] })}
          >
            Clear all
          </Button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-2 pt-1 pb-10">
        <Accordion
          type="multiple"
          className="w-full"
          value={expanded}
          onValueChange={setExpanded}
        >
          <CategoricalFacet
            filterKey="name"
            label="Agent"
            options={nameOptions.options}
            counts={nameOptions.counts}
            value={filters.names}
            onChange={(values) => onFiltersChange({ names: values })}
            isActive={filters.names.length > 0}
            onReset={() => onFiltersChange({ names: [] })}
          />
        </Accordion>
      </div>
    </div>
  );
}
