"""Shared OTel-based seeding utilities for populating a deployed Langfuse
instance via its public ingestion path.

The legacy REST ingestion API (`/api/public/ingestion`) is deprecated and
does not let you set an authoritative observation `start_time`/`end_time` at
ingest - the server rewrites those fields to receipt time. The OpenTelemetry
endpoint (`/api/public/otel/v1/traces`) is the only ingest path that
preserves manually-set timestamps, which matters here since demo traces need
to look spread out over the last few days, not all created "just now".

The span/attribute plumbing below (langfuse.* attribute names, the
NonRecordingSpan trick for forcing a specific trace_id, root-span handling)
is adapted from Langfuse's own OTLP migration cookbook:
https://langfuse.com/guides/cookbook/example_data_migration
"""

from __future__ import annotations

import base64
import json
import os
from dataclasses import dataclass, field
from datetime import datetime, timezone
from hashlib import sha256
from typing import Any, Optional

import httpx
from opentelemetry import trace as otel_trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.trace import NonRecordingSpan, SpanContext, TraceFlags


def _dumps(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False, default=str)


def _to_ns(d: Optional[datetime]) -> Optional[int]:
    if d is None:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return int(d.timestamp() * 1_000_000_000)


def _set_scalar(span, key: str, value: Any) -> None:
    if value is None:
        return
    if isinstance(value, (str, bool, int, float)):
        span.set_attribute(key, value)
        return
    span.set_attribute(key, _dumps(value))


def deterministic_trace_id(seed: str) -> str:
    """32-hex-char OTel trace ID, stable across re-runs for the same seed."""
    return sha256(seed.encode("utf-8")).hexdigest()[:32]


def deterministic_span_id(seed: str) -> str:
    """16-hex-char OTel span ID, stable across re-runs for the same seed."""
    return sha256(seed.encode("utf-8")).hexdigest()[:16]


@dataclass
class LangfuseConfig:
    public_key: str
    secret_key: str
    base_url: str

    @classmethod
    def from_env(cls) -> "LangfuseConfig":
        base_url = (
            os.environ.get("LANGFUSE_BASE_URL") or os.environ.get("LANGFUSE_HOST") or ""
        ).rstrip("/")
        if not base_url:
            raise SystemExit(
                "Set LANGFUSE_BASE_URL (or LANGFUSE_HOST) to the deployed instance's URL."
            )
        try:
            return cls(
                public_key=os.environ["LANGFUSE_PUBLIC_KEY"],
                secret_key=os.environ["LANGFUSE_SECRET_KEY"],
                base_url=base_url,
            )
        except KeyError as exc:
            raise SystemExit(f"Missing required env var: {exc}") from exc

    @property
    def auth_header(self) -> str:
        token = base64.b64encode(
            f"{self.public_key}:{self.secret_key}".encode("utf-8")
        ).decode("ascii")
        return f"Basic {token}"


def build_tracer(cfg: LangfuseConfig, service_name: str):
    """Dedicated OTel pipeline pointed at the deployed instance's OTLP endpoint.

    `timeout=60` covers the corporate TLS-inspection proxy's slow SSL
    renegotiation - the same workaround the ReAct/Workflow agent seed
    scripts use for their httpx clients, since the work laptop sits behind
    the same network.
    """
    provider = TracerProvider(resource=Resource.create({"service.name": service_name}))
    exporter = OTLPSpanExporter(
        endpoint=f"{cfg.base_url}/api/public/otel/v1/traces",
        headers={
            "Authorization": cfg.auth_header,
            "x-langfuse-ingestion-version": "4",
        },
        timeout=60,
    )
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    return provider, provider.get_tracer(service_name)


def trace_exists(cfg: LangfuseConfig, trace_id: str) -> bool:
    """Idempotency check: does a trace with this id already exist?

    Uses the deprecated-but-still-served v1 trace-read endpoint so this
    works against self-hosted v3 or v4 without needing to know which one is
    deployed.
    """
    resp = httpx.get(
        f"{cfg.base_url}/api/public/traces/{trace_id}",
        headers={"Authorization": cfg.auth_header},
        timeout=60,
    )
    if resp.status_code == 200:
        return True
    if resp.status_code == 404:
        return False
    resp.raise_for_status()
    return False


def _parent_ctx(trace_id_hex: str, parent_span_id_hex: str):
    parent_sc = SpanContext(
        trace_id=int(trace_id_hex, 16),
        span_id=int(parent_span_id_hex, 16),
        is_remote=True,
        trace_flags=TraceFlags(0x01),
    )
    return otel_trace.set_span_in_context(NonRecordingSpan(parent_sc))


@dataclass
class ObservationSpec:
    key: str
    parent_key: Optional[str]
    obs_type: str  # lowercase Langfuse observation type: "agent" | "tool" | "generation" | "span" | ...
    name: str
    start: datetime
    end: datetime
    input: Any = None
    output: Any = None
    metadata: Optional[dict] = None
    model: Optional[str] = None
    model_parameters: Optional[dict] = None
    usage_details: Optional[dict] = None
    cost_details: Optional[dict] = None
    completion_start: Optional[datetime] = None


@dataclass
class TraceSpec:
    slug: str
    name: str
    user_id: Optional[str]
    session_id: Optional[str]
    tags: list = field(default_factory=list)
    metadata: dict = field(default_factory=dict)
    release: Optional[str] = None
    version: Optional[str] = None
    # First entry is the root observation (parent_key must be None).
    observations: list = field(default_factory=list)


def _set_observation_body(span, obs: ObservationSpec) -> None:
    if obs.input is not None:
        span.set_attribute("langfuse.observation.input", _dumps(obs.input))
    if obs.output is not None:
        span.set_attribute("langfuse.observation.output", _dumps(obs.output))
    for k, v in (obs.metadata or {}).items():
        _set_scalar(span, f"langfuse.observation.metadata.{k}", v)
    if obs.obs_type == "generation":
        _set_scalar(span, "langfuse.observation.model.name", obs.model)
        if obs.model_parameters:
            span.set_attribute(
                "langfuse.observation.model.parameters", _dumps(obs.model_parameters)
            )
        if obs.usage_details:
            span.set_attribute(
                "langfuse.observation.usage_details", _dumps(obs.usage_details)
            )
        if obs.cost_details:
            span.set_attribute(
                "langfuse.observation.cost_details", _dumps(obs.cost_details)
            )
        if obs.completion_start is not None:
            d = obs.completion_start
            if d.tzinfo is None:
                d = d.replace(tzinfo=timezone.utc)
            span.set_attribute(
                "langfuse.observation.completion_start_time",
                d.isoformat().replace("+00:00", "Z"),
            )


def seed_trace(tracer, spec: TraceSpec, trace_id_hex: str) -> None:
    """Push one TraceSpec as real OTel spans with explicit start/end times."""
    root = spec.observations[0]
    assert root.parent_key is None, "first observation in a TraceSpec must be the root"
    key_to_span_id: dict[str, str] = {}

    # Force trace_id via a throwaway, never-exported parent context - see
    # `_parent_ctx`'s docstring in the migration cookbook this is ported from.
    fake_parent_span_id = deterministic_span_id(f"{spec.slug}:__root_parent__")
    root_ctx = _parent_ctx(trace_id_hex, fake_parent_span_id)
    root_span = tracer.start_span(
        name=spec.name, start_time=_to_ns(root.start), context=root_ctx
    )
    try:
        _set_scalar(root_span, "langfuse.trace.name", spec.name)
        _set_scalar(root_span, "langfuse.user.id", spec.user_id)
        _set_scalar(root_span, "langfuse.session.id", spec.session_id)
        _set_scalar(root_span, "langfuse.release", spec.release)
        _set_scalar(root_span, "langfuse.version", spec.version)
        if spec.tags:
            root_span.set_attribute("langfuse.trace.tags", list(spec.tags))
        for k, v in (spec.metadata or {}).items():
            _set_scalar(root_span, f"langfuse.trace.metadata.{k}", v)
        if root.input is not None:
            root_span.set_attribute("langfuse.trace.input", _dumps(root.input))
        if root.output is not None:
            root_span.set_attribute("langfuse.trace.output", _dumps(root.output))

        root_span.set_attribute("langfuse.observation.type", root.obs_type)
        _set_observation_body(root_span, root)

        # Children whose parent_key is None (or the root's own key) nest
        # under the root span's *actual* SDK-assigned span id.
        actual_root_span_id_hex = format(root_span.get_span_context().span_id, "016x")
        key_to_span_id[root.key] = actual_root_span_id_hex

        for obs in spec.observations[1:]:
            parent_key = obs.parent_key or root.key
            parent_span_hex = key_to_span_id[parent_key]
            child_ctx = _parent_ctx(trace_id_hex, parent_span_hex)
            child = tracer.start_span(
                name=obs.name, start_time=_to_ns(obs.start), context=child_ctx
            )
            key_to_span_id[obs.key] = format(
                child.get_span_context().span_id, "016x"
            )
            try:
                child.set_attribute("langfuse.observation.type", obs.obs_type)
                _set_observation_body(child, obs)
            finally:
                child.end(end_time=_to_ns(obs.end))
    finally:
        root_span.end(end_time=_to_ns(root.end))
