import Resolver from '@forge/resolver';
import {
  analyzeIssueFull,
  extractCloudId,
  getProjectHistory,
  postRiskCommentToJira,
  publishReleaseBriefToConfluence,
  resolveSiteUrl,
  scanProjectRadarFull,
} from './services/atlassian';

const resolver = new Resolver();

function readIssueKey(payload: unknown, context: Record<string, unknown>): string {
  const p = (payload ?? {}) as Record<string, unknown>;
  if (typeof p.issueKey === 'string' && p.issueKey.trim()) {
    return p.issueKey.trim().toUpperCase();
  }
  const ext = (context.extension ?? {}) as Record<string, unknown>;
  const issue = (ext.issue ?? {}) as Record<string, unknown>;
  if (typeof issue.key === 'string' && issue.key.trim()) {
    return issue.key.trim().toUpperCase();
  }
  throw new Error('Missing issueKey in request or Jira issue context');
}

function readProjectKey(payload: unknown, context: Record<string, unknown>): string {
  const p = (payload ?? {}) as Record<string, unknown>;
  if (typeof p.projectKey === 'string' && p.projectKey.trim()) {
    return p.projectKey.trim().toUpperCase();
  }
  const ext = (context.extension ?? {}) as Record<string, unknown>;
  const project = (ext.project ?? {}) as Record<string, unknown>;
  if (typeof project.key === 'string' && project.key.trim()) {
    return project.key.trim().toUpperCase();
  }
  const issue = (ext.issue ?? {}) as Record<string, unknown>;
  if (typeof issue.key === 'string' && issue.key.includes('-')) {
    return issue.key.split('-')[0]!.toUpperCase();
  }
  throw new Error('Missing projectKey in request or Jira project context');
}

resolver.define('getContext', async ({ context }) => {
  const ext = (context.extension ?? {}) as Record<string, unknown>;
  const issue = (ext.issue ?? {}) as Record<string, unknown>;
  const project = (ext.project ?? {}) as Record<string, unknown>;
  const siteUrl = await resolveSiteUrl(typeof context.siteUrl === 'string' ? context.siteUrl : undefined);
  return {
    moduleType: typeof ext.type === 'string' ? ext.type : issue.key ? 'jira:issuePanel' : 'jira:projectPage',
    issueKey: typeof issue.key === 'string' ? issue.key : null,
    projectKey: typeof project.key === 'string' ? project.key : null,
    cloudId: extractCloudId(context),
    siteUrl,
  };
});

resolver.define('analyzeIssue', async ({ payload, context }) => {
  const issueKey = readIssueKey(payload, context);
  const cloudId = extractCloudId(context);
  const siteUrl = typeof context.siteUrl === 'string' ? context.siteUrl : undefined;
  const report = await analyzeIssueFull({ issueKey, cloudId, siteUrl });
  console.log('[BR_ISSUE_REPORT]', JSON.stringify(report));
  return report;
});

resolver.define('scanProjectRadar', async ({ payload, context }) => {
  const projectKey = readProjectKey(payload, context);
  const p = (payload ?? {}) as { persistSnapshot?: boolean };
  const cloudId = extractCloudId(context);
  const siteUrl = typeof context.siteUrl === 'string' ? context.siteUrl : undefined;
  const radar = await scanProjectRadarFull({
    projectKey,
    cloudId,
    siteUrl,
    persistSnapshot: Boolean(p.persistSnapshot),
  });
  console.log('[BR_RADAR_REPORT]', JSON.stringify(radar));
  return radar;
});

resolver.define('postRiskComment', async ({ payload, context }) => {
  const issueKey = readIssueKey(payload, context);
  const cloudId = extractCloudId(context);
  const siteUrl = typeof context.siteUrl === 'string' ? context.siteUrl : undefined;
  return postRiskCommentToJira({ issueKey, cloudId, siteUrl });
});

resolver.define('publishReleaseBrief', async ({ payload, context }) => {
  const projectKey = readProjectKey(payload, context);
  const p = (payload ?? {}) as { spaceKey?: string };
  const cloudId = extractCloudId(context);
  const siteUrl = typeof context.siteUrl === 'string' ? context.siteUrl : undefined;
  return publishReleaseBriefToConfluence({
    projectKey,
    cloudId,
    siteUrl,
    spaceKey: p.spaceKey,
  });
});

resolver.define('getHistory', async ({ payload, context }) => {
  const projectKey = readProjectKey(payload, context);
  return getProjectHistory(projectKey);
});

export const handler = resolver.getDefinitions();

interface ActionPayload {
  [key: string]: unknown;
}

export async function analyzeIssueBlastRadius(
  payload: ActionPayload,
  context?: Record<string, unknown>
) {
  const issueKey = String(payload?.issueKey ?? '').trim().toUpperCase();
  if (!issueKey) {
    return { ok: false, error: 'issueKey is required (for example "ENG-2").' };
  }
  const cloudId = extractCloudId(context, payload);
  const report = await analyzeIssueFull({ issueKey, cloudId });
  return {
    ok: true,
    issueKey: report.issueKey,
    issueAri: report.issueAri,
    confidenceScore: report.confidenceScore,
    tier: report.tier,
    twgNodeCount: report.twgNodeCount,
    totalConnectedNodes: report.totalConnectedNodes,
    pillars: report.pillars,
    checklist: report.checklist,
    reviewers: report.reviewers,
    twgTraces: report.twgTraces,
  };
}

export async function scanReleaseRadar(
  payload: ActionPayload,
  context?: Record<string, unknown>
) {
  const projectKey = String(payload?.projectKey ?? '').trim().toUpperCase();
  if (!projectKey) {
    return { ok: false, error: 'projectKey is required (for example "ENG").' };
  }
  const cloudId = extractCloudId(context, payload);
  const radar = await scanProjectRadarFull({ projectKey, cloudId });
  return {
    ok: true,
    projectKey: radar.projectKey,
    spaceAri: radar.spaceAri,
    aggregateConfidence: radar.aggregateConfidence,
    tier: radar.tier,
    totalIssues: radar.totalIssues,
    openBlockers: radar.openBlockers,
    busFactorAlerts: radar.busFactorAlerts,
    docCoveragePct: radar.docCoveragePct,
    issues: radar.issues.slice(0, 10),
    topReviewers: radar.topReviewers,
    twgTraces: radar.twgTraces,
  };
}

export async function recommendReviewers(
  payload: ActionPayload,
  context?: Record<string, unknown>
) {
  const issueKey = String(payload?.issueKey ?? '').trim().toUpperCase();
  if (!issueKey) {
    return { ok: false, error: 'issueKey is required (for example "ENG-2").' };
  }
  const cloudId = extractCloudId(context, payload);
  const report = await analyzeIssueFull({ issueKey, cloudId });
  return {
    ok: true,
    issueKey: report.issueKey,
    confidenceScore: report.confidenceScore,
    tier: report.tier,
    reviewers: report.reviewers,
  };
}

export async function publishReleaseBrief(
  payload: ActionPayload,
  context?: Record<string, unknown>
) {
  const projectKey = String(payload?.projectKey ?? '').trim().toUpperCase();
  const spaceKey = payload?.spaceKey ? String(payload.spaceKey).trim() : undefined;
  if (!projectKey) {
    return { ok: false, error: 'projectKey is required (for example "ENG").' };
  }
  const cloudId = extractCloudId(context, payload);
  const published = await publishReleaseBriefToConfluence({
    projectKey,
    cloudId,
    spaceKey,
  });
  return {
    ok: true,
    projectKey,
    pageId: published.pageId,
    title: published.title,
    webUrl: published.webUrl,
    aggregateConfidence: published.radar.aggregateConfidence,
  };
}
