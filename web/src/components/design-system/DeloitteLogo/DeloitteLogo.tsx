import { env } from "@/src/env.mjs";

type DeloitteLogoProps = {
  height?: 24 | 32 | 40;
};

// Wordmark aspect ratio (viewBox 182x34) — width is derived, not fixed, so
// the mark never stretches.
const ASPECT_RATIO = 182 / 34;

export const DeloitteLogo = ({ height = 40 }: DeloitteLogoProps) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src={`${env.NEXT_PUBLIC_BASE_PATH ?? ""}/deloitte_black.svg`}
    width={Math.round(height * ASPECT_RATIO)}
    height={height}
    alt="Deloitte"
  />
);
