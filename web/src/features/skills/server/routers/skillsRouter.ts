import { z } from "zod";
import { throwIfNoProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import {
  createTRPCRouter,
  protectedProjectProcedure,
} from "@/src/server/api/trpc";
import {
  SkillConfirmUploadSchema,
  SkillManualCreateSchema,
  SkillRequestUploadSchema,
} from "@/src/features/skills/validation";
import {
  confirmSkillPackageUpload,
  getSkillPackageDownloadUrl,
  requestSkillPackageUpload,
} from "@/src/features/skills/server/skillPackageService";

export const skillsRouter = createTRPCRouter({
  all: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
        page: z.number(),
        limit: z.number(),
      }),
    )
    .query(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "skills:read",
      });

      const [skills, totalCount] = await Promise.all([
        ctx.prisma.skill.findMany({
          where: { projectId: input.projectId },
          orderBy: { name: "asc" },
          skip: input.page * input.limit,
          take: input.limit,
        }),
        ctx.prisma.skill.count({
          where: { projectId: input.projectId },
        }),
      ]);

      return { skills, totalCount };
    }),

  create: protectedProjectProcedure
    .input(SkillManualCreateSchema)
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "skills:create",
      });

      return ctx.prisma.skill.create({
        data: {
          projectId: input.projectId,
          name: input.name,
          description: input.description,
          category: input.category,
          frameworks: input.frameworks,
          sourceUrl: input.sourceUrl,
        },
      });
    }),

  requestUpload: protectedProjectProcedure
    .input(SkillRequestUploadSchema)
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "skills:create",
      });

      return requestSkillPackageUpload(input);
    }),

  confirmUpload: protectedProjectProcedure
    .input(SkillConfirmUploadSchema)
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "skills:create",
      });

      await confirmSkillPackageUpload(input);
    }),

  getDownloadUrl: protectedProjectProcedure
    .input(z.object({ projectId: z.string(), skillId: z.string() }))
    .query(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "skills:read",
      });

      return getSkillPackageDownloadUrl(input);
    }),
});
