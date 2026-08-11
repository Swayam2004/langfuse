import { z } from "zod";
import { getAgentsOverview } from "@langfuse/shared/src/server";
import {
  createTRPCRouter,
  protectedProjectProcedure,
} from "@/src/server/api/trpc";

export const agentsRouter = createTRPCRouter({
  overview: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
      }),
    )
    .query(async ({ input }) => {
      return getAgentsOverview(input.projectId);
    }),
});
