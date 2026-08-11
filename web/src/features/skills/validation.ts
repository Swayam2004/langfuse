import { z } from "zod";

export const SkillManualCreateSchema = z.object({
  projectId: z.string(),
  name: z
    .string()
    .min(1)
    .max(64)
    .regex(
      /^[a-z0-9-]+$/,
      "Must be lowercase letters, digits, and hyphens only (matches the Claude Skills SKILL.md `name` constraint)",
    ),
  description: z.string().min(1).max(1024),
  category: z.string().min(1).max(64),
  frameworks: z.array(z.string().min(1)).default([]),
  sourceUrl: z.url().nullish(),
});

export const SkillRequestUploadSchema = z.object({
  projectId: z.string(),
  name: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().min(1).max(1024),
  category: z.string().min(1).max(64),
  frameworks: z.array(z.string().min(1)).default([]),
  sourceUrl: z.url().nullish(),
  content: z.string().nullish(),
  sha256Hash: z
    .string()
    .regex(
      /^[A-Za-z0-9+/=]{44}$/,
      "Must be a 44 character base64 encoded SHA-256 hash",
    ),
  contentLength: z.number().positive().int(),
});

export const SkillConfirmUploadSchema = z.object({
  projectId: z.string(),
  skillId: z.string(),
  httpStatus: z.number().int(),
});
