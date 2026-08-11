-- AlterTable
ALTER TABLE "skills" ADD COLUMN     "bucket_name" TEXT,
ADD COLUMN     "bucket_path" TEXT,
ADD COLUMN     "content" TEXT,
ADD COLUMN     "content_length" BIGINT,
ADD COLUMN     "content_type" TEXT,
ADD COLUMN     "sha_256_hash" TEXT,
ADD COLUMN     "upload_http_error" TEXT,
ADD COLUMN     "upload_http_status" INTEGER,
ADD COLUMN     "uploaded_at" TIMESTAMP(3);

-- CreateIndex (plain, not unique: two Skill rows may legitimately share a
-- sha256Hash when the same package content is imported under two different
-- names — the upload step is deduplicated, the Skill row is not)
CREATE INDEX "skills_project_id_sha_256_hash_idx" ON "skills"("project_id", "sha_256_hash");

-- DropIndex
DROP INDEX "skills_project_id_id_idx";

-- CreateIndex
CREATE UNIQUE INDEX "skills_project_id_id_key" ON "skills"("project_id", "id");
