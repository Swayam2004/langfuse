Blocked by: 01

Type: task
Status: open

## Question

Build the custom navbar and swap it in, per the reference screenshots (`references/sidebar_open.jpeg`, `references/sidebar_closed.jpeg`) and the settled approach in the map Notes:

1. Keep `web/src/components/ui/sidebar.tsx`'s shadcn primitives (`Sidebar`/`SidebarProvider`/`SidebarInset`, collapse/mobile-drawer/keyboard-nav, `--sidebar-width` vars) as structural scaffolding — do not rebuild sidebar mechanics from scratch.
2. Replace `AppSidebar.tsx`'s content only: nav item rendering, logo slot, org switcher, footer. Match the reference visually — **light** background (not dark), black icons/text by default, solid teal (`#007680`) highlight block on active/hover nav items, near-square corners.
3. Logo slot: use a placeholder **image file** (not a text/CSS wordmark — the user has real Deloitte asset files and will swap them in later). Any simple generic placeholder image is fine for now.
4. Swap point: `ConnectedAppSidebar` in `web/src/components/layouts/app-layout/variants/AuthenticatedLayout.tsx:266-386` — it already gathers all needed props (`navItems`/`secondaryNavItems` come from the earlier, fully decoupled `useFilteredNavigation` hook in `web/src/components/layouts/app-layout/index.tsx`). The new component should be a pure presentation swap consuming those same props — no routing, RBAC, or entitlement logic re-implemented.
5. **`web/src/ee/**` stays untouched** — no edits inside the EE folder, only consume its already-computed outputs (e.g. whatever `ConnectedAppSidebar` already receives).

Verify: `pnpm run lint`, `pnpm run typecheck` for touched packages, local dev-server check that the new navbar renders, collapses, and its mobile drawer still works. Full cross-page review happens in the later review ticket.
