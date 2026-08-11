import { randomUUID } from "crypto";

import { env } from "@/src/env.mjs";
import { getMediaStorageServiceClient } from "@/src/features/media/server/getMediaStorageClient";
import { InternalServerError, LangfuseNotFoundError } from "@langfuse/shared";
import { prisma } from "@langfuse/shared/src/db";

const SKILL_PACKAGE_CONTENT_TYPE = "application/zip";
const SKILL_PACKAGE_PREFIX = "skills/";

function getSkillPackageBucketPath(projectId: string, skillId: string) {
  return `${SKILL_PACKAGE_PREFIX}${projectId}/${skillId}.zip`;
}

export type RequestSkillPackageUploadParams = {
  projectId: string;
  name: string;
  description: string;
  category: string;
  frameworks: string[];
  sourceUrl?: string | null;
  content?: string | null;
  sha256Hash: string;
  contentLength: number;
};

/**
 * Creates (or reuses, if the exact archive was already imported into this
 * project) a `Skill` row for an uploaded `.skill`/`.zip` package, and
 * returns a presigned PUT URL for the browser to upload the original
 * archive bytes to. The archive is stored as a single opaque blob — see
 * ADR 0001 (docs/adr/0001-skill-package-blob-storage.md).
 */
export async function requestSkillPackageUpload(
  params: RequestSkillPackageUploadParams,
): Promise<{ skillId: string; uploadUrl: string | null }> {
  const {
    projectId,
    name,
    description,
    category,
    frameworks,
    sourceUrl,
    content,
    sha256Hash,
    contentLength,
  } = params;

  // Two independent lookups, kept separate on purpose: by name (does this
  // project already have a Skill row for `name`, whose id the upsert below
  // must reuse rather than minting a new one?) and by hash (has this exact
  // archive's bytes already been uploaded under *any* name, so the PUT step
  // can be skipped?). `sha256Hash` is not unique per project — the same
  // content may legitimately back two different Skill names — so a hash
  // match must never borrow another row's id; it only lets this row point
  // at that already-uploaded blob instead of triggering a fresh upload.
  const uploadBucket = env.LANGFUSE_S3_MEDIA_UPLOAD_BUCKET;
  if (!uploadBucket) {
    throw new InternalServerError(
      "Blob storage not configured; cannot import a skill package",
    );
  }

  const existingByName = await prisma.skill.findUnique({
    where: { projectId_name: { projectId, name } },
  });
  const skillId = existingByName?.id ?? randomUUID();

  const existingByHash = await prisma.skill.findFirst({
    where: {
      projectId,
      sha256Hash,
      uploadHttpStatus: { in: [200, 201] },
    },
  });

  const bucketPath =
    existingByHash?.bucketPath ?? getSkillPackageBucketPath(projectId, skillId);
  const uploadUrl = existingByHash
    ? null
    : await getMediaStorageServiceClient(uploadBucket).getSignedUploadUrl({
        path: bucketPath,
        ttlSeconds: 60 * 60,
        sha256Hash,
        contentType: SKILL_PACKAGE_CONTENT_TYPE,
        contentLength,
      });

  await prisma.skill.upsert({
    where: { projectId_name: { projectId, name } },
    create: {
      id: skillId,
      projectId,
      name,
      description,
      category,
      frameworks,
      sourceUrl,
      content,
      sha256Hash,
      bucketPath,
      bucketName: uploadBucket,
      contentType: SKILL_PACKAGE_CONTENT_TYPE,
      contentLength,
      // A hash-matched existing upload means the bytes are already in
      // storage — this row can be marked confirmed immediately since no
      // client PUT will follow.
      uploadedAt: existingByHash ? new Date() : null,
      uploadHttpStatus: existingByHash?.uploadHttpStatus ?? null,
    },
    update: {
      description,
      category,
      frameworks,
      sourceUrl,
      content,
      sha256Hash,
      bucketPath,
      bucketName: uploadBucket,
      contentType: SKILL_PACKAGE_CONTENT_TYPE,
      contentLength,
      uploadedAt: existingByHash ? new Date() : null,
      uploadHttpStatus: existingByHash?.uploadHttpStatus ?? null,
      uploadHttpError: null,
    },
  });

  return { skillId, uploadUrl };
}

export async function confirmSkillPackageUpload(params: {
  projectId: string;
  skillId: string;
  httpStatus: number;
}): Promise<void> {
  const { projectId, skillId, httpStatus } = params;

  await prisma.skill.update({
    where: { projectId_id: { projectId, id: skillId } },
    data: {
      uploadedAt: new Date(),
      uploadHttpStatus: httpStatus,
      uploadHttpError:
        httpStatus === 200 || httpStatus === 201
          ? null
          : `Upload failed with status ${httpStatus}`,
    },
  });
}

export async function getSkillPackageDownloadUrl(params: {
  projectId: string;
  skillId: string;
}): Promise<{ url: string; filename: string }> {
  const { projectId, skillId } = params;

  const skill = await prisma.skill.findUnique({
    where: { projectId_id: { projectId, id: skillId } },
  });
  if (!skill) throw new LangfuseNotFoundError("Skill not found");
  if (!skill.bucketPath || !skill.bucketName) {
    throw new LangfuseNotFoundError(
      "Skill has no stored package (it was added manually, not imported)",
    );
  }
  if (!(skill.uploadHttpStatus === 200 || skill.uploadHttpStatus === 201)) {
    throw new LangfuseNotFoundError("Skill package upload not confirmed");
  }

  const ttlSeconds = env.LANGFUSE_S3_MEDIA_DOWNLOAD_URL_EXPIRY_SECONDS;
  const url = await getMediaStorageServiceClient(skill.bucketName).getSignedUrl(
    skill.bucketPath,
    ttlSeconds,
    true,
  );

  return { url, filename: `${skill.name}.zip` };
}
