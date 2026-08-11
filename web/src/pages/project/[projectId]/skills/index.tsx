import { useRouter } from "next/router";
import Page from "@/src/components/layouts/page";
import { useHasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import { SkillsTable } from "@/src/features/skills/components/skills-table";

export default function SkillsPage() {
  const router = useRouter();
  const projectId = router.query.projectId as string;

  const hasReadAccess = useHasProjectAccess({
    projectId,
    scope: "skills:read",
  });

  if (!hasReadAccess) {
    return null;
  }

  return (
    <Page
      headerProps={{
        title: "Skills",
        help: {
          description:
            "Registry of agent-skill definitions available to agents in this project. Filter by category or framework in the sidebar, or search by name.",
        },
      }}
    >
      <SkillsTable />
    </Page>
  );
}
