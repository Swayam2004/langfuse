#!/usr/bin/env python
"""Seed a deployed Langfuse instance with demo data via its public OTLP
ingestion endpoint - for showcasing on a machine that only has network
access to the instance (no local Postgres/ClickHouse).

Usage:
    python seed.py list
    python seed.py agent-fleet
    python seed.py agent-fleet --dry-run

Reads LANGFUSE_PUBLIC_KEY / LANGFUSE_SECRET_KEY / LANGFUSE_BASE_URL from a
.env file (see .env.example) or the environment.

Safe to re-run: each trace gets a deterministic id derived from its slug, so
already-seeded traces are skipped rather than duplicated.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

sys.path.insert(0, str(Path(__file__).resolve().parent))

from lib.otel_seed import LangfuseConfig, build_tracer, deterministic_trace_id, seed_trace, trace_exists  # noqa: E402
from scenarios.agent_fleet import build_traces as build_agent_fleet  # noqa: E402

SCENARIOS = {
    "agent-fleet": build_agent_fleet,
}


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Seed a deployed Langfuse instance via the public OTLP ingestion endpoint."
    )
    parser.add_argument("scenario", choices=[*SCENARIOS.keys(), "list"])
    parser.add_argument(
        "--dry-run", action="store_true", help="Print what would be seeded, without writing."
    )
    args = parser.parse_args()

    if args.scenario == "list":
        for name in SCENARIOS:
            print(name)
        return

    traces = SCENARIOS[args.scenario]()

    if args.dry_run:
        for spec in traces:
            trace_id_hex = deterministic_trace_id(spec.slug)
            root = spec.observations[0]
            print(
                f"[dry-run] {spec.name!r} ({trace_id_hex}) - "
                f"{len(spec.observations)} observations, starts {root.start.isoformat()}"
            )
        return

    cfg = LangfuseConfig.from_env()
    provider, tracer = build_tracer(cfg, service_name="langfuse-demo-seed")

    seeded = 0
    skipped = 0
    for spec in traces:
        trace_id_hex = deterministic_trace_id(spec.slug)
        if trace_exists(cfg, trace_id_hex):
            print(f"skip (already exists): {spec.name} [{trace_id_hex}]")
            skipped += 1
            continue
        seed_trace(tracer, spec, trace_id_hex)
        print(f"seeded: {spec.name} [{trace_id_hex}]")
        seeded += 1

    provider.force_flush()
    print(f"\nDone. {seeded} traces seeded, {skipped} skipped (already existed).")
    print(f"View in Langfuse: {cfg.base_url}")


if __name__ == "__main__":
    main()
