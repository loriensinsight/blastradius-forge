export type NodeKind =
  | 'issue'
  | 'blocker'
  | 'confluence'
  | 'goal'
  | 'dev_artifact'
  | 'person'
  | 'team';

export type EdgeRelation =
  | 'BLOCKS'
  | 'BLOCKED_BY'
  | 'PARENT'
  | 'CHILD'
  | 'LINKED'
  | 'DOCUMENTS'
  | 'ALIGNS_GOAL'
  | 'DEPLOYS'
  | 'OWNED_BY'
  | 'CONTRIBUTOR'
  | 'TEAM';

export type DataSource = 'twg' | 'jira' | 'confluence';

export type BlastRadiusTier = 'LOW' | 'ELEVATED' | 'HIGH' | 'CRITICAL';

export interface GraphNode {
  id: string;
  ari: string;
  kind: NodeKind;
  label: string;
  subtitle: string;
  status: string;
  url?: string;
  source: DataSource;
  riskWeight: number;
  accountId?: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: EdgeRelation;
}

export interface TwgQueryTrace {
  name: string;
  status: 'ok' | 'error' | 'empty';
  latencyMs: number;
  nodeCount: number;
  detail: string;
}

export interface PillarScore {
  key: 'dependencies' | 'knowledge' | 'ownership' | 'delivery' | 'alignment';
  label: string;
  score: number;
  maxScore: number;
  summary: string;
}

export interface ReviewerSuggestion {
  id: string;
  displayName: string;
  role: string;
  rationale: string;
  source: DataSource;
  ari: string;
  priority: number;
}

export interface ChecklistItem {
  id: string;
  status: 'pass' | 'warn' | 'fail';
  label: string;
  detail: string;
}

export interface BlastRadiusInput {
  cloudId: string;
  siteUrl: string;
  projectKey: string;
  issueId: string;
  issueKey: string;
  issueSummary: string;
  issueStatus: string;
  statusCategory: 'new' | 'indeterminate' | 'done';
  priority: string;
  assignee?: { accountId?: string; displayName: string; source: DataSource } | null;
  reporter?: { accountId?: string; displayName: string; source: DataSource } | null;
  relatedIssues: Array<{
    id?: string;
    key: string;
    summary: string;
    status: string;
    statusCategory: 'new' | 'indeterminate' | 'done';
    relation: 'BLOCKS' | 'BLOCKED_BY' | 'PARENT' | 'CHILD' | 'LINKED';
    assigneeName?: string;
    assigneeAccountId?: string;
    url?: string;
    source: DataSource;
  }>;
  confluencePages: Array<{
    pageId: string;
    title: string;
    status?: string;
    url?: string;
    source: DataSource;
    contributors: Array<{ accountId?: string; displayName: string; source: DataSource }>;
    linkedPages: Array<{ pageId: string; title: string; url?: string; source: DataSource }>;
  }>;
  devArtifacts: Array<{
    id: string;
    kind: 'pr' | 'deployment' | 'build' | 'commit' | 'branch' | 'design';
    title: string;
    status: string;
    url?: string;
    source: DataSource;
  }>;
  goals: Array<{
    id: string;
    key?: string;
    name: string;
    status: string;
    url?: string;
    source: DataSource;
  }>;
  teams: Array<{
    id: string;
    name: string;
    source: DataSource;
    members: Array<{ accountId?: string; displayName: string }>;
  }>;
  commentCount: number;
  twgTraces: TwgQueryTrace[];
}

export interface BlastRadiusReport {
  issueKey: string;
  issueSummary: string;
  issueStatus: string;
  statusCategory: 'new' | 'indeterminate' | 'done';
  priority: string;
  issueAri: string;
  issueUrl: string;
  projectKey: string;
  cloudId: string;
  confidenceScore: number;
  tier: BlastRadiusTier;
  pillars: PillarScore[];
  checklist: ChecklistItem[];
  reviewers: ReviewerSuggestion[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  twgTraces: TwgQueryTrace[];
  twgNodeCount: number;
  totalConnectedNodes: number;
  updatedAt: string;
}

export interface ProjectRadarIssueRow {
  issueKey: string;
  summary: string;
  status: string;
  statusCategory: 'new' | 'indeterminate' | 'done';
  priority: string;
  assignee: string;
  confidenceScore: number;
  tier: BlastRadiusTier;
  blockerCount: number;
  docCount: number;
  devCount: number;
  goalCount: number;
  connectedCount: number;
  ari: string;
  url: string;
}

export interface ProjectRadarSnapshot {
  timestamp: string;
  confidenceScore: number;
  openBlockers: number;
  totalIssues: number;
  highRiskIssues: number;
}

export interface ProjectRadarReport {
  projectKey: string;
  projectName: string;
  spaceAri: string;
  cloudId: string;
  aggregateConfidence: number;
  tier: BlastRadiusTier;
  totalIssues: number;
  openBlockers: number;
  busFactorAlerts: number;
  teamCount: number;
  docCoveragePct: number;
  goalCoveragePct: number;
  issues: ProjectRadarIssueRow[];
  topReviewers: ReviewerSuggestion[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  twgTraces: TwgQueryTrace[];
  twgNodeCount: number;
  history: ProjectRadarSnapshot[];
  generatedAt: string;
}

export function buildIssueAri(cloudId: string, issueId: string): string {
  return `ari:cloud:jira:${cloudId}:issue/${issueId}`;
}

export function buildJiraProjectAri(cloudId: string, projectId: string): string {
  return `ari:cloud:jira:${cloudId}:project/${projectId}`;
}

export function buildUserAri(accountId: string): string {
  return `ari:cloud:identity::user/${accountId}`;
}

export function buildConfluencePageAri(cloudId: string, pageId: string): string {
  return `ari:cloud:confluence:${cloudId}:page/${pageId}`;
}

export function tierFromScore(score: number): BlastRadiusTier {
  if (score >= 80) return 'LOW';
  if (score >= 60) return 'ELEVATED';
  if (score >= 40) return 'HIGH';
  return 'CRITICAL';
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function addUniqueNode(map: Map<string, GraphNode>, node: GraphNode): void {
  const existing = map.get(node.id);
  if (!existing) {
    map.set(node.id, node);
    return;
  }
  // Prefer Teamwork Graph as authoritative source badge when both REST and TWG see the same entity
  if (existing.source !== 'twg' && node.source === 'twg') {
    map.set(node.id, { ...existing, ...node, source: 'twg' });
  }
}

function addUniqueEdge(set: Map<string, GraphEdge>, edge: GraphEdge): void {
  if (edge.from === edge.to) return;
  const k = `${edge.from}::${edge.relation}::${edge.to}`;
  if (!set.has(k)) {
    set.set(k, edge);
  }
}

export function evaluateBlastRadius(input: BlastRadiusInput): BlastRadiusReport {
  const baseSite = input.siteUrl.replace(/\/+$/, '');
  const issueAri = input.issueId.startsWith('ari:')
    ? input.issueId
    : buildIssueAri(input.cloudId, input.issueId || input.issueKey);
  const issueUrl = baseSite ? `${baseSite}/browse/${input.issueKey}` : '';
  const rootId = `issue:${input.issueKey}`;

  const nodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();

  addUniqueNode(nodeMap, {
    id: rootId,
    ari: issueAri,
    kind: 'issue',
    label: input.issueKey,
    subtitle: input.issueSummary,
    status: input.issueStatus,
    url: issueUrl,
    source: input.twgTraces.some(
      (t) =>
        (t.name === 'BlastRadius_IssueHierarchy' ||
          t.name === 'BlastRadius_IssueComments' ||
          t.name === 'BlastRadius_SpaceWorkItems') &&
        t.status === 'ok'
    )
      ? 'twg'
      : 'jira',
    riskWeight: 0,
  });

  // 1. Related Jira issues (blockers, downstream blocks, parent/child, linked)
  let openBlockedBy = 0;
  let openDownstreamBlocks = 0;
  let openChildren = 0;

  for (const rel of input.relatedIssues) {
    const isDone = rel.statusCategory === 'done';
    const isBlocker = rel.relation === 'BLOCKED_BY' && !isDone;
    if (isBlocker) openBlockedBy += 1;
    if (rel.relation === 'BLOCKS' && !isDone) openDownstreamBlocks += 1;
    if (rel.relation === 'CHILD' && !isDone) openChildren += 1;

    const nodeId = `issue:${rel.key}`;
    const relAri =
      rel.id && rel.id.startsWith('ari:')
        ? rel.id
        : buildIssueAri(input.cloudId, rel.id || rel.key);

    addUniqueNode(nodeMap, {
      id: nodeId,
      ari: relAri,
      kind: isBlocker ? 'blocker' : 'issue',
      label: rel.key,
      subtitle: rel.summary,
      status: rel.status,
      url: rel.url ?? (baseSite ? `${baseSite}/browse/${rel.key}` : undefined),
      source: rel.source,
      riskWeight: isBlocker ? 3 : rel.relation === 'BLOCKS' && !isDone ? 2 : 1,
    });

    if (rel.relation === 'BLOCKED_BY') {
      addUniqueEdge(edgeMap, { from: nodeId, to: rootId, relation: 'BLOCKS' });
    } else if (rel.relation === 'BLOCKS') {
      addUniqueEdge(edgeMap, { from: rootId, to: nodeId, relation: 'BLOCKS' });
    } else if (rel.relation === 'PARENT') {
      addUniqueEdge(edgeMap, { from: nodeId, to: rootId, relation: 'PARENT' });
    } else if (rel.relation === 'CHILD') {
      addUniqueEdge(edgeMap, { from: rootId, to: nodeId, relation: 'CHILD' });
    } else {
      addUniqueEdge(edgeMap, { from: rootId, to: nodeId, relation: 'LINKED' });
    }

    if (rel.assigneeName && rel.assigneeAccountId) {
      const personId = `person:${rel.assigneeAccountId}`;
      addUniqueNode(nodeMap, {
        id: personId,
        ari: buildUserAri(rel.assigneeAccountId),
        kind: 'person',
        label: rel.assigneeName,
        subtitle: `Owner of ${rel.key}`,
        status: isBlocker ? 'Blocker Owner' : 'Related Owner',
        source: rel.source,
        riskWeight: 0,
        accountId: rel.assigneeAccountId,
      });
      addUniqueEdge(edgeMap, { from: nodeId, to: personId, relation: 'OWNED_BY' });
    }
  }

  // 2. Confluence ADRs / Runbooks & Contributors
  const uniquePeople = new Set<string>();
  const nonAssigneeContributors = new Map<string, ReviewerSuggestion>();

  const assigneeKey = input.assignee?.accountId || input.assignee?.displayName || '';
  if (input.assignee) {
    uniquePeople.add(assigneeKey);
    const pId = `person:${assigneeKey}`;
    addUniqueNode(nodeMap, {
      id: pId,
      ari: input.assignee.accountId ? buildUserAri(input.assignee.accountId) : pId,
      kind: 'person',
      label: input.assignee.displayName,
      subtitle: 'Primary Issue Assignee',
      status: 'Assignee',
      source: input.assignee.source,
      riskWeight: 0,
      accountId: input.assignee.accountId,
    });
    addUniqueEdge(edgeMap, { from: rootId, to: pId, relation: 'OWNED_BY' });
  }

  if (input.reporter) {
    const repKey = input.reporter.accountId || input.reporter.displayName;
    uniquePeople.add(repKey);
    if (repKey !== assigneeKey) {
      const pId = `person:${repKey}`;
      addUniqueNode(nodeMap, {
        id: pId,
        ari: input.reporter.accountId ? buildUserAri(input.reporter.accountId) : pId,
        kind: 'person',
        label: input.reporter.displayName,
        subtitle: 'Issue Reporter',
        status: 'Reporter',
        source: input.reporter.source,
        riskWeight: 0,
        accountId: input.reporter.accountId,
      });
      addUniqueEdge(edgeMap, { from: rootId, to: pId, relation: 'CONTRIBUTOR' });
      nonAssigneeContributors.set(repKey, {
        id: repKey,
        displayName: input.reporter.displayName,
        role: 'Issue Reporter',
        rationale: `Reported ${input.issueKey} and understands acceptance intent`,
        source: input.reporter.source,
        ari: input.reporter.accountId ? buildUserAri(input.reporter.accountId) : pId,
        priority: 3,
      });
    }
  }

  for (const page of input.confluencePages) {
    const pageNodeId = `page:${page.pageId}`;
    const pageAri = page.pageId.startsWith('ari:')
      ? page.pageId
      : buildConfluencePageAri(input.cloudId, page.pageId);

    addUniqueNode(nodeMap, {
      id: pageNodeId,
      ari: pageAri,
      kind: 'confluence',
      label: page.title.length > 34 ? `${page.title.slice(0, 32)}…` : page.title,
      subtitle: page.title,
      status: page.status || 'Confluence Doc',
      url: page.url,
      source: page.source,
      riskWeight: 0,
    });
    addUniqueEdge(edgeMap, { from: rootId, to: pageNodeId, relation: 'DOCUMENTS' });

    for (const contrib of page.contributors) {
      const cKey = contrib.accountId || contrib.displayName;
      uniquePeople.add(cKey);
      const pId = `person:${cKey}`;
      addUniqueNode(nodeMap, {
        id: pId,
        ari: contrib.accountId ? buildUserAri(contrib.accountId) : pId,
        kind: 'person',
        label: contrib.displayName,
        subtitle: `Contributor to ${page.title}`,
        status: 'Doc Author',
        source: contrib.source,
        riskWeight: 0,
        accountId: contrib.accountId,
      });
      addUniqueEdge(edgeMap, { from: pageNodeId, to: pId, relation: 'CONTRIBUTOR' });

      if (cKey !== assigneeKey && !nonAssigneeContributors.has(cKey)) {
        nonAssigneeContributors.set(cKey, {
          id: cKey,
          displayName: contrib.displayName,
          role: 'ADR / Runbook Author',
          rationale: `Authored or edited linked Confluence doc "${page.title}"`,
          source: contrib.source,
          ari: contrib.accountId ? buildUserAri(contrib.accountId) : pId,
          priority: 1,
        });
      }
    }

    for (const linked of page.linkedPages) {
      const hopId = `page:${linked.pageId}`;
      addUniqueNode(nodeMap, {
        id: hopId,
        ari: buildConfluencePageAri(input.cloudId, linked.pageId),
        kind: 'confluence',
        label: linked.title.length > 34 ? `${linked.title.slice(0, 32)}…` : linked.title,
        subtitle: `2-hop linked spec: ${linked.title}`,
        status: '2-Hop Spec',
        url: linked.url,
        source: linked.source,
        riskWeight: 0,
      });
      addUniqueEdge(edgeMap, { from: pageNodeId, to: hopId, relation: 'LINKED' });
    }
  }

  // Add blocker owners as high-priority reviewers
  for (const rel of input.relatedIssues) {
    if (rel.assigneeName && rel.assigneeAccountId && rel.assigneeAccountId !== assigneeKey) {
      if (!nonAssigneeContributors.has(rel.assigneeAccountId) || rel.relation === 'BLOCKED_BY') {
        nonAssigneeContributors.set(rel.assigneeAccountId, {
          id: rel.assigneeAccountId,
          displayName: rel.assigneeName,
          role: rel.relation === 'BLOCKED_BY' ? 'Blocker Owner' : 'Coupled Issue Owner',
          rationale:
            rel.relation === 'BLOCKED_BY'
              ? `Owns open blocker ${rel.key} (${rel.status})`
              : `Owns coupled issue ${rel.key} (${rel.relation})`,
          source: rel.source,
          ari: buildUserAri(rel.assigneeAccountId),
          priority: rel.relation === 'BLOCKED_BY' ? 0 : 2,
        });
      }
    }
  }

  // 3. Dev Artifacts (PRs, builds, deployments)
  for (const dev of input.devArtifacts) {
    const devId = `dev:${dev.id}`;
    addUniqueNode(nodeMap, {
      id: devId,
      ari: dev.id.startsWith('ari:') ? dev.id : `ari:cloud:external::${dev.kind}/${dev.id}`,
      kind: 'dev_artifact',
      label: dev.title.length > 30 ? `${dev.title.slice(0, 28)}…` : dev.title,
      subtitle: `${dev.kind.toUpperCase()} · ${dev.title}`,
      status: dev.status,
      url: dev.url,
      source: dev.source,
      riskWeight: dev.status.toLowerCase().includes('fail') ? 2 : 0,
    });
    addUniqueEdge(edgeMap, { from: rootId, to: devId, relation: 'DEPLOYS' });
  }

  // 4. Goals & Teams
  for (const goal of input.goals) {
    const gId = `goal:${goal.id}`;
    addUniqueNode(nodeMap, {
      id: gId,
      ari: goal.id.startsWith('ari:') ? goal.id : `ari:cloud:townsquare:${input.cloudId}:goal/${goal.id}`,
      kind: 'goal',
      label: goal.key ? `${goal.key}: ${goal.name}` : goal.name,
      subtitle: goal.name,
      status: goal.status || 'Active Goal',
      url: goal.url,
      source: goal.source,
      riskWeight: 0,
    });
    addUniqueEdge(edgeMap, { from: rootId, to: gId, relation: 'ALIGNS_GOAL' });
  }

  for (const team of input.teams) {
    const tId = `team:${team.id}`;
    addUniqueNode(nodeMap, {
      id: tId,
      ari: team.id.startsWith('ari:') ? team.id : `ari:cloud:identity::team/${team.id}`,
      kind: 'team',
      label: team.name,
      subtitle: `${team.members.length || 1} connected engineers`,
      status: 'Atlassian Team',
      source: team.source,
      riskWeight: 0,
    });
    addUniqueEdge(edgeMap, { from: rootId, to: tId, relation: 'TEAM' });

    for (const member of team.members.slice(0, 3)) {
      const mKey = member.accountId || member.displayName;
      if (mKey !== assigneeKey && !nonAssigneeContributors.has(mKey)) {
        nonAssigneeContributors.set(mKey, {
          id: mKey,
          displayName: member.displayName,
          role: `${team.name} Peer`,
          rationale: `Active member of owning team "${team.name}"`,
          source: team.source,
          ari: member.accountId ? buildUserAri(member.accountId) : `person:${mKey}`,
          priority: 4,
        });
      }
    }
  }

  // Score calculation across 5 deterministic pillars (100 points total)
  const blockerPenalty = openBlockedBy * 14 + openDownstreamBlocks * 6 + openChildren * 4;
  const depScore = clamp(30 - blockerPenalty, 2, 30);
  const depSummary =
    openBlockedBy > 0
      ? `${openBlockedBy} open blocker(s), ${openDownstreamBlocks} downstream dependent(s)`
      : openDownstreamBlocks > 0
      ? `No open blockers; ${openDownstreamBlocks} downstream item(s) depend on this`
      : 'No open blocking chains detected';

  const docCount = input.confluencePages.length;
  const hasConfluenceContributors = input.confluencePages.some((p) => p.contributors.length > 0);
  const knowledgeScore =
    docCount >= 2 ? 20 : docCount === 1 ? (hasConfluenceContributors ? 16 : 13) : 4;
  const knowledgeSummary =
    docCount >= 2
      ? `${docCount} linked Confluence ADRs/runbooks verified`
      : docCount === 1
      ? `1 linked Confluence document (${input.confluencePages[0].title})`
      : 'Missing linked Confluence ADR or rollback runbook';

  const contributorCount = uniquePeople.size;
  const busFactorSingle = contributorCount <= 1;
  const ownershipScore =
    contributorCount >= 3 ? 20 : contributorCount === 2 ? 15 : input.assignee ? 7 : 4;
  const ownershipSummary =
    contributorCount >= 3
      ? `Distributed ownership across ${contributorCount} contributors`
      : contributorCount === 2
      ? '2 contributors across issue & specs (add peer reviewer recommended)'
      : 'Bus-factor risk: concentrated on a single contributor';

  const failedDev = input.devArtifacts.some((d) => d.status.toLowerCase().includes('fail'));
  const devSignal = input.devArtifacts.length;
  let deliveryScore = 6;
  if (devSignal > 0 && !failedDev) deliveryScore += 6;
  else if (devSignal > 0 && failedDev) deliveryScore += 2;
  if (input.commentCount >= 2) deliveryScore += 3;
  else if (input.commentCount === 1) deliveryScore += 2;
  if (input.statusCategory === 'done') deliveryScore = 15;
  deliveryScore = clamp(deliveryScore, 0, 15);
  const deliverySummary =
    devSignal > 0
      ? `${devSignal} dev artifact(s), ${input.commentCount} recent discussion comment(s)`
      : `${input.commentCount} discussion comment(s); no external PR/build events ingested`;

  const hasEpic = input.relatedIssues.some((r) => r.relation === 'PARENT');
  const goalCount = input.goals.length;
  const alignmentScore = goalCount > 0 ? 15 : hasEpic ? 12 : input.teams.length > 0 ? 9 : 4;
  const alignmentSummary =
    goalCount > 0
      ? `Aligned to ${goalCount} Atlassian Goal(s)`
      : hasEpic
      ? 'Anchored to parent Epic / delivery stream'
      : 'No parent Epic or Goal linkage attached';

  const pillars: PillarScore[] = [
    { key: 'dependencies', label: 'Dependency Containment', score: depScore, maxScore: 30, summary: depSummary },
    { key: 'knowledge', label: 'ADR & Runbook Coverage', score: knowledgeScore, maxScore: 20, summary: knowledgeSummary },
    { key: 'ownership', label: 'Bus-Factor Resilience', score: ownershipScore, maxScore: 20, summary: ownershipSummary },
    { key: 'delivery', label: 'Delivery & Review Signal', score: deliveryScore, maxScore: 15, summary: deliverySummary },
    { key: 'alignment', label: 'Goal & Epic Alignment', score: alignmentScore, maxScore: 15, summary: alignmentSummary },
  ];

  const confidenceScore = clamp(
    pillars.reduce((acc, p) => acc + p.score, 0),
    0,
    100
  );
  const tier = tierFromScore(confidenceScore);

  const checklist: ChecklistItem[] = [
    {
      id: 'blockers',
      status: openBlockedBy > 0 ? 'fail' : openDownstreamBlocks > 0 ? 'warn' : 'pass',
      label: openBlockedBy > 0 ? `Resolve ${openBlockedBy} upstream blocker(s)` : 'Upstream blockers clear',
      detail: depSummary,
    },
    {
      id: 'runbook',
      status: docCount > 0 ? 'pass' : 'fail',
      label: docCount > 0 ? 'Architecture & Runbook linked' : 'Link an ADR or Rollback Runbook',
      detail: knowledgeSummary,
    },
    {
      id: 'bus-factor',
      status: busFactorSingle ? 'warn' : 'pass',
      label: busFactorSingle ? 'Assign a second pair of eyes' : 'Multi-engineer knowledge coverage',
      detail: ownershipSummary,
    },
    {
      id: 'alignment',
      status: goalCount > 0 || hasEpic ? 'pass' : 'warn',
      label: goalCount > 0 || hasEpic ? 'Strategic context connected' : 'Attach Epic or Atlassian Goal',
      detail: alignmentSummary,
    },
  ];

  const reviewers = Array.from(nonAssigneeContributors.values()).sort((a, b) => a.priority - b.priority);
  const nodes = Array.from(nodeMap.values());
  const edges = Array.from(edgeMap.values());
  const twgNodeCount = nodes.filter((n) => n.source === 'twg').length;

  return {
    issueKey: input.issueKey,
    issueSummary: input.issueSummary,
    issueStatus: input.issueStatus,
    statusCategory: input.statusCategory,
    priority: input.priority,
    issueAri,
    issueUrl,
    projectKey: input.projectKey,
    cloudId: input.cloudId,
    confidenceScore,
    tier,
    pillars,
    checklist,
    reviewers,
    nodes,
    edges,
    twgTraces: input.twgTraces,
    twgNodeCount,
    totalConnectedNodes: Math.max(0, nodes.length - 1),
    updatedAt: new Date().toISOString(),
  };
}

export function buildProjectRadar(params: {
  projectKey: string;
  projectName: string;
  spaceAri: string;
  cloudId: string;
  issueReports: BlastRadiusReport[];
  projectTwgTraces: TwgQueryTrace[];
  history: ProjectRadarSnapshot[];
}): ProjectRadarReport {
  const { projectKey, projectName, spaceAri, cloudId, issueReports, projectTwgTraces, history } = params;

  const nodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();

  const hubId = `project:${projectKey}`;
  addUniqueNode(nodeMap, {
    id: hubId,
    ari: spaceAri,
    kind: 'issue',
    label: projectKey,
    subtitle: `${projectName} Release Radar`,
    status: `${issueReports.length} tracked items`,
    source: projectTwgTraces.some((t) => t.name === 'BlastRadius_SpaceWorkItems' && t.status === 'ok')
      ? 'twg'
      : 'jira',
    riskWeight: 0,
  });

  const reviewerAgg = new Map<string, ReviewerSuggestion>();
  let openBlockers = 0;
  let busFactorAlerts = 0;
  let issuesWithDocs = 0;
  let issuesWithGoalsOrParent = 0;

  const rows: ProjectRadarIssueRow[] = issueReports.map((rep) => {
    const blockerNodes = rep.nodes.filter((n) => n.kind === 'blocker');
    const docNodes = rep.nodes.filter((n) => n.kind === 'confluence');
    const devNodes = rep.nodes.filter((n) => n.kind === 'dev_artifact');
    const goalNodes = rep.nodes.filter((n) => n.kind === 'goal');
    const peopleNodes = rep.nodes.filter((n) => n.kind === 'person');

    openBlockers += blockerNodes.length;
    if (peopleNodes.length <= 1) busFactorAlerts += 1;
    if (docNodes.length > 0) issuesWithDocs += 1;
    if (goalNodes.length > 0 || rep.edges.some((e) => e.relation === 'PARENT')) {
      issuesWithGoalsOrParent += 1;
    }

    for (const node of rep.nodes) {
      addUniqueNode(nodeMap, node);
    }
    for (const edge of rep.edges) {
      addUniqueEdge(edgeMap, edge);
    }
    addUniqueEdge(edgeMap, {
      from: hubId,
      to: `issue:${rep.issueKey}`,
      relation: 'LINKED',
    });

    for (const rev of rep.reviewers) {
      if (!reviewerAgg.has(rev.id) || rev.priority < reviewerAgg.get(rev.id)!.priority) {
        reviewerAgg.set(rev.id, rev);
      }
    }

    const assigneeNode = rep.nodes.find((n) => n.kind === 'person' && n.status === 'Assignee');
    return {
      issueKey: rep.issueKey,
      summary: rep.issueSummary,
      status: rep.issueStatus,
      statusCategory: rep.statusCategory,
      priority: rep.priority,
      assignee: assigneeNode?.label ?? 'Unassigned',
      confidenceScore: rep.confidenceScore,
      tier: rep.tier,
      blockerCount: blockerNodes.length,
      docCount: docNodes.length,
      devCount: devNodes.length,
      goalCount: goalNodes.length,
      connectedCount: rep.totalConnectedNodes,
      ari: rep.issueAri,
      url: rep.issueUrl,
    };
  });

  rows.sort((a, b) => a.confidenceScore - b.confidenceScore);

  const totalIssues = rows.length;
  const aggregateConfidence =
    totalIssues > 0
      ? clamp(rows.reduce((sum, r) => sum + r.confidenceScore, 0) / totalIssues, 0, 100)
      : 100;

  const nodes = Array.from(nodeMap.values());
  const edges = Array.from(edgeMap.values());
  const allTraces = [...projectTwgTraces];
  for (const r of issueReports.slice(0, 3)) {
    for (const t of r.twgTraces) {
      if (!allTraces.some((existing) => existing.name === t.name && existing.detail === t.detail)) {
        allTraces.push(t);
      }
    }
  }

  return {
    projectKey,
    projectName,
    spaceAri,
    cloudId,
    aggregateConfidence,
    tier: tierFromScore(aggregateConfidence),
    totalIssues,
    openBlockers,
    busFactorAlerts,
    teamCount: nodes.filter((n) => n.kind === 'team').length,
    docCoveragePct: totalIssues > 0 ? clamp((issuesWithDocs / totalIssues) * 100, 0, 100) : 0,
    goalCoveragePct: totalIssues > 0 ? clamp((issuesWithGoalsOrParent / totalIssues) * 100, 0, 100) : 0,
    issues: rows,
    topReviewers: Array.from(reviewerAgg.values()).sort((a, b) => a.priority - b.priority).slice(0, 6),
    nodes,
    edges,
    twgTraces: allTraces,
    twgNodeCount: nodes.filter((n) => n.source === 'twg').length,
    history,
    generatedAt: new Date().toISOString(),
  };
}

export function buildJiraRiskCommentAdf(report: BlastRadiusReport) {
  const checklistLines = report.checklist.map((c) => {
    const tag = c.status === 'pass' ? '[PASS]' : c.status === 'warn' ? '[WARN]' : '[BLOCKER]';
    return `${tag} ${c.label} — ${c.detail}`;
  });
  const reviewerSummary =
    report.reviewers.length > 0
      ? report.reviewers
          .slice(0, 3)
          .map((r) => `${r.displayName} (${r.role}: ${r.rationale})`)
          .join(' | ')
      : 'No external cross-team reviewer mapped yet.';

  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'heading',
        attrs: { level: 3 },
        content: [
          {
            type: 'text',
            text: `BlastRadius Readiness Brief · ${report.issueKey} (${report.confidenceScore}/100 · ${report.tier})`,
          },
        ],
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: `ARI: ${report.issueAri} | Connected Graph Nodes: ${report.totalConnectedNodes} (${report.twgNodeCount} via Teamwork Graph)`,
          },
        ],
      },
      {
        type: 'bulletList',
        content: checklistLines.map((line) => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: line }] }],
        })),
      },
      {
        type: 'paragraph',
        content: [{ type: 'text', text: `Recommended Reviewers: ${reviewerSummary}` }],
      },
    ],
  };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildConfluenceReleaseBriefHtml(radar: ProjectRadarReport): string {
  const issueRows = radar.issues
    .map(
      (i) =>
        `<tr><td><strong>${escapeXml(i.issueKey)}</strong></td><td>${escapeXml(i.summary)}</td><td>${escapeXml(i.status)}</td><td><strong>${i.confidenceScore}/100 (${escapeXml(i.tier)})</strong></td><td>${i.blockerCount}</td><td>${i.docCount}</td><td>${escapeXml(i.assignee)}</td></tr>`
    )
    .join('');

  const reviewerRows = radar.topReviewers
    .map(
      (r) =>
        `<li><strong>${escapeXml(r.displayName)}</strong> — ${escapeXml(r.role)} (${escapeXml(r.rationale)})</li>`
    )
    .join('');

  return [
    `<p><strong>Project:</strong> ${escapeXml(radar.projectKey)} (${escapeXml(radar.projectName)}) &nbsp;|&nbsp; <strong>Space ARI:</strong> <code>${escapeXml(radar.spaceAri)}</code></p>`,
    `<p><strong>Aggregate Release Confidence:</strong> ${radar.aggregateConfidence}/100 (${escapeXml(radar.tier)}) &nbsp;|&nbsp; <strong>Open Blockers:</strong> ${radar.openBlockers} &nbsp;|&nbsp; <strong>Bus-Factor Alerts:</strong> ${radar.busFactorAlerts} &nbsp;|&nbsp; <strong>Doc Coverage:</strong> ${radar.docCoveragePct}%</p>`,
    `<h2>Issue Blast Radius Leaderboard</h2>`,
    `<table><thead><tr><th>Key</th><th>Summary</th><th>Status</th><th>Confidence</th><th>Blockers</th><th>Docs</th><th>Assignee</th></tr></thead><tbody>${issueRows}</tbody></table>`,
    `<h2>Recommended Cross-Team Reviewers (Teamwork Graph)</h2>`,
    reviewerRows ? `<ul>${reviewerRows}</ul>` : `<p>All tracked issues have distributed contributor coverage.</p>`,
    `<p><em>Generated by BlastRadius via Atlassian Teamwork Graph (/graphql/twg) at ${escapeXml(radar.generatedAt)}.</em></p>`,
  ].join('\n');
}
