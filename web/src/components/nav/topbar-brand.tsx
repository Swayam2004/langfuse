/* eslint-disable @repo/no-style-props */
import { cn } from "@/src/utils/tailwind";
import Link from "next/link";
import { env } from "@/src/env.mjs";
import { useHasAppSidebar } from "@/src/components/nav/sidebar-presence";

/**
 * Compact Deloitte brand mark for the top bar.
 *
 * The primary brand lives in the sidebar header. Once the sidebar goes
 * off-canvas (below `md`, where it collapses into a Sheet) nothing brands the
 * app, so the page header renders this mark instead — mirroring
 * `AppSidebarLogo`.
 *
 * Links to `/` like the sidebar logo.
 */
export const TopbarBrand = ({ className }: { className?: string }) => {
  const hasAppSidebar = useHasAppSidebar();

  // Only brand where a real sidebar exists to mirror. On the sidebar-less
  // MinimalLayout (public/shared trace & session views) the page supplies its
  // own "Sign in / Back to Langfuse" leadingControl, so an extra brand mark
  // here would be redundant.
  if (!hasAppSidebar) return null;

  return (
    <Link
      href="/"
      aria-label="Deloitte home"
      className={cn("flex shrink-0 items-center gap-1", className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${env.NEXT_PUBLIC_BASE_PATH ?? ""}/deloitte_black.svg`}
        alt="Deloitte"
        className="h-5 w-auto max-w-[7.5rem]"
      />
    </Link>
  );
};
