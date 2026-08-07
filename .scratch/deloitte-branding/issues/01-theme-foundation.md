Type: task
Status: resolved

## Question

Rework `web/src/styles/globals.css` and the theming provider to match the settled design decisions (see map Notes), and get them in place before every other ticket that depends on them:

1. **Color remap**: `#007680` → accent role (buttons, links, focus rings, active-nav highlight). `#85bec3` → secondary/hover-accent role. `#a1a1a1`/`#000000` → muted text/foreground roles. Translate these into the existing HSL custom-property scheme in `:root` — don't paste hex literals in ad hoc.
2. **Radius**: set `--radius: 0`. Also zero the two hardcoded `rounded-[2px]` swatches that bypass the variable: `web/src/features/widgets/chart-library/TimeSeriesLegend.tsx:227` and `web/src/components/ui/chart.tsx:284`.
3. **Light-only theme**: force light via `next-themes` (`forcedTheme="light"` on the provider in `web/src/features/theming/ThemeProvider.tsx`), remove the `ThemeToggle` control from `web/src/components/nav/topbar-account.tsx` and `web/src/components/layouts/app-layout/variants/AuthenticatedLayout.tsx`. Once confirmed dead, remove the now-unreachable `.dark { ... }` block in `globals.css` for cleanliness.
4. **Font**: load real Inter via `next/font/google` in `web/src/pages/_app.tsx` per the integration path already documented in the comment at `globals.css:12-20` (silently drops if done in `_document` instead — don't make that mistake). Wire it into `--font-sans` with fallback stack `Inter, Arial, system-ui`.

Verify: `pnpm run lint`, then a quick local dev-server visual smoke check (colors/radius/font applied, no dark-mode toggle visible) before marking resolved — full Playwright review happens in the later review ticket, this just needs to not be visibly broken.

## Answer

Implemented all four changes in `web/src/styles/globals.css` plus supporting files:

1. **Color remap** (`:root` HSL triplets): `--foreground: 0 0% 0%`, `--muted-foreground: 0 0% 63.1%` (#a1a1a1), `--primary`/`--primary-foreground`/`--primary-accent`/`--link`/`--ring`/`--sidebar-ring`/`--sidebar-accent` → `185 100% 25.1%` (#007680 accent role — covers default button bg, tabs/selection, focus rings, and active/hover nav highlight via `--sidebar-accent`, which the sidebar's `hover:bg-sidebar-accent`/`data-[active=true]:bg-sidebar-accent` classes already key off), `--link-hover` → `185 34.1% 64.3%` (#85bec3 secondary/hover role). `--sidebar-accent-foreground` set to white for contrast on the teal block.
2. **Radius**: `--radius: 0` in `:root`; `rounded-[2px]` → `rounded-none` in `TimeSeriesLegend.tsx:227` and `chart.tsx:284`.
3. **Light-only**: `forcedTheme="light"` on `ThemeProvider` in `_app.tsx` (dropped `enableSystem`); removed `ThemeToggle` usage + import from `topbar-account.tsx` and `AuthenticatedLayout.tsx`; confirmed `ThemeToggle.tsx` had no other callers, then deleted the now-dead `.dark { ... }` block from `globals.css` (lines 401-557).
4. **Font**: new `web/src/styles/fonts.ts` loads `Inter` via `next/font/google`; `_app.tsx` injects `:root { --font-inter: ... }` via a plain `<style>` tag in `<Head>` (not `next/font`'s `className`+`variable` pattern, since app content sits inside `#__next` while portaled overlay layers are `<body>` siblings declared in `_document.tsx` — a div-scoped CSS var wouldn't reach them, but a `:root`-scoped one does). `--font-sans` now reads `var(--font-inter), Arial, system-ui`.

Verification: `pnpm run lint` passed clean on every touched file (436 pre-existing warnings elsewhere in the repo, unrelated). Visual smoke check via Playwright against a local dev server (after first-time laptop setup: `.env` from `.env.dev.example`, `pnpm run db:migrate`, `pnpm --filter @langfuse/shared run build`) confirmed teal buttons and active-nav sidebar highlight, square corners, light theme with no dark toggle in the account menu, and Inter loading without console errors.
