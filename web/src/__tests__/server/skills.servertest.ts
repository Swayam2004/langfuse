import crypto from "crypto";
import type { Session } from "next-auth";

import { appRouter } from "@/src/server/api/root";
import { createInnerTRPCContext } from "@/src/server/api/trpc";
import { prisma } from "@langfuse/shared/src/db";

describe("Skills Registry API", () => {
  const projectId = "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a";
  const session: Session = {
    expires: "1",
    user: {
      id: "user-1",
      canCreateOrganizations: true,
      name: "Demo User",
      organizations: [
        {
          id: "seed-org-id",
          name: "Test Organization",
          role: "OWNER",
          plan: "cloud:hobby",
          cloudConfig: undefined,
          metadata: {},
          aiFeaturesEnabled: false,
          aiTelemetryEnabled: true,
          projects: [
            {
              id: projectId,
              role: "ADMIN",
              retentionDays: 30,
              deletedAt: null,
              hasTraces: false,
              name: "Test Project",
              metadata: {},
              createdAt: new Date().toISOString(),
            },
          ],
        },
      ],
      featureFlags: {
        searchBar: false,
        excludeClickhouseRead: false,
        templateFlag: true,
        v4BetaToggleVisible: false,
        observationEvals: false,
        experimentsV4Enabled: false,
      },
      admin: true,
    },
    environment: {} as any,
  };
  const ctx = createInnerTRPCContext({ session, headers: {} });
  const caller = appRouter.createCaller({ ...ctx, prisma });

  afterEach(async () => {
    await prisma.skill.deleteMany({
      where: { projectId, name: { startsWith: "test-skill-" } },
    });
  });

  it("creates a skill manually with no package blob", async () => {
    const name = `test-skill-manual-${Date.now()}`;
    const skill = await caller.skills.create({
      projectId,
      name,
      description: "A manually added test skill.",
      category: "Tool Use",
      frameworks: ["ReAct"],
      sourceUrl: null,
    });

    expect(skill.name).toBe(name);
    expect(skill.bucketPath).toBeNull();
    expect(skill.sha256Hash).toBeNull();
  });

  it("requestUpload creates a Skill row with a presigned upload URL", async () => {
    const name = `test-skill-import-${Date.now()}`;
    const sha256Hash = crypto
      .createHash("sha256")
      .update(`content-for-${name}`)
      .digest("base64");

    const { skillId, uploadUrl } = await caller.skills.requestUpload({
      projectId,
      name,
      description: "An imported test skill.",
      category: "Tool Use",
      frameworks: ["Workflow"],
      sourceUrl: null,
      content: "Full SKILL.md body.",
      sha256Hash,
      contentLength: 1234,
    });

    expect(uploadUrl).toBeTruthy();
    const skill = await prisma.skill.findUniqueOrThrow({
      where: { projectId_id: { projectId, id: skillId } },
    });
    expect(skill.name).toBe(name);
    expect(skill.sha256Hash).toBe(sha256Hash);
    expect(skill.bucketPath).toContain(skillId);
    expect(skill.uploadHttpStatus).toBeNull();
  });

  // Regression test: requestUpload previously reused a hash-matched row's id
  // even when that row had a *different* name, causing a Postgres unique
  // constraint violation on `id` (see ADR 0001 / skillPackageService.ts).
  it("does not collide ids when two different skill names share a sha256Hash", async () => {
    const nameA = `test-skill-dup-a-${Date.now()}`;
    const nameB = `test-skill-dup-b-${Date.now()}`;
    const sharedHash = crypto
      .createHash("sha256")
      .update(`shared-content-${Date.now()}`)
      .digest("base64");

    const resultA = await caller.skills.requestUpload({
      projectId,
      name: nameA,
      description: "First skill using this content hash.",
      category: "Tool Use",
      frameworks: [],
      sourceUrl: null,
      content: null,
      sha256Hash: sharedHash,
      contentLength: 100,
    });

    const resultB = await caller.skills.requestUpload({
      projectId,
      name: nameB,
      description: "Second skill, same content hash, different name.",
      category: "Tool Use",
      frameworks: [],
      sourceUrl: null,
      content: null,
      sha256Hash: sharedHash,
      contentLength: 100,
    });

    expect(resultA.skillId).not.toBe(resultB.skillId);

    const [skillA, skillB] = await Promise.all([
      prisma.skill.findUniqueOrThrow({
        where: { projectId_id: { projectId, id: resultA.skillId } },
      }),
      prisma.skill.findUniqueOrThrow({
        where: { projectId_id: { projectId, id: resultB.skillId } },
      }),
    ]);
    expect(skillA.name).toBe(nameA);
    expect(skillB.name).toBe(nameB);
  });

  it("getDownloadUrl rejects a skill with no stored package", async () => {
    const name = `test-skill-nopackage-${Date.now()}`;
    const skill = await caller.skills.create({
      projectId,
      name,
      description: "No package.",
      category: "Tool Use",
      frameworks: [],
      sourceUrl: null,
    });

    await expect(
      caller.skills.getDownloadUrl({ projectId, skillId: skill.id }),
    ).rejects.toThrow(/no stored package/i);
  });

  it("getDownloadUrl rejects an unconfirmed upload", async () => {
    const name = `test-skill-unconfirmed-${Date.now()}`;
    const sha256Hash = crypto
      .createHash("sha256")
      .update(`content-for-${name}`)
      .digest("base64");
    const { skillId } = await caller.skills.requestUpload({
      projectId,
      name,
      description: "Not yet uploaded.",
      category: "Tool Use",
      frameworks: [],
      sourceUrl: null,
      content: null,
      sha256Hash,
      contentLength: 100,
    });

    await expect(
      caller.skills.getDownloadUrl({ projectId, skillId }),
    ).rejects.toThrow(/upload not confirmed/i);
  });
});
