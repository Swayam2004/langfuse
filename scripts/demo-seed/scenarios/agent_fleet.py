"""Four small, handcrafted, distinctly-named fabricated agents, spread over
the last few days - a Python/public-API port of the DB seeder's
`agent-fleet` scenario (packages/shared/scripts/seeder/scenarios/agent-fleet.ts),
kept in sync in spirit but reimplemented against the OTLP ingestion path
instead of direct ClickHouse writes.

Populates the Agents Tab for free: it lists distinct trace names observed in
the last 7 days, derived live - no separate seeding needed for that tab.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from hashlib import sha256
from typing import Any

from lib.otel_seed import ObservationSpec, TraceSpec

MODEL_PRICES: dict[str, dict[str, float]] = {
    "gpt-5.4": {"input": 1.25e-6, "output": 1e-5},
    "gpt-5.4-mini": {"input": 2.5e-7, "output": 2e-6},
}


def _usage_and_cost(model: str | None, usage: tuple[int, int] | None) -> dict[str, Any]:
    if not model or not usage:
        return {}
    prices = MODEL_PRICES[model]
    input_tokens, output_tokens = usage
    input_cost = input_tokens * prices["input"]
    output_cost = output_tokens * prices["output"]
    return {
        "usage_details": {
            "input": input_tokens,
            "output": output_tokens,
            "total": input_tokens + output_tokens,
        },
        "cost_details": {
            "input": input_cost,
            "output": output_cost,
            "total": input_cost + output_cost,
        },
    }


def _agent_base_time(slug: str) -> datetime:
    """Deterministic-ish anchor spread across the last 4 days so the fleet
    doesn't look like it all fired at the same instant."""
    digest = sha256(f"agent-fleet:{slug}".encode("utf-8")).hexdigest()
    offset_days = int(digest[:4], 16) % 4
    offset_hours = int(digest[4:8], 16) % 24
    offset_minutes = int(digest[8:12], 16) % 60
    now = datetime.now(timezone.utc)
    return now - timedelta(days=offset_days, hours=offset_hours, minutes=offset_minutes)


def _spec(
    slug: str,
    trace_name: str,
    user_id: str,
    tags: list[str],
    team: str,
    plan: list[dict[str, Any]],
) -> TraceSpec:
    base = _agent_base_time(slug)
    observations = []
    for step in plan:
        usage_cost = _usage_and_cost(step.get("model"), step.get("usage"))
        ttft = step.get("ttft")
        observations.append(
            ObservationSpec(
                key=step["key"],
                parent_key=step["parent_key"],
                obs_type=step["type"],
                name=step["name"],
                start=base + timedelta(milliseconds=step["start"]),
                end=base + timedelta(milliseconds=step["end"]),
                input=step.get("input"),
                output=step.get("output"),
                metadata={"scenario": "agent-fleet", **step.get("metadata", {})},
                model=step.get("model"),
                model_parameters=step.get("model_parameters"),
                completion_start=(
                    base + timedelta(milliseconds=step["start"] + ttft)
                    if ttft is not None
                    else None
                ),
                **usage_cost,
            )
        )
    return TraceSpec(
        slug=slug,
        name=trace_name,
        user_id=user_id,
        session_id=f"{slug}-session",
        tags=tags,
        metadata={"scenario": "agent-fleet", "team": team},
        release="2026.07.03-1",
        version="fleet-v1",
        observations=observations,
    )


def build_traces() -> list[TraceSpec]:
    return [
        _spec(
            slug="invoice-recon",
            trace_name="Invoice Reconciliation Agent",
            user_id="finance-ops@deloitte-demo.io",
            tags=["finance", "react-loop"],
            team="finance",
            plan=[
                {
                    "key": "root",
                    "parent_key": None,
                    "type": "agent",
                    "name": "invoice-reconciliation-agent",
                    "start": 0,
                    "end": 6820,
                    "input": {"batch_id": "AP-2026-0731", "invoice_count": 42},
                    "output": {"matched": 39, "flagged": 3, "status": "review_required"},
                },
                {
                    "key": "load-ledger",
                    "parent_key": "root",
                    "type": "tool",
                    "name": "erp.load-ledger-batch",
                    "start": 40,
                    "end": 812,
                    "input": {"batch_id": "AP-2026-0731"},
                    "output": {"rows": 42, "source": "sap-ap-export"},
                    "metadata": {"provider": "sap"},
                },
                {
                    "key": "llm-match",
                    "parent_key": "root",
                    "type": "generation",
                    "name": "llm.match-invoices",
                    "start": 860,
                    "end": 4118,
                    "model": "gpt-5.4",
                    "usage": (3102, 214),
                    "ttft": 302,
                    "model_parameters": {"temperature": 0.1, "max_tokens": 1024},
                    "input": {
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "Match purchase orders to invoice line items; flag "
                                    "amount or quantity mismatches over 2%."
                                ),
                            }
                        ]
                    },
                    "output": {"matched": 39, "flagged": 3},
                },
                {
                    "key": "flag-tool",
                    "parent_key": "root",
                    "type": "tool",
                    "name": "erp.flag-for-review",
                    "start": 4166,
                    "end": 4701,
                    "input": {
                        "invoice_ids": ["INV-88213", "INV-88240", "INV-88255"],
                        "reason": "amount_mismatch",
                    },
                    "output": {"flagged": 3, "queue": "ap-review"},
                    "metadata": {"provider": "sap"},
                },
                {
                    "key": "summary",
                    "parent_key": "root",
                    "type": "generation",
                    "name": "llm.summarize-batch",
                    "start": 4749,
                    "end": 6780,
                    "model": "gpt-5.4-mini",
                    "usage": (612, 88),
                    "ttft": 141,
                    "model_parameters": {"temperature": 0.3, "max_tokens": 256},
                    "input": {"matched": 39, "flagged": 3},
                    "output": {
                        "summary": (
                            "39/42 invoices auto-matched; 3 flagged for amount "
                            "mismatch and routed to AP review queue."
                        )
                    },
                },
            ],
        ),
        _spec(
            slug="contract-review",
            trace_name="Contract Review Workflow",
            user_id="legal-ops@deloitte-demo.io",
            tags=["legal", "workflow"],
            team="legal",
            plan=[
                {
                    "key": "root",
                    "parent_key": None,
                    "type": "agent",
                    "name": "contract-review-workflow",
                    "start": 0,
                    "end": 8940,
                    "input": {
                        "document": "MSA-Acme-Robotics-2026.pdf",
                        "clauses_checked": 18,
                    },
                    "output": {"risk_level": "medium", "redlines": 4},
                },
                {
                    "key": "extract",
                    "parent_key": "root",
                    "type": "tool",
                    "name": "doc.extract-clauses",
                    "start": 35,
                    "end": 1204,
                    "input": {"document": "MSA-Acme-Robotics-2026.pdf"},
                    "output": {"clauses": 18, "pages": 22},
                    "metadata": {"provider": "textract"},
                },
                {
                    "key": "llm-risk",
                    "parent_key": "root",
                    "type": "generation",
                    "name": "llm.assess-risk",
                    "start": 1252,
                    "end": 5911,
                    "model": "gpt-5.4",
                    "usage": (5210, 340),
                    "ttft": 388,
                    "model_parameters": {"temperature": 0.2, "max_tokens": 2048},
                    "input": {
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "Assess each clause against standard playbook "
                                    "positions; flag deviations and suggest redlines."
                                ),
                            }
                        ]
                    },
                    "output": {
                        "risk_level": "medium",
                        "flagged_clauses": [
                            "limitation-of-liability",
                            "termination-for-convenience",
                            "data-processing",
                            "indemnification",
                        ],
                    },
                },
                {
                    "key": "redline-tool",
                    "parent_key": "root",
                    "type": "tool",
                    "name": "doc.generate-redlines",
                    "start": 5959,
                    "end": 8890,
                    "input": {
                        "clauses": [
                            "limitation-of-liability",
                            "termination-for-convenience",
                            "data-processing",
                            "indemnification",
                        ]
                    },
                    "output": {
                        "redlines": 4,
                        "file": "MSA-Acme-Robotics-2026-redlined.pdf",
                    },
                    "metadata": {"provider": "internal-docgen"},
                },
            ],
        ),
        _spec(
            slug="meeting-notes",
            trace_name="Meeting Notes Summarizer",
            user_id="pmo@deloitte-demo.io",
            tags=["productivity", "single-shot"],
            team="pmo",
            plan=[
                {
                    "key": "root",
                    "parent_key": None,
                    "type": "agent",
                    "name": "meeting-notes-summarizer",
                    "start": 0,
                    "end": 2410,
                    "input": {
                        "meeting": "Weekly Steering Sync — 2026-07-28",
                        "minutes": 47,
                    },
                    "output": {"action_items": 5},
                },
                {
                    "key": "llm-summarize",
                    "parent_key": "root",
                    "type": "generation",
                    "name": "llm.summarize-transcript",
                    "start": 30,
                    "end": 2380,
                    "model": "gpt-5.4-mini",
                    "usage": (4890, 312),
                    "ttft": 226,
                    "model_parameters": {"temperature": 0.4, "max_tokens": 768},
                    "input": {
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "Summarize the meeting transcript into decisions "
                                    "and action items with owners."
                                ),
                            }
                        ]
                    },
                    "output": {
                        "decisions": 3,
                        "action_items": [
                            {"owner": "R. Iyer", "item": "Finalize Q3 staffing plan"},
                            {"owner": "M. Chen", "item": "Circulate revised timeline"},
                            {"owner": "S. Patel", "item": "Book vendor follow-up"},
                            {"owner": "R. Iyer", "item": "Update risk register"},
                            {"owner": "M. Chen", "item": "Draft steering deck v2"},
                        ],
                    },
                },
            ],
        ),
        _spec(
            slug="onboarding-assistant",
            trace_name="Onboarding Assistant",
            user_id="hr-ops@deloitte-demo.io",
            tags=["hr", "tool-calling"],
            team="hr",
            plan=[
                {
                    "key": "root",
                    "parent_key": None,
                    "type": "agent",
                    "name": "onboarding-assistant",
                    "start": 0,
                    "end": 3960,
                    "input": {
                        "employee_id": "EMP-40213",
                        "request": "provision laptop + access",
                    },
                    "output": {"tickets_created": 3, "status": "in_progress"},
                },
                {
                    "key": "llm-plan",
                    "parent_key": "root",
                    "type": "generation",
                    "name": "llm.plan-provisioning",
                    "start": 25,
                    "end": 1381,
                    "model": "gpt-5.4-mini",
                    "usage": (980, 96),
                    "ttft": 172,
                    "model_parameters": {"temperature": 0.2, "max_tokens": 256},
                    "input": {"employee_id": "EMP-40213", "role": "consultant"},
                    "output": {
                        "tickets": ["laptop-provision", "vpn-access", "email-account"]
                    },
                },
                {
                    "key": "it-ticket",
                    "parent_key": "root",
                    "type": "tool",
                    "name": "itsm.create-ticket",
                    "start": 1429,
                    "end": 2203,
                    "input": {"type": "laptop-provision", "employee_id": "EMP-40213"},
                    "output": {"ticket_id": "ITSM-88213", "status": "queued"},
                    "metadata": {"provider": "servicenow"},
                },
                {
                    "key": "access-ticket",
                    "parent_key": "root",
                    "type": "tool",
                    "name": "itsm.create-ticket",
                    "start": 2241,
                    "end": 3010,
                    "input": {"type": "vpn-access", "employee_id": "EMP-40213"},
                    "output": {"ticket_id": "ITSM-88214", "status": "queued"},
                    "metadata": {"provider": "servicenow"},
                },
                {
                    "key": "email-ticket",
                    "parent_key": "root",
                    "type": "tool",
                    "name": "itsm.create-ticket",
                    "start": 3048,
                    "end": 3901,
                    "input": {"type": "email-account", "employee_id": "EMP-40213"},
                    "output": {"ticket_id": "ITSM-88215", "status": "queued"},
                    "metadata": {"provider": "servicenow"},
                },
            ],
        ),
    ]
