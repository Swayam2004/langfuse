Blocked by: 01

Type: task
Status: open

## Question

Audit `web/src` for hardcoded hex/rgb colors that bypass the CSS-variable token system `01-theme-foundation` just updated — these won't pick up the new palette automatically. Grep for hex literals and inline `rgb(`/`hsl(` values in component styles/className strings (excluding generated/vendor code), and patch any strays found onto the theme tokens instead.

Verify: `pnpm run lint`; note in the resolution what (if anything) was found and patched, so the map's "Not yet specified" note about audit extent can be closed out accurately.
