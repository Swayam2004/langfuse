import Page from "@/src/components/layouts/page";
import { AgentsTable } from "@/src/features/agents/components/agents-table";

export default function AgentsPage() {
  return (
    <Page
      headerProps={{
        title: "Agents",
        help: {
          description:
            "Agents connected to this project, derived live from trace names seen in the last 7 days.",
        },
      }}
    >
      <AgentsTable />
    </Page>
  );
}
