import { prisma } from "../../../src/db";
import {
  ScenarioContext,
  ScenarioDefinition,
  SeedError,
  SeedSummary,
} from "./types";

/**
 * Populates the project-scoped Postgres `skills` table (the Skills Tab
 * registry) with a fixed set of agent-skill definitions modeled on real,
 * publicly-documented sources — Anthropic's official Claude Skills repo,
 * LangChain/LangGraph docs, AWS Strands Agents repos, the original ReAct
 * paper's code release, official MCP reference servers, and LlamaHub — so
 * every `sourceUrl` resolves to a real, live page instead of a fictitious
 * repo. See `.scratch/skills-registry-agents-parity/research/real-skills.md`
 * for the full research trail behind each entry. Spans the four demo
 * frameworks (LangGraph, Strands, ReAct, Workflow) and the categories
 * locked in the Skills schema decision (Research, Retrieval, Planning,
 * Tool Use). Postgres-only — no ClickHouse writes, unlike every other
 * scenario here.
 */

type SkillSpec = {
  name: string;
  description: string;
  category: "Research" | "Retrieval" | "Planning" | "Tool Use";
  frameworks: string[];
  sourceUrl?: string;
};

const SKILLS: SkillSpec[] = [
  {
    name: "MCP Builder",
    description:
      "Anthropic's official Claude Skill for scaffolding a Model Context Protocol server (reference docs and scripts) so an agent can expose new tools.",
    category: "Tool Use",
    frameworks: ["Workflow"],
    sourceUrl:
      "https://github.com/anthropics/skills/tree/main/skills/mcp-builder",
  },
  {
    name: "Webapp Testing",
    description:
      "Anthropic's official Claude Skill that drives browser-based testing of web applications, with scripts and examples for exercising a running app.",
    category: "Tool Use",
    frameworks: ["Workflow"],
    sourceUrl:
      "https://github.com/anthropics/skills/tree/main/skills/webapp-testing",
  },
  {
    name: "Skill Creator",
    description:
      "Anthropic's official Claude Skill for authoring new Agent Skills — scaffolds SKILL.md, references, scripts, and an eval viewer.",
    category: "Planning",
    frameworks: ["Workflow"],
    sourceUrl:
      "https://github.com/anthropics/skills/tree/main/skills/skill-creator",
  },
  {
    name: "Claude API Skill",
    description:
      "Anthropic's official Claude Skill bundling up-to-date Claude API reference material and SDK usage examples across eight languages.",
    category: "Tool Use",
    frameworks: ["Workflow"],
    sourceUrl:
      "https://github.com/anthropics/skills/tree/main/skills/claude-api",
  },
  {
    name: "Agentic RAG with LangGraph",
    description:
      "Official LangChain/LangGraph tutorial building a retrieval agent that decides whether to search a vector store or answer directly, with relevance grading and query rewriting.",
    category: "Retrieval",
    frameworks: ["LangGraph"],
    sourceUrl: "https://docs.langchain.com/oss/python/langgraph/agentic-rag",
  },
  {
    name: "Plan-and-Execute Agents",
    description:
      "Official LangChain architecture for planner + executor agents: a planner LLM emits a multi-step plan, executors invoke tools per step without re-consulting the planner each time.",
    category: "Planning",
    frameworks: ["LangGraph"],
    sourceUrl: "https://www.langchain.com/blog/planning-agents",
  },
  {
    name: "Strands Agents Tools",
    description:
      "Official AWS Strands Agents tool library: file ops, shell exec, HTTP requests, web search and retrieval, Python exec, AWS integrations, memory backends, and multi-agent coordination.",
    category: "Tool Use",
    frameworks: ["Strands"],
    sourceUrl: "https://github.com/strands-agents/tools",
  },
  {
    name: "Strands Agentic RAG",
    description:
      "Official Strands Agents SDK sample walking through an Agentic RAG implementation alongside architectural patterns and evaluation tutorials.",
    category: "Retrieval",
    frameworks: ["Strands"],
    sourceUrl: "https://github.com/strands-agents/samples",
  },
  {
    name: "ReAct: Reasoning and Acting",
    description:
      "Original ReAct paper's code release — interleaved reasoning and tool actions via a Wikipedia API, evaluated on HotpotQA, FEVER, AlfWorld, and WebShop.",
    category: "Research",
    frameworks: ["ReAct"],
    sourceUrl: "https://github.com/ysymyth/ReAct",
  },
  {
    name: "MCP Sequential Thinking Server",
    description:
      "Official Anthropic/MCP reference server that gives an agent a scratchpad for dynamic, reflective step-by-step problem solving before acting.",
    category: "Planning",
    frameworks: ["Workflow"],
    sourceUrl: "https://github.com/modelcontextprotocol/servers",
  },
  {
    name: "MCP Fetch Server",
    description:
      "Official Anthropic/MCP reference server for retrieving and converting live web content into a form suited for LLM consumption.",
    category: "Retrieval",
    frameworks: ["Workflow"],
    sourceUrl: "https://github.com/modelcontextprotocol/servers",
  },
  {
    name: "LlamaHub",
    description:
      "LlamaIndex's integration marketplace of data loaders, agent tools, and packs for wiring retrieval-augmented agents to external knowledge sources.",
    category: "Retrieval",
    frameworks: ["Workflow"],
    sourceUrl: "https://llamahub.ai/",
  },
  {
    name: "Strands Multi-Agent Systems",
    description:
      "Official Strands Agents SDK fundamentals track plus multi-agent system tutorials covering orchestration and coordination patterns.",
    category: "Planning",
    frameworks: ["Strands"],
    sourceUrl: "https://github.com/strands-agents/samples",
  },
];

const skillsLink = (ctx: ScenarioContext): string =>
  `${ctx.baseUrl}/project/${ctx.projectId}/skills`;

const run = async (
  ctx: ScenarioContext,
  params: Record<string, string | number | boolean>,
): Promise<SeedSummary> => {
  const startedAt = Date.now();
  const names = SKILLS.map((s) => s.name);

  if (ctx.dryRun) {
    return {
      scenario: "skills",
      target: "postgres",
      params,
      projectId: ctx.projectId,
      environment: ctx.environment,
      traceIds: [],
      sessionIds: [],
      counts: { skills: SKILLS.length },
      verified: {},
      links: [skillsLink(ctx)],
      dryRun: true,
      durationMs: Date.now() - startedAt,
    };
  }

  ctx.log(`writing ${SKILLS.length} skill rows (${names.join(", ")})`);
  for (const skill of SKILLS) {
    await prisma.skill.upsert({
      where: {
        projectId_name: { projectId: ctx.projectId, name: skill.name },
      },
      create: {
        projectId: ctx.projectId,
        name: skill.name,
        description: skill.description,
        category: skill.category,
        frameworks: skill.frameworks,
        sourceUrl: skill.sourceUrl,
      },
      update: {
        description: skill.description,
        category: skill.category,
        frameworks: skill.frameworks,
        sourceUrl: skill.sourceUrl,
      },
    });
  }

  const verifiedCount = await prisma.skill.count({
    where: { projectId: ctx.projectId, name: { in: names } },
  });

  if (verifiedCount < SKILLS.length) {
    throw new SeedError(
      `Readback mismatch: expected ${SKILLS.length} skills, found ${verifiedCount}`,
    );
  }

  return {
    scenario: "skills",
    target: "postgres",
    params,
    projectId: ctx.projectId,
    environment: ctx.environment,
    traceIds: [],
    sessionIds: [],
    counts: { skills: SKILLS.length },
    verified: { skills: verifiedCount },
    links: [skillsLink(ctx)],
    dryRun: false,
    durationMs: Date.now() - startedAt,
  };
};

export const skillsScenario: ScenarioDefinition = {
  name: "skills",
  description:
    "Thirteen agent-skill definitions modeled on real, verified public sources (Anthropic's official Claude Skills repo, LangGraph docs, AWS Strands Agents repos, the ReAct paper, MCP reference servers, LlamaHub) spanning the four demo frameworks and Research/Retrieval/Planning/Tool Use categories, for the Skills Tab registry. Postgres-only, no ClickHouse writes.",
  supportsV4: false,
  flags: [],
  run,
};
