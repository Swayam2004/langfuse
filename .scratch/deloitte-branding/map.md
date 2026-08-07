Label: wayfinder:map

## Destination

A Deloitte-branded self-hosted Langfuse dashboard — Deloitte logo (placeholder image for now), zero rounded corners, teal (`#007680`) accent, light theme only, Inter font, a custom-built navbar replacing the EE-gated one — implemented and reviewed working on this (personal-laptop) repo. Copying the finished work to the work-laptop repo for Azure DevOps handoff is the user's own manual step, out of this map's scope.

## Notes

- This effort **overrides "plan, don't do."** Nearly all design decisions were already settled via a `/grilling` session before charting (see below) — the tickets here are implementation + local-verification work executing those decisions, not further decisions to make. Each is sized to one session of building + checking.
- Domain: Langfuse web app theming. Tailwind v4, CSS-variable-based — no `tailwind.config.js`; tokens live in `web/src/styles/globals.css` (`@theme` block + `:root`/`.dark`). Dark mode is `next-themes`-driven (`web/src/features/theming/ThemeProvider.tsx`).
- Skills to consult: `frontend-design` for the token rework and navbar visuals; `storybook` for the deferred navbar story (`web/CLAUDE.md` convention); `frontend-browser-review` (Playwright MCP) before calling any visual ticket done; light-touch `security-review` if real Deloitte brand assets get committed later (not this pass — placeholders only).
- Reference screenshots (`references/sidebar_open.jpeg`, `references/sidebar_closed.jpeg` — from a sibling Deloitte-branded internal tool, sent by the mentor) are the visual source of truth for the navbar: **light** sidebar background (not dark), black icons/text, solid teal (`#007680`-range) highlight block on active/hover nav items, near-square corners on buttons and highlights, teal solid buttons ("+ Add Task", "Next").
- Settled color mapping: `#007680` (quartery) = accent (buttons, links, focus rings, active nav highlight — matches the reference). `#85bec3` (primary) = secondary/hover accent. `#a1a1a1`/`#000000` = muted text/foreground. `#141414`/`#0f0f0f` (bg-primary/bg-secondary) — **dropped**, no UI role: the original "dark navbar" idea they were assigned to is contradicted by the reference screenshots (sidebar is light there), and neither the spec nor the reference gives them another job.
- Settled radius rule: `--radius: 0` kills rounded corners repo-wide via the existing CSS-variable mechanism, plus two hardcoded `rounded-[2px]` swatches (`web/src/features/widgets/chart-library/TimeSeriesLegend.tsx`, `web/src/components/ui/chart.tsx`) need explicit zeroing since they bypass the variable. One deliberate exception: the custom scrollbar thumb stays fully pill-rounded (`border-radius: 9999px`) per the mentor's own screenshot/spec.
- Settled font: real Inter via `next/font/google` in `web/src/pages/_app.tsx` (the repo currently ships a deliberate system-font stack with no webfont at all — see the comment at `globals.css:12-20` — so this is new, not a token edit). Fallback stack: `Inter, Arial, system-ui` (supersedes the longer list from the original pasted spec).
- Settled logo handling: **placeholder image file**, not a text/CSS wordmark — the user has the real Deloitte asset files and will swap them in later. Don't build a text-based placeholder.
- Settled navbar approach: keep `web/src/components/ui/sidebar.tsx`'s shadcn primitives (collapse/mobile-drawer/keyboard-nav/`--sidebar-width`) as structural scaffolding; replace only `AppSidebar.tsx`'s content. Swap point is `ConnectedAppSidebar` in `web/src/components/layouts/app-layout/variants/AuthenticatedLayout.tsx:266-386`, which already gathers all needed data (`navItems`/`secondaryNavItems` come from an earlier, fully decoupled `useFilteredNavigation` hook) — the new component is a pure presentation swap, no routing/RBAC/entitlement logic touched. **`web/src/ee/**` stays untouched** — no changes inside the EE folder, only its already-computed props are consumed.
- Settled button/tab scope: **no MUI dependency.** Restyle the existing shadcn `Button`/`Tabs` (333 call sites) to match the MUI visual spec given by the mentor — radius 0, `capitalize` text, contained-style default variant, spinner-on-loading — but this is **lowest priority, done last**: the mentor already said current button behavior looks fine, only color + radius are urgent for this pass.
- Settled scrollbar spec: 6px width, thumb `#e6fbf7`, thumb `border-radius: 9999px` (the one rounded-corner exception), track transparent, no scroll buttons.
- Local review: Docker works natively on this laptop (confirmed: Docker 29.7.1, Compose v5.4.0, daemon running) — use `docker-compose.dev.yml` + the seed CLI directly, the work-laptop's non-Docker workflow (`.scratch/non-docker-local-workflow/`) doesn't apply here.

## Decisions so far

- [Theme foundation](issues/01-theme-foundation.md) — teal (#007680) accent remapped into `:root` HSL tokens (button bg, links, focus rings, active/hover nav highlight via `--sidebar-accent`), `--radius: 0` repo-wide, light theme forced (dark toggle removed, `.dark` block deleted), Inter loaded via `next/font/google` + a `:root`-scoped CSS var (not the usual div-scoped `className`, so portaled overlay layers outside `#__next` still get it).

## Not yet specified

- Whether any components hold hardcoded hex colors that bypass the CSS-variable token swap entirely (would need a repo-wide audit to catch stragglers) — scoped into a ticket below, but the *extent* of what turns up is unknown until that ticket runs.
- Whether pages beyond the main authenticated shell (settings, admin, org-switcher modals, etc.) need bespoke fixes once real data is visible — likely covered by the global token change, revisit if the review ticket finds otherwise.

## Out of scope

- Sign-in/sign-up pages and email templates — separate render paths not covered by the navbar swap point, explicitly deferred past this pass.
- Installing real `@mui/material` and migrating the 333 existing `Button`/`Tabs` call sites onto it — restyling the existing shadcn components to match MUI's visual spec was chosen instead; a real MUI migration would be its own future effort if ever wanted.
- Copying the reviewed work to the work-laptop repo / Azure DevOps handoff — the user's own manual step via Live Share, not trackable from this map.
