import { useRouter } from "next/router";
import Link from "next/link";
import Page from "@/src/components/layouts/page";
import { api } from "@/src/utils/api";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/src/components/ui/table";
import { Badge } from "@/src/components/ui/badge";
import { ScoreTag, scoreLevelFromScore } from "@/src/components/score-tag";

const HALLUCINATION_SCORE_NAME = "hallucination";

export default function HallucinationDetectionPage() {
  const router = useRouter();
  const projectId = router.query.projectId as string;

  const { data, isLoading } = api.scores.all.useQuery(
    {
      projectId,
      filter: [
        {
          column: "Name",
          type: "string",
          operator: "=",
          value: HALLUCINATION_SCORE_NAME,
        },
      ],
      orderBy: { column: "timestamp", order: "DESC" },
      page: 0,
      limit: 100,
    },
    { enabled: !!projectId },
  );

  const scores = data?.scores ?? [];
  const flaggedCount = scores.filter((s) => s.value === 1).length;

  return (
    <Page
      headerProps={{
        title: "Hallucination Detection",
        help: {
          description:
            "Background LLM-as-judge results, one score per reasoning step (observation), checking whether each step's output is grounded in the context and tool results available to it at that point. Rows in red were flagged as hallucinated.",
        },
      }}
      scrollable
    >
      <div className="mb-4 flex items-center gap-2 px-3">
        <Badge variant={flaggedCount > 0 ? "destructive" : "secondary"}>
          {flaggedCount} hallucinated step{flaggedCount === 1 ? "" : "s"}
        </Badge>
        <Badge variant="outline">{scores.length} steps judged</Badge>
      </div>
      <div className="px-3">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Level</TableHead>
              <TableHead>Trace</TableHead>
              <TableHead>Step (Observation)</TableHead>
              <TableHead>Verdict</TableHead>
              <TableHead>Judge reasoning</TableHead>
              <TableHead>Timestamp</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6}>Loading…</TableCell>
              </TableRow>
            ) : scores.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6}>
                  No hallucination scores yet. Run the background judge against
                  an agent session to populate this page.
                </TableCell>
              </TableRow>
            ) : (
              scores.map((score) => {
                const hallucinated = score.value === 1;
                return (
                  <TableRow
                    key={score.id}
                    className={hallucinated ? "bg-light-red/40" : undefined}
                  >
                    <TableCell>
                      <ScoreTag level={scoreLevelFromScore(score)} />
                    </TableCell>
                    <TableCell>
                      {score.traceId ? (
                        <Link
                          href={`/project/${projectId}/traces/${score.traceId}${
                            score.observationId
                              ? `?observation=${score.observationId}`
                              : ""
                          }`}
                          className="text-primary-accent hover:underline"
                        >
                          {score.traceName ?? score.traceId}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {score.observationId ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={hallucinated ? "destructive" : "secondary"}
                      >
                        {hallucinated ? "Hallucinated" : "Grounded"}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-md text-sm whitespace-pre-wrap">
                      {score.comment}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {new Date(score.timestamp).toLocaleString()}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </Page>
  );
}
