import {
  createTrace,
  createObservation,
  createTracesCh,
  createObservationsCh,
  createEventsCh,
  ObservationRecordInsertType,
} from "../../../src/server";
import { ObservationType } from "../../../src/domain";
import { observationToEvent, traceToEvent } from "./event-mirror";
import { utcDayStartMs, jitter } from "./rng";
import {
  chunk,
  ScenarioContext,
  ScenarioDefinition,
  SeedError,
  SeedSummary,
} from "./types";
import { countRows, traceLink } from "./verify";

/**
 * Several small, distinctly-named fabricated agents so the Agents Tab (which
 * lists distinct trace.name values) shows a fleet, not one agent run many
 * times. Every trace is handcrafted like support-agent (real-looking
 * payloads, deterministic timings) but shorter — these are background fleet
 * variety, not the primary drill-down demo stop.
 */

const MODEL_PRICES: Record<string, { input: number; output: number }> = {
  "gpt-5.4": { input: 1.25e-6, output: 1e-5 },
  "gpt-5.4-mini": { input: 2.5e-7, output: 2e-6 },
};

type DemoObs = {
  key: string;
  parentKey: string | null;
  type: ObservationType;
  name: string;
  /** ms offsets from the trace timestamp */
  start: number;
  end: number;
  input?: unknown;
  output?: unknown;
  metadata?: Record<string, string>;
  model?: keyof typeof MODEL_PRICES;
  /** [input tokens, output tokens] — generations only */
  usage?: [number, number];
  ttft?: number;
  modelParameters?: Record<string, unknown>;
};

type AgentSpec = {
  slug: string;
  traceName: string;
  userId: string;
  tags: string[];
  input: unknown;
  output: unknown;
  metadata: Record<string, string>;
  plan: DemoObs[];
};

const AGENTS: AgentSpec[] = [
  {
    slug: "invoice-recon",
    traceName: "Invoice Reconciliation Agent",
    userId: "finance-ops@deloitte-demo.io",
    tags: ["finance", "react-loop"],
    input: { batch_id: "AP-2026-0731", invoice_count: 42 },
    output: { matched: 39, flagged: 3, status: "review_required" },
    metadata: { scenario: "agent-fleet", team: "finance" },
    plan: [
      {
        key: "root",
        parentKey: null,
        type: "AGENT",
        name: "invoice-reconciliation-agent",
        start: 0,
        end: 6820,
        input: { batch_id: "AP-2026-0731", invoice_count: 42 },
        output: { matched: 39, flagged: 3, status: "review_required" },
      },
      {
        key: "load-ledger",
        parentKey: "root",
        type: "TOOL",
        name: "erp.load-ledger-batch",
        start: 40,
        end: 812,
        input: { batch_id: "AP-2026-0731" },
        output: { rows: 42, source: "sap-ap-export" },
        metadata: { provider: "sap" },
      },
      {
        key: "llm-match",
        parentKey: "root",
        type: "GENERATION",
        name: "llm.match-invoices",
        start: 860,
        end: 4118,
        model: "gpt-5.4",
        usage: [3102, 214],
        ttft: 302,
        modelParameters: { temperature: 0.1, max_tokens: 1024 },
        input: {
          messages: [
            {
              role: "system",
              content:
                "Match purchase orders to invoice line items; flag amount " +
                "or quantity mismatches over 2%.",
            },
          ],
        },
        output: { matched: 39, flagged: 3 },
      },
      {
        key: "flag-tool",
        parentKey: "root",
        type: "TOOL",
        name: "erp.flag-for-review",
        start: 4166,
        end: 4701,
        input: {
          invoice_ids: ["INV-88213", "INV-88240", "INV-88255"],
          reason: "amount_mismatch",
        },
        output: { flagged: 3, queue: "ap-review" },
        metadata: { provider: "sap" },
      },
      {
        key: "summary",
        parentKey: "root",
        type: "GENERATION",
        name: "llm.summarize-batch",
        start: 4749,
        end: 6780,
        model: "gpt-5.4-mini",
        usage: [612, 88],
        ttft: 141,
        modelParameters: { temperature: 0.3, max_tokens: 256 },
        input: { matched: 39, flagged: 3 },
        output: {
          summary:
            "39/42 invoices auto-matched; 3 flagged for amount mismatch " +
            "and routed to AP review queue.",
        },
      },
    ],
  },
  {
    slug: "contract-review",
    traceName: "Contract Review Workflow",
    userId: "legal-ops@deloitte-demo.io",
    tags: ["legal", "workflow"],
    input: { document: "MSA-Acme-Robotics-2026.pdf", clauses_checked: 18 },
    output: { risk_level: "medium", redlines: 4 },
    metadata: { scenario: "agent-fleet", team: "legal" },
    plan: [
      {
        key: "root",
        parentKey: null,
        type: "AGENT",
        name: "contract-review-workflow",
        start: 0,
        end: 8940,
        input: { document: "MSA-Acme-Robotics-2026.pdf", clauses_checked: 18 },
        output: { risk_level: "medium", redlines: 4 },
      },
      {
        key: "extract",
        parentKey: "root",
        type: "TOOL",
        name: "doc.extract-clauses",
        start: 35,
        end: 1204,
        input: { document: "MSA-Acme-Robotics-2026.pdf" },
        output: { clauses: 18, pages: 22 },
        metadata: { provider: "textract" },
      },
      {
        key: "llm-risk",
        parentKey: "root",
        type: "GENERATION",
        name: "llm.assess-risk",
        start: 1252,
        end: 5911,
        model: "gpt-5.4",
        usage: [5210, 340],
        ttft: 388,
        modelParameters: { temperature: 0.2, max_tokens: 2048 },
        input: {
          messages: [
            {
              role: "system",
              content:
                "Assess each clause against standard playbook positions; " +
                "flag deviations and suggest redlines.",
            },
          ],
        },
        output: {
          risk_level: "medium",
          flagged_clauses: [
            "limitation-of-liability",
            "termination-for-convenience",
            "data-processing",
            "indemnification",
          ],
        },
      },
      {
        key: "redline-tool",
        parentKey: "root",
        type: "TOOL",
        name: "doc.generate-redlines",
        start: 5959,
        end: 8890,
        input: {
          clauses: [
            "limitation-of-liability",
            "termination-for-convenience",
            "data-processing",
            "indemnification",
          ],
        },
        output: { redlines: 4, file: "MSA-Acme-Robotics-2026-redlined.pdf" },
        metadata: { provider: "internal-docgen" },
      },
    ],
  },
  {
    slug: "meeting-notes",
    traceName: "Meeting Notes Summarizer",
    userId: "pmo@deloitte-demo.io",
    tags: ["productivity", "single-shot"],
    input: { meeting: "Weekly Steering Sync — 2026-07-28", minutes: 47 },
    output: { action_items: 5 },
    metadata: { scenario: "agent-fleet", team: "pmo" },
    plan: [
      {
        key: "root",
        parentKey: null,
        type: "AGENT",
        name: "meeting-notes-summarizer",
        start: 0,
        end: 2410,
        input: { meeting: "Weekly Steering Sync — 2026-07-28", minutes: 47 },
        output: { action_items: 5 },
      },
      {
        key: "llm-summarize",
        parentKey: "root",
        type: "GENERATION",
        name: "llm.summarize-transcript",
        start: 30,
        end: 2380,
        model: "gpt-5.4-mini",
        usage: [4890, 312],
        ttft: 226,
        modelParameters: { temperature: 0.4, max_tokens: 768 },
        input: {
          messages: [
            {
              role: "system",
              content:
                "Summarize the meeting transcript into decisions and " +
                "action items with owners.",
            },
          ],
        },
        output: {
          decisions: 3,
          action_items: [
            { owner: "R. Iyer", item: "Finalize Q3 staffing plan" },
            { owner: "M. Chen", item: "Circulate revised timeline" },
            { owner: "S. Patel", item: "Book vendor follow-up" },
            { owner: "R. Iyer", item: "Update risk register" },
            { owner: "M. Chen", item: "Draft steering deck v2" },
          ],
        },
      },
    ],
  },
  {
    slug: "onboarding-assistant",
    traceName: "Onboarding Assistant",
    userId: "hr-ops@deloitte-demo.io",
    tags: ["hr", "tool-calling"],
    input: { employee_id: "EMP-40213", request: "provision laptop + access" },
    output: { tickets_created: 3, status: "in_progress" },
    metadata: { scenario: "agent-fleet", team: "hr" },
    plan: [
      {
        key: "root",
        parentKey: null,
        type: "AGENT",
        name: "onboarding-assistant",
        start: 0,
        end: 3960,
        input: {
          employee_id: "EMP-40213",
          request: "provision laptop + access",
        },
        output: { tickets_created: 3, status: "in_progress" },
      },
      {
        key: "llm-plan",
        parentKey: "root",
        type: "GENERATION",
        name: "llm.plan-provisioning",
        start: 25,
        end: 1381,
        model: "gpt-5.4-mini",
        usage: [980, 96],
        ttft: 172,
        modelParameters: { temperature: 0.2, max_tokens: 256 },
        input: { employee_id: "EMP-40213", role: "consultant" },
        output: {
          tickets: ["laptop-provision", "vpn-access", "email-account"],
        },
      },
      {
        key: "it-ticket",
        parentKey: "root",
        type: "TOOL",
        name: "itsm.create-ticket",
        start: 1429,
        end: 2203,
        input: { type: "laptop-provision", employee_id: "EMP-40213" },
        output: { ticket_id: "ITSM-88213", status: "queued" },
        metadata: { provider: "servicenow" },
      },
      {
        key: "access-ticket",
        parentKey: "root",
        type: "TOOL",
        name: "itsm.create-ticket",
        start: 2241,
        end: 3010,
        input: { type: "vpn-access", employee_id: "EMP-40213" },
        output: { ticket_id: "ITSM-88214", status: "queued" },
        metadata: { provider: "servicenow" },
      },
      {
        key: "email-ticket",
        parentKey: "root",
        type: "TOOL",
        name: "itsm.create-ticket",
        start: 3048,
        end: 3901,
        input: { type: "email-account", employee_id: "EMP-40213" },
        output: { ticket_id: "ITSM-88215", status: "queued" },
        metadata: { provider: "servicenow" },
      },
    ],
  },
];

const run = async (
  ctx: ScenarioContext,
  params: Record<string, string | number | boolean>,
): Promise<SeedSummary> => {
  const startedAt = Date.now();
  const withV4 = params["v4"] as boolean;
  const dayStart = utcDayStartMs();

  const traceIds = AGENTS.map((a) => `${ctx.idPrefix}-${a.slug}`);
  const sessionIds = AGENTS.map((a) => `${ctx.idPrefix}-${a.slug}-session`);
  // Spread agents across the last few days so the fleet doesn't look like it
  // all fired at the same instant, without touching wall-clock or rng stream.
  const traceTimestamps = AGENTS.map(
    (_, i) => dayStart - jitter(ctx.seed, i, 4) * 86_400_000,
  );

  if (ctx.dryRun) {
    return {
      scenario: "agent-fleet",
      target: "clickhouse",
      params,
      projectId: ctx.projectId,
      environment: ctx.environment,
      traceIds,
      sessionIds,
      counts: {
        traces: AGENTS.length,
        observations: AGENTS.reduce((n, a) => n + a.plan.length, 0),
        events: withV4 ? AGENTS.reduce((n, a) => n + a.plan.length + 1, 0) : 0,
      },
      verified: {},
      links: traceIds.map((id, i) => traceLink(ctx, id, traceTimestamps[i])),
      dryRun: true,
      durationMs: Date.now() - startedAt,
    };
  }

  const allObservations: ObservationRecordInsertType[] = [];
  const allEvents: ReturnType<typeof observationToEvent>[] = [];
  const traces = AGENTS.map((agent, i) => {
    const traceId = traceIds[i];
    const traceTimestamp = traceTimestamps[i];
    const root = agent.plan[0];

    const trace = createTrace({
      id: traceId,
      project_id: ctx.projectId,
      environment: ctx.environment,
      name: agent.traceName,
      timestamp: traceTimestamp,
      user_id: agent.userId,
      session_id: sessionIds[i],
      release: "2026.07.03-1",
      version: "fleet-v1",
      tags: agent.tags,
      public: false,
      bookmarked: false,
      metadata: agent.metadata,
      input: JSON.stringify(root.input ?? agent.input),
      output: JSON.stringify(root.output ?? agent.output),
      created_at: Date.now(),
      updated_at: Date.now(),
      event_ts: Date.now(),
    });

    const keyToId = new Map<string, string>(
      agent.plan.map((p, j) => [p.key, `${traceId}-obs-${j}`]),
    );

    const observations: ObservationRecordInsertType[] = agent.plan.map((p) => {
      const prices = p.model ? MODEL_PRICES[p.model] : null;
      const [usageInput, usageOutput] = p.usage ?? [0, 0];
      const inputCost = prices ? usageInput * prices.input : 0;
      const outputCost = prices ? usageOutput * prices.output : 0;

      return createObservation({
        id: keyToId.get(p.key)!,
        trace_id: traceId,
        project_id: ctx.projectId,
        environment: ctx.environment,
        type: p.type,
        parent_observation_id:
          p.parentKey === null ? null : (keyToId.get(p.parentKey) ?? null),
        name: p.name,
        start_time: traceTimestamp + p.start,
        end_time: traceTimestamp + p.end,
        completion_start_time:
          p.ttft !== undefined ? traceTimestamp + p.start + p.ttft : null,
        level: "DEFAULT",
        status_message: null,
        version: null,
        input: p.input !== undefined ? JSON.stringify(p.input) : null,
        output: p.output !== undefined ? JSON.stringify(p.output) : null,
        metadata: { scenario: "agent-fleet", ...p.metadata },
        provided_model_name: p.model ?? null,
        internal_model_id: null,
        model_parameters: p.modelParameters
          ? JSON.stringify(p.modelParameters)
          : "{}",
        ...(prices
          ? {
              provided_usage_details: {
                input: usageInput,
                output: usageOutput,
                total: usageInput + usageOutput,
              },
              usage_details: {
                input: usageInput,
                output: usageOutput,
                total: usageInput + usageOutput,
              },
              provided_cost_details: { input: inputCost, output: outputCost },
              cost_details: {
                input: inputCost,
                output: outputCost,
                total: inputCost + outputCost,
              },
              total_cost: inputCost + outputCost,
            }
          : {
              provided_usage_details: {},
              usage_details: {},
              provided_cost_details: {},
              cost_details: {},
              total_cost: null,
            }),
        prompt_id: null,
        prompt_name: null,
        prompt_version: null,
        created_at: Date.now(),
        updated_at: Date.now(),
        event_ts: Date.now(),
      });
    });

    allObservations.push(...observations);
    if (withV4) {
      allEvents.push(
        traceToEvent(trace),
        ...observations.map((o) => observationToEvent(o, trace)),
      );
    }

    return trace;
  });

  const counts: Record<string, number> = {
    traces: traces.length,
    observations: allObservations.length,
    events: allEvents.length,
  };

  ctx.log(
    `writing ${traces.length} fleet traces (${traces.map((t) => t.name).join(", ")}), ${allObservations.length} observations${withV4 ? `, ${allEvents.length} events` : ""}`,
  );
  await createTracesCh(traces);
  for (const batch of chunk(allObservations, 1000)) {
    await createObservationsCh(batch);
  }
  for (const batch of chunk(allEvents, 500)) {
    await createEventsCh(batch);
  }

  const verified: Record<string, number> = {
    traces: await countRows(
      "traces",
      `project_id = {projectId: String} AND id IN ({traceIds: Array(String)})`,
      { projectId: ctx.projectId, traceIds },
      "uniqExact(id)",
    ),
    observations: await countRows(
      "observations",
      `project_id = {projectId: String} AND trace_id IN ({traceIds: Array(String)})`,
      { projectId: ctx.projectId, traceIds },
      "uniqExact(id)",
    ),
  };
  if (withV4) {
    verified.events = await countRows(
      "events_full",
      `project_id = {projectId: String} AND trace_id IN ({traceIds: Array(String)})`,
      { projectId: ctx.projectId, traceIds },
      "uniqExact(span_id)",
    );
  }

  if (verified.traces < traces.length) {
    throw new SeedError(
      `Readback mismatch: expected ${traces.length} traces, found ${verified.traces}`,
    );
  }
  if (verified.observations < allObservations.length) {
    throw new SeedError(
      `Readback mismatch: expected ${allObservations.length} observations, found ${verified.observations}`,
    );
  }
  if (withV4 && verified.events < allEvents.length) {
    throw new SeedError(
      `Readback mismatch: expected ${allEvents.length} events_full rows, found ${verified.events}`,
    );
  }

  return {
    scenario: "agent-fleet",
    target: "clickhouse",
    params,
    projectId: ctx.projectId,
    environment: ctx.environment,
    traceIds,
    sessionIds,
    counts,
    verified,
    links: traces.map((t, i) => traceLink(ctx, t.id, traceTimestamps[i])),
    dryRun: false,
    durationMs: Date.now() - startedAt,
  };
};

export const agentFleetScenario: ScenarioDefinition = {
  name: "agent-fleet",
  description:
    "Four small, handcrafted, distinctly-named fabricated agents (Invoice Reconciliation Agent, Contract Review Workflow, Meeting Notes Summarizer, Onboarding Assistant) spread over the last few days — fleet variety for the Agents Tab alongside the real ReAct/Workflow/Strands agent traces. Real-looking payloads, deterministic timings, no model provider keys required.",
  supportsV4: true,
  flags: [
    {
      flag: "v4",
      type: "boolean",
      default: false,
      description: "also mirror into v4 events_full/events_core",
    },
  ],
  run,
};
