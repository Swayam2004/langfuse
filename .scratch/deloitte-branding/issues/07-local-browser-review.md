Blocked by: 02, 03, 04, 05, 06

Type: task
Status: open

## Question

Bring the branded dashboard up locally via `docker-compose.dev.yml` + `pnpm run dev`, seed realistic data with the seed CLI (`pnpm run seed`), and review the full result with the `frontend-browser-review` skill (Playwright MCP) — theme tokens, custom navbar (collapsed + expanded + mobile drawer), scrollbar, restyled buttons/tabs, favicon/title, across a few representative pages (not just the dashboard home). Confirm no dark-mode toggle is reachable anywhere. Iterate on anything that looks wrong before marking resolved — this is the ticket where the map's remaining "Not yet specified" question (whether non-shell pages need bespoke fixes) gets answered from real evidence.

Verify: record what was reviewed and any fixes made in the resolution; this ticket is the signoff gate before the storybook-story ticket.
