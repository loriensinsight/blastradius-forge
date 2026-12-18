# BlastRadius Privacy Policy

**Effective Date:** December 17, 2026  
**Publisher:** BlastRadius (Lorien)  
**App Type:** Runs on Atlassian (Atlassian Forge serverless runtime)

## 1. Runs Entirely Inside Atlassian Cloud
BlastRadius is built strictly on the Atlassian Forge platform (`nodejs24.x`) with **zero external egress, zero third-party databases, and zero external LLM APIs**. All Teamwork Graph GraphQL queries (`/graphql/twg`), Jira REST calls, and Confluence REST calls execute inside Atlassian's managed cloud infrastructure.

## 2. Data Accessed & Permissions
BlastRadius requests only the granular Jira, Confluence, Storage, and Teamwork Graph read scopes required to compute release confidence and impact topology:
- Jira work items, issue links, comments, and project metadata (`read:jira-work`, `read:jira-user`, `write:jira-work` only when the user explicitly clicks "Post Risk Brief to Jira").
- Confluence pages and spaces (`read:space:confluence`, `read:page:confluence`, `write:page:confluence` only when the user explicitly clicks "Publish Release Brief to Confluence" or invokes the corresponding Rovo action).
- Teamwork Graph read scopes (`read:graph:*`) evaluated on behalf of the active Atlassian user (`api.asUser().requestTeamworkGraph`), meaning results strictly inherit the signed-in user's Atlassian permissions.
- Forge Key-Value Store (`storage:app`) to save historical project confidence snapshots.

## 3. Data Retention & Deletion
Historical release readiness snapshots remain inside your Atlassian Forge app storage partition. Uninstalling BlastRadius from your Atlassian site removes all app access immediately.

## 4. Contact
For privacy or security questions, open an issue in the public repository: `https://github.com/loriensinsight/blastradius-forge`.
