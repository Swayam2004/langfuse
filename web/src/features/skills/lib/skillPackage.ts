import JSZip from "jszip";
import YAML from "yaml";

export type ParsedSkillFrontmatter = {
  name?: string;
  description?: string;
  license?: string;
  compatibility?: string;
  metadata?: Record<string, unknown>;
};

export type ParsedSkillPackage = {
  frontmatter: ParsedSkillFrontmatter;
  content: string;
  zipFile: File;
};

/** Base64-encodes a SHA-256 digest, matching the shape this app's media
 * upload flow already expects (`SkillRequestUploadSchema.sha256Hash`). */
export async function sha256Base64(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function splitFrontmatter(skillMd: string): {
  frontmatter: ParsedSkillFrontmatter;
  content: string;
} {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(skillMd);
  if (!match) {
    return { frontmatter: {}, content: skillMd.trim() };
  }
  const [, frontmatterYaml, body] = match;
  const parsed = (YAML.parse(frontmatterYaml) ?? {}) as ParsedSkillFrontmatter;
  return { frontmatter: parsed, content: body.trim() };
}

/**
 * Parses a `.skill`/`.zip` package client-side: finds `SKILL.md` (at the
 * archive root or one folder level deep, per the Claude Skills layout,
 * agentskills.io/specification), and splits its YAML frontmatter from the
 * markdown body. Does not unpack or persist any other file in the
 * archive — only `SKILL.md` is read (see ADR 0001).
 */
export async function parseSkillPackage(
  file: File,
): Promise<ParsedSkillPackage> {
  const zip = await JSZip.loadAsync(file);
  const skillMdEntry = Object.values(zip.files).find(
    (entry) =>
      !entry.dir &&
      /(^|\/)SKILL\.md$/i.test(entry.name) &&
      entry.name.split("/").filter(Boolean).length <= 2,
  );
  if (!skillMdEntry) {
    throw new Error(
      "No SKILL.md found in this package (expected at the archive root or one folder level deep).",
    );
  }
  const skillMdText = await skillMdEntry.async("text");
  const { frontmatter, content } = splitFrontmatter(skillMdText);
  return { frontmatter, content, zipFile: file };
}

/** Regenerates a spec-compliant SKILL.md + wrapping folder (folder name
 * must equal the skill's `name`, per the spec) and zips it — used to
 * export a manually-added skill that has no stored original package. */
export async function buildSkillPackageZip(skill: {
  name: string;
  description: string;
  content?: string | null;
}): Promise<Blob> {
  const frontmatter = YAML.stringify({
    name: skill.name,
    description: skill.description,
  }).trim();
  const skillMd = `---\n${frontmatter}\n---\n\n${skill.content?.trim() ?? skill.description}\n`;

  const zip = new JSZip();
  zip.file(`${skill.name}/SKILL.md`, skillMd);
  return zip.generateAsync({ type: "blob" });
}

/** Bundles multiple skill package blobs into one wrapper `.zip` for a
 * single-click multi-select export. */
export async function buildWrapperZip(
  entries: { filename: string; blob: Blob }[],
): Promise<Blob> {
  const zip = new JSZip();
  for (const entry of entries) {
    zip.file(entry.filename, entry.blob);
  }
  return zip.generateAsync({ type: "blob" });
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
