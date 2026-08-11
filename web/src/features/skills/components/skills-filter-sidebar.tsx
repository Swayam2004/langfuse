import { useMemo, useState } from "react";
import { Accordion } from "@/src/components/ui/accordion";
import { CategoricalFacet } from "@/src/components/table/data-table-controls";
import { Button } from "@/src/components/ui/button";

type SkillFacetRow = { category: string; frameworks: string[] };

export type SkillsFacetFilters = {
  categories: string[];
  frameworks: string[];
};

const buildCounts = (values: string[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
};

/**
 * Skills Tab's filter sidebar — the Prompts Management filter sidebar's real
 * facet primitives (`CategoricalFacet`), renamed to Category/Frameworks and
 * driven by local state instead of the full FilterConfig/backend-filtering
 * system Prompts uses. Skills has ~12 rows, all loaded client-side, so the
 * facets filter that in-memory array rather than round-tripping a query.
 */
export function SkillsFilterSidebar({
  rows,
  filters,
  onFiltersChange,
}: {
  rows: SkillFacetRow[];
  filters: SkillsFacetFilters;
  onFiltersChange: (filters: SkillsFacetFilters) => void;
}) {
  const [expanded, setExpanded] = useState<string[]>(["category"]);

  const categoryOptions = useMemo(() => {
    const counts = buildCounts(rows.map((r) => r.category));
    return { options: [...counts.keys()].sort(), counts };
  }, [rows]);

  const frameworkOptions = useMemo(() => {
    const counts = buildCounts(rows.flatMap((r) => r.frameworks));
    return { options: [...counts.keys()].sort(), counts };
  }, [rows]);

  const hasActiveFilters =
    filters.categories.length > 0 || filters.frameworks.length > 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="text-sm font-bold">Filters</span>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs"
            onClick={() => onFiltersChange({ categories: [], frameworks: [] })}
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
            filterKey="category"
            label="Category"
            options={categoryOptions.options}
            counts={categoryOptions.counts}
            value={filters.categories}
            onChange={(values) =>
              onFiltersChange({ ...filters, categories: values })
            }
            isActive={filters.categories.length > 0}
            onReset={() => onFiltersChange({ ...filters, categories: [] })}
          />
          <CategoricalFacet
            filterKey="frameworks"
            label="Frameworks"
            options={frameworkOptions.options}
            counts={frameworkOptions.counts}
            value={filters.frameworks}
            onChange={(values) =>
              onFiltersChange({ ...filters, frameworks: values })
            }
            isActive={filters.frameworks.length > 0}
            onReset={() => onFiltersChange({ ...filters, frameworks: [] })}
          />
        </Accordion>
      </div>
    </div>
  );
}
