# BlastRadius — Teamwork Graph Impact & Release-Confidence Radar

> **Atlassian Codegeist 2026 Submission** · Category: **Apps for Software Teams** · Bonus Track: **Best apps with Teamwork Graph integration**

BlastRadius is a 100% **Runs on Atlassian** Forge application (`nodejs24.x`) that queries Atlassian's **Teamwork Graph API** (`/graphql/twg`) to map multi-hop release dependencies, detect single-owner bus-factor bottlenecks, surface cross-team reviewers, and score every Jira issue and software project on a deterministic **0–100 Release Confidence** scale before teams ship.

---

## Why BlastRadius?

Software teams routinely discover hidden blockers, outdated Confluence runbooks, or single-engineer knowledge silos only *after* a merge breaks staging or stalls a release. Issue lists alone hide cross-product context across Jira hierarchies, Confluence ADRs, external pull requests/deployments, Atlassian Teams, and Atlassian Goals.

BlastRadius unifies those signals inside Jira using **Teamwork Graph GraphQL queries**:

1. **Interactive SVG Impact Topology (`jira:issuePanel` & `jira:projectPage`)**
   - Visualizes upstream `BLOCKED_BY` chains, downstream `BLOCKS` fan-out, linked Confluence ADRs/runbooks (plus 2-hop linked pages), development artifacts, Atlassian Goals, Atlassian Teams, and contributor ownership.
   - Highlights nodes hydrated from **Teamwork Graph (`/graphql/twg`)** with `TWG` provenance badges and an interactive **Atlassian ARI Inspector** (`ari:cloud:jira:...`, `ari:cloud:confluence:...`, `ari:cloud:identity::...`).
2. **Deterministic 5-Pillar Release Confidence Engine (0–100)**
   - **Dependency Containment (30 pts):** Open blockers and downstream blast radius.
   - **ADR & Runbook Coverage (20 pts):** Linked Confluence specs and active doc contributors.
   - **Bus-Factor Resilience (20 pts):** Contributor diversity across Jira issues and Confluence pages.
   - **Delivery & Review Signal (15 pts):** Connected PRs/deployments/builds and recent review discussions.
   - **Goal & Epic Alignment (15 pts):** Parent Epic or Atlassian Goal linkage.
3. **Ranked Cross-Team Reviewer Recommendations**
   - Surfaces blocker owners, Confluence ADR/runbook authors, and owning team peers ranked by graph proximity so teams assign the right second pair of eyes immediately.
4. **Rovo Agent + Reusable Rovo Skill (`rovo:agent` + `rovo:skill`)**
   - **BlastRadius Navigator** (`rovo:agent`) paired with `skills/blast-radius-triage/SKILL.md` (`rovo:skill`) lets developers triage `ENG-2` or scan a whole project radar directly in Rovo Chat.
5. **1-Click Jira & Confluence Actions + `@forge/kvs` History**
   - Post a structured ADF Release Readiness Brief directly as a Jira comment, publish a Confluence Release Readiness Snapshot page, and track project confidence snapshots over time in Forge Key-Value Store.

---

## Teamwork Graph API Queries Executed (`/graphql/twg`)

BlastRadius calls `api.asUser().requestTeamworkGraph(...)` with granular `read:graph:*` scopes so every result honors the active user's Atlassian permissions:

- `echo` connectivity check (`BlastRadius_Echo`)
- Direct Object Query: `jiraWorkItem(id: $issueAri)`
- Curated Queries:
  - `jiraWorkItemHierarchy`
  - `jiraWorkItemDevelopmentArtifacts`
  - `jiraWorkItemGoals`
  - `jiraWorkItemComments`
  - `jiraSpaceWorkItems`
  - `atlassianTeamsBySpace`
  - `atlassianUserContent`
  - `confluencePageLinkedConfluencePages` & `confluencePageContributors`

A live **TWG Telemetry** drawer inside both Jira views displays every executed query, latency in milliseconds, node count, and hydration status.

---

## Architecture

- **Runtime:** Atlassian Forge `nodejs24.x` (`Runs on Atlassian`, zero external servers)
- **Backend:** TypeScript (`src/core/blastRadius.ts`, `src/services/twg.ts`, `src/services/atlassian.ts`, `src/index.ts`)
- **Frontend:** React 19 + Tailwind CSS v4 + `@forge/bridge` Custom UI (`static/ui/`)
- **Tests:** `node:test` unit suite (`src/core/blastRadius.test.ts`) + TypeScript type checks

## License

MIT License — see [TERMS.md](./TERMS.md) and [PRIVACY.md](./PRIVACY.md).
