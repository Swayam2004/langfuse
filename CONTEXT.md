# Langfuse

Open source LLM engineering platform for developing, monitoring, evaluating,
and debugging AI applications.

## Language

**Skill**:
A registry entry in the Skills Registry describing what an agent can do,
modeled on Anthropic's Claude Skills format (a `SKILL.md` with YAML
frontmatter plus optional supporting files, packaged as a `.skill`/`.zip`
archive). Created either manually (a form) or by importing a package.
_Avoid_: Tool, capability (this app's Skill is a catalog entry, not a
callable function)

**Skill package**:
The `.zip` archive backing an imported Skill — a `SKILL.md` (required
`name`, `description` frontmatter) plus optional `scripts/`, `references/`,
`assets/` folders, per the Claude Skills spec (agentskills.io/specification).
_Avoid_: Bundle, artifact

**Skill package blob**:
The untouched bytes of an imported Skill's `.zip`, stored as one
content-hash-addressed object (mirrors how `Media` rows store uploads).
Not unpacked into individual files — see ADR 0001.

**Category / Frameworks** (Skill facets):
Registry-only classification fields on a Skill, used for the Skills Tab's
filter sidebar. Not part of the Claude Skills spec — always supplied by
explicit user input (form field), never inferred from a `SKILL.md`.
_Avoid_: Tag (these are two distinct, structured facets, not free-form tags)

**Agent** (Agents Tab):
A distinct trace name observed in this project's ClickHouse trace data over
the last 7 days — not a registered or persisted entity. "Connected agents"
are derived live, not stored.
_Avoid_: Registered agent, agent registration (no such concept exists in
this codebase — see the `demo-feature-tabs` map's "Agent definition scope"
decision)
