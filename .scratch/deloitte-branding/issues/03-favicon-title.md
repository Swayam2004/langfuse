Type: task
Status: open

## Question

Swap the browser-tab favicon and page `<title>`/metadata to Deloitte placeholder branding (placeholder image, same as the navbar logo ticket — real asset swapped in later by the user). Find the current favicon/title source (likely `web/public/` + `_document.tsx` or `_app.tsx` metadata) and replace with the placeholder.

Verify: local dev-server check that the tab icon and title changed; `pnpm run lint`.
