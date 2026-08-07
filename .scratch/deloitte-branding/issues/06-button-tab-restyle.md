Blocked by: 01

Type: task
Status: open

## Question

**Lowest priority in this map — pick last.** Restyle the existing shadcn `Button`/`Tabs` components (333 call sites for `Button`, do not migrate to `@mui/material`) to match the MUI visual spec the mentor gave: border-radius 0, text `capitalize`, contained-style default variant, loading state shows a spinner. Also apply the MUI Tabs convention where relevant: hidden indicator, scrollable with auto scroll buttons, wrapped in a bordered `rounded-sm p-1`-style container (note: `rounded-sm` here should resolve to 0 once `--radius` is 0, consistent with the rest of the theme).

The mentor already confirmed current button *behavior* looks fine — this ticket is a visual-only pass, not a functional rewrite. Keep prop APIs unchanged so the 333 existing call sites keep working untouched.

Verify: `pnpm run lint`, `pnpm run typecheck`; spot-check a handful of the 333 `Button` call sites and the `Tabs` usages in-browser for regressions before marking resolved.
