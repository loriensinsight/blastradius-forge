---
name: blast-radius-triage
description: Analyze Jira issue blast radius, release confidence scores, blocker chains, and cross-team reviewers using the Atlassian Teamwork Graph API before shipping software changes.
---

# BlastRadius Release & Impact Triage SOP

Use this skill when a software engineering team asks whether an issue, pull request, epic, or Jira project is safe to ship, who should review a risky change, or how upstream/downstream work items and Confluence ADRs are coupled.

## Workflow

1. **Single-Issue Impact Inspection:**
   Call `analyze-issue-blast-radius` with the Jira `issueKey` (e.g., `ENG-2`) to query Teamwork Graph relationships (`jiraWorkItem`, `jiraWorkItemHierarchy`, `jiraWorkItemDevelopmentArtifacts`, `jiraWorkItemGoals`, `jiraWorkItemComments`) plus linked Confluence ADRs/runbooks and return the 0-100 Release Confidence score, Blast Radius Tier (`LOW`, `ELEVATED`, `HIGH`, `CRITICAL`), and blocking graph paths.

2. **Project Release Radar Scan:**
   Call `scan-release-radar` with the Jira `projectKey` (e.g., `ENG`) to scan the entire project via `jiraSpaceWorkItems` and `atlassianTeamsBySpace`, identify open blockers, calculate project-wide bus-factor concentration, and rank the highest-risk issues.

3. **Reviewer & Bus-Factor Mitigation:**
   Call `recommend-reviewers` with the Jira `issueKey` whenever an issue has single-owner concentration, missing runbook review, or cross-team dependencies. Surface Teamwork Graph Confluence contributors, blocking-issue owners, and adjacent team engineers with clear rationales.

4. **Publish Release Readiness Brief:**
   Only when the user explicitly requests publishing a snapshot or release brief to Confluence, call `publish-release-brief` with `projectKey` and optional `spaceKey`.

## Guardrails

- Distinguish data observed from Teamwork Graph (`/graphql/twg`) and Jira/Confluence REST responses; never invent ARIs, PRs, or blockers.
- Highlight open `BLOCKED_BY` links and missing Confluence runbooks at the top of every triage summary.
