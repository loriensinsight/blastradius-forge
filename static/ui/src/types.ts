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
