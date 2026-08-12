# demo-seed

Populate a **deployed** Langfuse instance with demo data over its public
API — for machines that only have network access to the instance (no local
Postgres/ClickHouse/Docker), e.g. seeding a showcase from the work laptop.

This is a different mechanism from `pnpm run seed` (`packages/shared/scripts/seeder/`),
which writes directly to a local Postgres/ClickHouse and needs the dev Docker
stack. `demo-seed` instead pushes real trace data through the deployed
instance's OpenTelemetry ingestion endpoint (`/api/public/otel/v1/traces`),
authenticated with a project's public/secret API key pair. The legacy REST
ingestion API is deprecated and can't set historical timestamps, so this
uses raw OTel spans instead of the high-level `langfuse` Python client — see
the comment at the top of `lib/otel_seed.py` for why.

## What it seeds

- **`agent-fleet`** — four small, distinctly-named fabricated agent traces
  (Invoice Reconciliation, Contract Review, Meeting Notes, Onboarding),
  each with a realistic tool/generation tree, spread across the last few
  days so trend charts don't look like one instant burst. This is a Python
  port of the DB seeder's `agent-fleet` scenario
  (`packages/shared/scripts/seeder/scenarios/agent-fleet.ts`) — same agents,
  same payloads, reimplemented against the public API.
- Populating trace data with agent-shaped names is also what makes the
  dashboard's **Agents Tab** show a fleet: that tab just lists distinct
  trace names seen in the last 7 days, derived live. No separate seeding
  needed for it.
- Not covered: the **Skills Tab**. It's backed by a Postgres-only,
  session-authenticated tRPC router with no public API — it can't be seeded
  this way. Use `pnpm run seed -- skills` against a machine with local DB
  access instead.

Safe to re-run: each trace's id is deterministically derived from its slug,
so an already-seeded trace is skipped, not duplicated.

## Setup (Windows work laptop)

1. **Get the code onto the laptop.** Either `git pull`, or extract a zip (see
   [Zip-transfer workflow](#zip-transfer-workflow-personal--work-laptop)
   below if pulling isn't set up here).

2. **Open Git Bash** (or PowerShell — adjust activation command below) and
   go to the folder:

   ```bash
   cd /path/to/langfuse/scripts/demo-seed
   ```

3. **Create and activate a virtualenv, then install deps:**

   ```bash
   python -m venv .venv
   source .venv/Scripts/activate      # Git Bash
   # .venv\Scripts\Activate.ps1       # PowerShell instead
   pip install -r requirements.txt
   ```

4. **Configure credentials.** Copy `.env.example` to `.env` and fill in the
   deployed instance's project API keys (Project Settings → API Keys in the
   Langfuse UI) and its base URL:

   ```bash
   cp .env.example .env
   ```

   ```
   LANGFUSE_PUBLIC_KEY=pk-lf-...
   LANGFUSE_SECRET_KEY=sk-lf-...
   LANGFUSE_BASE_URL=https://<your-deployed-instance>
   ```

## Run

```bash
python seed.py list                 # show available scenarios
python seed.py agent-fleet --dry-run # preview without writing
python seed.py agent-fleet           # seed for real
```

Output prints each trace as it's seeded (or skipped if already present) and
a final summary. Ingestion is asynchronous — allow the worker a few seconds
to process the queued events before checking the UI.

## Adding a new scenario

1. Add `scenarios/<name>.py` exporting a `build_traces() -> list[TraceSpec]`
   (see `scenarios/agent_fleet.py` for the shape: one `TraceSpec` per trace,
   `observations[0]` is the root, everything else references a `parent_key`).
2. Register it in `SCENARIOS` in `seed.py`.
3. Use `lib/otel_seed.py`'s `ObservationSpec`/`TraceSpec`/`seed_trace` — don't
   hand-roll OTel span code per scenario.

## Zip-transfer workflow (personal → work laptop)

Two disconnected repos, no shared git remote: the personal laptop pushes to
`fork`/`origin` on GitHub; the Windows work laptop is a separate repo on
Azure DevOps with no Docker/local-DB access, behind a corporate
TLS-inspection proxy. Work happens on the personal laptop, gets zipped,
manually transferred, extracted and committed on the work laptop.

**What to include in the zip** — beyond `scripts/demo-seed/` itself, always
include:

- `web/package.json` — the work laptop builds `web` locally; a dependency
  added on the personal laptop (e.g. `rxjs`) is otherwise silently missing
  there until the next successful `git pull`.
- `pnpm-lock.yaml` — a `package.json` change without a matching lockfile
  update breaks `pnpm install --frozen-lockfile` on the other machine.

1. **Scope precisely.** Check exactly what's changed for every path being
   transferred, not a blind `git add -A`:

   ```bash
   git status --short scripts/demo-seed/ web/package.json pnpm-lock.yaml
   ```

   Re-run this immediately before zipping, every time — other sessions may
   be working against the same checkout concurrently and can touch these
   paths without your knowledge.

2. **Zip it**, staged in the repo's own gitignored `.scratch/` folder
   (retrievable via a normal file manager, unlike a session-scoped
   scratchpad):

   ```bash
   mkdir -p .scratch
   zip -r -X .scratch/demo-seed.zip scripts/demo-seed/ web/package.json pnpm-lock.yaml
   ```

   `-X` strips metadata irrelevant across platforms. Before zipping, verify
   no stray `.env`/`.venv`/`__pycache__` got swept in
   (`find scripts/demo-seed -type f`) — those are gitignored but zip doesn't
   respect `.gitignore` on its own.

3. **Hand the zip to the user** for manual transfer to the work laptop.

4. **On the work laptop, in Git Bash, from the repo root**:

   ```bash
   git status                          # confirm nothing in-progress would get clobbered
   unzip -o /path/to/demo-seed.zip -d .
   git status --short                  # confirm only the intended paths changed
   ```

   If `package.json`/`pnpm-lock.yaml` changed, reinstall before building:

   ```bash
   pnpm install --frozen-lockfile
   ```

5. **Commit there** with a message matching the personal-laptop commit so
   both laptops stay in sync.
