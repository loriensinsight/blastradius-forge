import api, { route, type RequestInit as ForgeRequestInit } from '@forge/api';
import { kvs } from '@forge/kvs';
import {
  buildConfluenceReleaseBriefHtml,
  buildJiraProjectAri,
  buildJiraRiskCommentAdf,
  buildProjectRadar,
  evaluateBlastRadius,
  type BlastRadiusInput,
  type BlastRadiusReport,
  type ProjectRadarReport,
  type ProjectRadarSnapshot,
  type TwgQueryTrace,
} from '../core/blastRadius';
import {
  fetchConfluencePageGraphTwg,
  fetchIssueCommentsCountTwg,
  fetchIssueDevArtifactsTwg,
  fetchIssueGoalsTwg,
  fetchIssueHierarchyTwg,
  fetchSpaceTeamsTwg,
  fetchSpaceWorkItemsTwg,
  fetchUserContentTwg,
  introspectTwgQueryFields,
  pingTeamworkGraph,
} from './twg';

interface JiraIssueRaw {
  id: string;
  key: string;
  fields: {
    summary?: string;
    status?: {
      name?: string;
      statusCategory?: { key?: string };
    };
    issuetype?: { name?: string };
    priority?: { name?: string };
    project?: { id?: string; key?: string; name?: string };
    assignee?: { accountId?: string; displayName?: string } | null;
    reporter?: { accountId?: string; displayName?: string } | null;
    parent?: {
      id?: string;
      key?: string;
      fields?: {
        summary?: string;
        status?: { name?: string; statusCategory?: { key?: string } };
      };
    };
    subtasks?: Array<{
      id?: string;
      key?: string;
      fields?: {
        summary?: string;
        status?: { name?: string; statusCategory?: { key?: string } };
      };
    }>;
    issuelinks?: Array<{
      id?: string;
      type?: { name?: string; inward?: string; outward?: string };
      inwardIssue?: {
        id?: string;
        key?: string;
        fields?: {
          summary?: string;
          status?: { name?: string; statusCategory?: { key?: string } };
          assignee?: { accountId?: string; displayName?: string } | null;
        };
      };
      outwardIssue?: {
        id?: string;
        key?: string;
        fields?: {
          summary?: string;
          status?: { name?: string; statusCategory?: { key?: string } };
          assignee?: { accountId?: string; displayName?: string } | null;
        };
      };
    }>;
    comment?: { total?: number; comments?: unknown[] };
  };
}

let cachedSiteUrl: string | null = null;

async function safeRequestJira(pathRoute: ReturnType<typeof route>, init?: ForgeRequestInit) {
  try {
    const res = await api.asUser().requestJira(pathRoute, init);
    if (res.status === 401 || res.status === 403) {
      return await api.asApp().requestJira(pathRoute, init);
    }
    return res;
  } catch {
    return await api.asApp().requestJira(pathRoute, init);
  }
}

async function safeRequestConfluence(pathRoute: ReturnType<typeof route>, init?: ForgeRequestInit) {
  try {
    const res = await api.asUser().requestConfluence(pathRoute, init);
    if (res.status === 401 || res.status === 403) {
      return await api.asApp().requestConfluence(pathRoute, init);
    }
    return res;
  } catch {
    return await api.asApp().requestConfluence(pathRoute, init);
  }
}

export function extractCloudId(context?: Record<string, unknown>, payload?: Record<string, unknown>): string {
  const candidates = [
    context?.cloudId,
    payload?.cloudId,
    (payload?.context as Record<string, unknown> | undefined)?.cloudId,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  const installCtx = typeof context?.installContext === 'string' ? context.installContext : '';
  if (installCtx.includes('/')) {
    const id = installCtx.split('/').pop();
    if (id) return id;
  }
  return 'atlassian-cloud';
}

export async function resolveSiteUrl(fallbackSiteUrl?: string): Promise<string> {
  if (fallbackSiteUrl && fallbackSiteUrl.startsWith('http')) {
    cachedSiteUrl = fallbackSiteUrl.replace(/\/+$/, '');
    return cachedSiteUrl;
  }
  if (cachedSiteUrl) return cachedSiteUrl;
  try {
    const res = await safeRequestJira(route`/rest/api/3/serverInfo`);
    if (res.ok) {
      const info = (await res.json()) as { baseUrl?: string };
      if (info.baseUrl) {
        cachedSiteUrl = info.baseUrl.replace(/\/+$/, '');
        return cachedSiteUrl;
      }
    }
  } catch {
    // Ignore and return empty string
  }
  return '';
}

function mapStatusCategory(key?: string): 'new' | 'indeterminate' | 'done' {
  if (key === 'done') return 'done';
  if (key === 'indeterminate') return 'indeterminate';
  return 'new';
}

function parseConfluencePageIdFromRemoteLink(url: string, globalId?: string): string | null {
  const pageMatch = url.match(/\/pages\/(\d+)/);
  if (pageMatch?.[1]) return pageMatch[1];
  const gidMatch = globalId?.match(/pageId=(\d+)/);
  if (gidMatch?.[1]) return gidMatch[1];
  return null;
}

function extractAriTail(ariOrId: string): string {
  const idx = ariOrId.lastIndexOf('/');
  return idx !== -1 ? ariOrId.slice(idx + 1) : ariOrId;
}

async function fetchRemoteConfluencePages(issueKey: string, siteUrl: string) {
  try {
    const res = await safeRequestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
    if (!res.ok) return [];
    const links = (await res.json()) as Array<{
      id?: number;
      globalId?: string;
      application?: { name?: string; type?: string };
      object?: { url?: string; title?: string };
    }>;

    const pages: Array<{ pageId: string; title: string; url: string }> = [];
    const seen = new Set<string>();

    for (const l of links) {
      const url = l.object?.url ?? '';
      const appName = (l.application?.name ?? '').toLowerCase();
      if (!url.includes('/wiki/') && !appName.includes('confluence')) continue;
      const pageId = parseConfluencePageIdFromRemoteLink(url, l.globalId) ?? `remote-${l.id ?? pages.length + 1}`;
      if (seen.has(pageId)) continue;
      seen.add(pageId);
      const fullUrl = url.startsWith('http') ? url : siteUrl ? `${siteUrl}${url}` : url;
      pages.push({
        pageId,
        title: l.object?.title ?? `Confluence Page ${pageId}`,
        url: fullUrl,
      });
    }
    return pages;
  } catch {
    return [];
  }
}

async function fetchConfluencePageRestContributors(pageId: string): Promise<{
  title?: string;
  url?: string;
  contributors: Array<{ accountId?: string; displayName: string }>;
}> {
  if (!/^\d+$/.test(pageId)) {
    return { contributors: [] };
  }
  try {
    const res = await safeRequestConfluence(route`/wiki/api/v2/pages/${pageId}?include-labels=true`);
    if (!res.ok) return { contributors: [] };
    const page = (await res.json()) as {
      title?: string;
      authorId?: string;
      ownerId?: string;
      lastOwnerId?: string;
      version?: { authorId?: string };
      _links?: { base?: string; webui?: string };
    };
    const accountIds = Array.from(
      new Set([page.authorId, page.ownerId, page.version?.authorId].filter((x): x is string => Boolean(x)))
    );
    const contributors = await Promise.all(
      accountIds.slice(0, 4).map(async (accountId) => {
        try {
          const uRes = await safeRequestJira(route`/rest/api/3/user?accountId=${accountId}`);
          if (uRes.ok) {
            const u = (await uRes.json()) as { displayName?: string };
            if (u.displayName) return { accountId, displayName: u.displayName };
          }
        } catch {
          // Ignore lookup failure
        }
        return { accountId, displayName: `User ${accountId.slice(-6)}` };
      })
    );
    const webUrl = page._links?.webui ? `${page._links.base ?? ''}${page._links.webui}` : undefined;
    return {
      title: page.title,
      url: webUrl,
      contributors,
    };
  } catch {
    return { contributors: [] };
  }
}

function mapJiraLinks(raw: JiraIssueRaw, siteUrl: string): BlastRadiusInput['relatedIssues'] {
  const result: BlastRadiusInput['relatedIssues'] = [];
  const seen = new Set<string>();

  if (raw.fields.parent?.key && !seen.has(raw.fields.parent.key)) {
    seen.add(raw.fields.parent.key);
    result.push({
      id: raw.fields.parent.id,
      key: raw.fields.parent.key,
      summary: raw.fields.parent.fields?.summary ?? raw.fields.parent.key,
      status: raw.fields.parent.fields?.status?.name ?? 'Open',
      statusCategory: mapStatusCategory(raw.fields.parent.fields?.status?.statusCategory?.key),
      relation: 'PARENT',
      url: siteUrl ? `${siteUrl}/browse/${raw.fields.parent.key}` : undefined,
      source: 'jira',
    });
  }

  for (const sub of raw.fields.subtasks ?? []) {
    if (!sub.key || seen.has(sub.key)) continue;
    seen.add(sub.key);
    result.push({
      id: sub.id,
      key: sub.key,
      summary: sub.fields?.summary ?? sub.key,
      status: sub.fields?.status?.name ?? 'To Do',
      statusCategory: mapStatusCategory(sub.fields?.status?.statusCategory?.key),
      relation: 'CHILD',
      url: siteUrl ? `${siteUrl}/browse/${sub.key}` : undefined,
      source: 'jira',
    });
  }

  for (const link of raw.fields.issuelinks ?? []) {
    const typeName = (link.type?.name ?? '').toLowerCase();
    const inwardDesc = (link.type?.inward ?? '').toLowerCase();
    const outwardDesc = (link.type?.outward ?? '').toLowerCase();

    if (link.inwardIssue?.key && !seen.has(link.inwardIssue.key)) {
      const k = link.inwardIssue.key;
      seen.add(k);
      const relation: BlastRadiusInput['relatedIssues'][number]['relation'] =
        inwardDesc.includes('is blocked by') || typeName === 'blocks' ? 'BLOCKED_BY' : 'LINKED';
      result.push({
        id: link.inwardIssue.id,
        key: k,
        summary: link.inwardIssue.fields?.summary ?? k,
        status: link.inwardIssue.fields?.status?.name ?? 'Unknown',
        statusCategory: mapStatusCategory(link.inwardIssue.fields?.status?.statusCategory?.key),
        relation,
        assigneeAccountId: link.inwardIssue.fields?.assignee?.accountId,
        assigneeName: link.inwardIssue.fields?.assignee?.displayName,
        url: siteUrl ? `${siteUrl}/browse/${k}` : undefined,
        source: 'jira',
      });
    }

    if (link.outwardIssue?.key && !seen.has(link.outwardIssue.key)) {
      const k = link.outwardIssue.key;
      seen.add(k);
      const relation: BlastRadiusInput['relatedIssues'][number]['relation'] =
        outwardDesc.includes('blocks') || typeName === 'blocks' ? 'BLOCKS' : 'LINKED';
      result.push({
        id: link.outwardIssue.id,
        key: k,
        summary: link.outwardIssue.fields?.summary ?? k,
        status: link.outwardIssue.fields?.status?.name ?? 'Unknown',
        statusCategory: mapStatusCategory(link.outwardIssue.fields?.status?.statusCategory?.key),
        relation,
        assigneeAccountId: link.outwardIssue.fields?.assignee?.accountId,
        assigneeName: link.outwardIssue.fields?.assignee?.displayName,
        url: siteUrl ? `${siteUrl}/browse/${k}` : undefined,
        source: 'jira',
      });
    }
  }

  return result;
}

export async function analyzeIssueFull(params: {
  issueKey: string;
  cloudId: string;
  siteUrl?: string;
  includeEchoAndIntrospect?: boolean;
}): Promise<BlastRadiusReport> {
  const issueKey = params.issueKey.trim().toUpperCase();
  const siteUrl = await resolveSiteUrl(params.siteUrl);

  const [issueRes, remotePages] = await Promise.all([
    safeRequestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,status,issuetype,priority,project,assignee,reporter,parent,subtasks,issuelinks,comment`
    ),
    fetchRemoteConfluencePages(issueKey, siteUrl),
  ]);

  if (!issueRes.ok) {
    throw new Error(`Unable to fetch Jira issue ${issueKey} (HTTP ${issueRes.status})`);
  }

  const raw = (await issueRes.json()) as JiraIssueRaw;
  const issueId = raw.id;
  const projectId = raw.fields.project?.id ?? '';
  const projectKey = raw.fields.project?.key ?? issueKey.split('-')[0] ?? 'ENG';

  // Fire live Teamwork Graph GraphQL queries in parallel
  const [
    echoTrace,
    hierarchyRes,
    devRes,
    goalsRes,
    commentsRes,
    teamsRes,
    userContentRes,
    pageGraphResults,
    pageRestDetails,
  ] = await Promise.all([
    params.includeEchoAndIntrospect !== false ? pingTeamworkGraph() : Promise.resolve(null),
    fetchIssueHierarchyTwg(params.cloudId, issueId),
    fetchIssueDevArtifactsTwg(params.cloudId, issueId),
    fetchIssueGoalsTwg(params.cloudId, issueId),
    fetchIssueCommentsCountTwg(params.cloudId, issueId),
    projectId ? fetchSpaceTeamsTwg(params.cloudId, projectId) : Promise.resolve({ teams: [], trace: null }),
    raw.fields.assignee?.accountId
      ? fetchUserContentTwg(raw.fields.assignee.accountId)
      : Promise.resolve({ itemIds: [], trace: null }),
    Promise.all(
      remotePages
        .filter((p) => /^\d+$/.test(p.pageId))
        .slice(0, 4)
        .map((p) => fetchConfluencePageGraphTwg(params.cloudId, p.pageId))
    ),
    Promise.all(
      remotePages
        .filter((p) => /^\d+$/.test(p.pageId))
        .slice(0, 4)
        .map((p) => fetchConfluencePageRestContributors(p.pageId))
    ),
  ]);

  const twgTraces: TwgQueryTrace[] = [];
  if (echoTrace) twgTraces.push(echoTrace);
  twgTraces.push(hierarchyRes.trace, devRes.trace, goalsRes.trace, commentsRes.trace);
  if (teamsRes.trace) twgTraces.push(teamsRes.trace);
  if (userContentRes.trace) twgTraces.push(userContentRes.trace);
  for (const pg of pageGraphResults) {
    twgTraces.push(pg.trace);
  }

  // Run schema introspection automatically if any query returned an error for live verification diagnostics
  if (twgTraces.some((t) => t.status === 'error')) {
    const intro = await introspectTwgQueryFields([
      'jiraWorkItem',
      'jiraWorkItemHierarchy',
      'jiraWorkItemDevelopmentArtifacts',
      'jiraWorkItemGoals',
      'jiraWorkItemComments',
      'jiraSpaceWorkItems',
      'atlassianTeamsBySpace',
      'atlassianUserContent',
      'confluencePageLinkedConfluencePages',
      'confluencePageContributors',
    ]);
    twgTraces.push(intro);
  }

  const relatedIssues = mapJiraLinks(raw, siteUrl);
  const twgHierarchyKeys = new Set(hierarchyRes.nodes.map((n) => n.key).filter(Boolean));
  for (const item of relatedIssues) {
    if (twgHierarchyKeys.has(item.key)) {
      item.source = 'twg';
    }
  }

  // Add any TWG hierarchy items not already returned by Jira issuelinks
  const seenKeys = new Set(relatedIssues.map((r) => r.key));
  for (const h of hierarchyRes.nodes) {
    const key = h.key ?? extractAriTail(h.id);
    if (!key || key === issueKey || seenKeys.has(key)) continue;
    seenKeys.add(key);
    relatedIssues.push({
      id: h.id,
      key,
      summary: h.summary ?? h.title ?? key,
      status: h.statusName ?? 'Connected',
      statusCategory: (h.statusName ?? '').toLowerCase().includes('done') ? 'done' : 'indeterminate',
      relation: 'LINKED',
      url: h.webUrl ?? (siteUrl ? `${siteUrl}/browse/${key}` : undefined),
      source: 'twg',
    });
  }

  const numericPages = remotePages.filter((p) => /^\d+$/.test(p.pageId)).slice(0, 4);
  const confluencePages = remotePages.map((rp) => {
    const idx = numericPages.findIndex((np) => np.pageId === rp.pageId);
    const twgPg = idx >= 0 ? pageGraphResults[idx] : undefined;
    const restPg = idx >= 0 ? pageRestDetails[idx] : undefined;

    const mergedContribs = new Map<string, { accountId?: string; displayName: string; source: 'twg' | 'confluence' }>();
    for (const c of restPg?.contributors ?? []) {
      mergedContribs.set(c.accountId || c.displayName, { ...c, source: 'confluence' });
    }
    for (const c of twgPg?.context.contributors ?? []) {
      mergedContribs.set(c.accountId || c.displayName, { ...c, source: 'twg' });
    }

    const linkedPages = (twgPg?.context.linkedPages ?? []).map((lp) => ({
      pageId: extractAriTail(lp.id),
      title: lp.title,
      url: lp.url,
      source: 'twg' as const,
    }));

    const twgTouchedPage =
      twgPg && (twgPg.trace.status === 'ok' || (twgPg.context.contributors.length + linkedPages.length) > 0);

    return {
      pageId: rp.pageId,
      title: restPg?.title ?? rp.title,
      url: restPg?.url ?? rp.url,
      source: twgTouchedPage ? ('twg' as const) : ('confluence' as const),
      contributors: Array.from(mergedContribs.values()),
      linkedPages,
    };
  });

  const restComments = raw.fields.comment?.total ?? raw.fields.comment?.comments?.length ?? 0;

  const report = evaluateBlastRadius({
    cloudId: params.cloudId,
    siteUrl,
    projectKey,
    issueId,
    issueKey: raw.key,
    issueSummary: raw.fields.summary ?? raw.key,
    issueStatus: raw.fields.status?.name ?? 'To Do',
    statusCategory: mapStatusCategory(raw.fields.status?.statusCategory?.key),
    priority: raw.fields.priority?.name ?? 'Medium',
    assignee: raw.fields.assignee?.displayName
      ? {
          accountId: raw.fields.assignee.accountId,
          displayName: raw.fields.assignee.displayName,
          source: 'jira',
        }
      : null,
    reporter: raw.fields.reporter?.displayName
      ? {
          accountId: raw.fields.reporter.accountId,
          displayName: raw.fields.reporter.displayName,
          source: 'jira',
        }
      : null,
    relatedIssues,
    confluencePages,
    devArtifacts: devRes.artifacts.map((a) => ({ ...a, source: 'twg' as const })),
    goals: goalsRes.goals.map((g) => ({ ...g, source: 'twg' as const })),
    teams: teamsRes.teams.map((t) => ({ ...t, source: 'twg' as const })),
    commentCount: Math.max(restComments, commentsRes.count),
    twgTraces,
  });

  console.log(
    '[TWG_ISSUE_TELEMETRY]',
    JSON.stringify({
      issueKey: report.issueKey,
      cloudId: params.cloudId,
      confidenceScore: report.confidenceScore,
      tier: report.tier,
      twgNodeCount: report.twgNodeCount,
      totalConnectedNodes: report.totalConnectedNodes,
      traces: report.twgTraces,
    })
  );

  return report;
}

export async function getProjectHistory(projectKey: string): Promise<ProjectRadarSnapshot[]> {
  try {
    const data = await kvs.get<ProjectRadarSnapshot[]>(`radar-history:${projectKey.toUpperCase()}`);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function saveProjectSnapshot(
  projectKey: string,
  radar: ProjectRadarReport
): Promise<ProjectRadarSnapshot[]> {
  const existing = await getProjectHistory(projectKey);
  const next: ProjectRadarSnapshot[] = [
    ...existing.slice(-11),
    {
      timestamp: radar.generatedAt,
      confidenceScore: radar.aggregateConfidence,
      openBlockers: radar.openBlockers,
      totalIssues: radar.totalIssues,
      highRiskIssues: radar.issues.filter((i) => i.tier === 'HIGH' || i.tier === 'CRITICAL').length,
    },
  ];
  try {
    await kvs.set(`radar-history:${projectKey.toUpperCase()}`, next);
  } catch {
    // Non-fatal in case storage quota/rate limit hits
  }
  return next;
}

export async function scanProjectRadarFull(params: {
  projectKey: string;
  cloudId: string;
  siteUrl?: string;
  persistSnapshot?: boolean;
}): Promise<ProjectRadarReport> {
  const projectKey = params.projectKey.trim().toUpperCase();
  const siteUrl = await resolveSiteUrl(params.siteUrl);

  const [projRes, searchRes, history] = await Promise.all([
    safeRequestJira(route`/rest/api/3/project/${projectKey}`),
    safeRequestJira(
      route`/rest/api/3/search/jql?jql=${`project = "${projectKey.replace(/"/g, '')}" ORDER BY updated DESC`}&maxResults=16&fields=summary,status,issuetype,priority,project,assignee,reporter,parent,subtasks,issuelinks,comment`
    ),
    getProjectHistory(projectKey),
  ]);

  let projectId = '';
  let projectName = projectKey;
  if (projRes.ok) {
    const pJson = (await projRes.json()) as { id?: string; name?: string };
    projectId = pJson.id ?? '';
    projectName = pJson.name ?? projectKey;
  }

  if (!searchRes.ok) {
    const text = await searchRes.text().catch(() => '');
    throw new Error(`Jira project search failed (${searchRes.status}): ${text.slice(0, 140)}`);
  }

  const sJson = (await searchRes.json()) as { issues?: JiraIssueRaw[] };
  const issues = sJson.issues ?? [];
  if (!projectId && issues[0]?.fields.project?.id) {
    projectId = issues[0].fields.project.id;
    projectName = issues[0].fields.project.name ?? projectName;
  }

  const [echoTrace, spaceWorkRes, spaceTeamsRes] = await Promise.all([
    pingTeamworkGraph(),
    projectId ? fetchSpaceWorkItemsTwg(params.cloudId, projectId) : Promise.resolve({ items: [], trace: null }),
    projectId ? fetchSpaceTeamsTwg(params.cloudId, projectId) : Promise.resolve({ teams: [], trace: null }),
  ]);

  const projectTwgTraces: TwgQueryTrace[] = [echoTrace];
  if (spaceWorkRes.trace) projectTwgTraces.push(spaceWorkRes.trace);
  if (spaceTeamsRes.trace) projectTwgTraces.push(spaceTeamsRes.trace);

  const twgSpaceKeys = new Set(spaceWorkRes.items.map((i) => i.key).filter(Boolean));

  const issueReports = await Promise.all(
    issues.slice(0, 12).map(async (raw) => {
      const report = await analyzeIssueFull({
        issueKey: raw.key,
        cloudId: params.cloudId,
        siteUrl,
        includeEchoAndIntrospect: false,
      });
      if (twgSpaceKeys.has(raw.key)) {
        for (const node of report.nodes) {
          if (node.id === `issue:${raw.key}`) {
            node.source = 'twg';
          }
        }
        report.twgNodeCount = report.nodes.filter((n) => n.source === 'twg').length;
      }
      return report;
    })
  );

  const radar = buildProjectRadar({
    projectKey,
    projectName,
    spaceAri: buildJiraProjectAri(params.cloudId, projectId || projectKey),
    cloudId: params.cloudId,
    issueReports,
    projectTwgTraces,
    history,
  });

  if (params.persistSnapshot && radar.totalIssues > 0) {
    radar.history = await saveProjectSnapshot(projectKey, radar);
  }

  console.log(
    '[TWG_RADAR_TELEMETRY]',
    JSON.stringify({
      projectKey: radar.projectKey,
      cloudId: params.cloudId,
      aggregateConfidence: radar.aggregateConfidence,
      twgNodeCount: radar.twgNodeCount,
      totalIssues: radar.totalIssues,
      traces: radar.twgTraces,
    })
  );

  return radar;
}

export async function postRiskCommentToJira(params: {
  issueKey: string;
  cloudId: string;
  siteUrl?: string;
}): Promise<{ commentId: string; report: BlastRadiusReport }> {
  const report = await analyzeIssueFull({
    issueKey: params.issueKey,
    cloudId: params.cloudId,
    siteUrl: params.siteUrl,
  });

  const body = buildJiraRiskCommentAdf(report);
  const res = await safeRequestJira(route`/rest/api/3/issue/${report.issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Failed to post Jira comment (${res.status}): ${errText.slice(0, 140)}`);
  }

  const created = (await res.json()) as { id?: string };
  return { commentId: created.id ?? 'posted', report };
}

export async function publishReleaseBriefToConfluence(params: {
  projectKey: string;
  cloudId: string;
  siteUrl?: string;
  spaceKey?: string;
}): Promise<{ pageId: string; title: string; webUrl: string; radar: ProjectRadarReport }> {
  const siteUrl = await resolveSiteUrl(params.siteUrl);
  const radar = await scanProjectRadarFull({
    projectKey: params.projectKey,
    cloudId: params.cloudId,
    siteUrl,
    persistSnapshot: true,
  });

  const spacesRes = await safeRequestConfluence(route`/wiki/api/v2/spaces?limit=25`);
  if (!spacesRes.ok) {
    throw new Error(`Could not list Confluence spaces (${spacesRes.status})`);
  }
  const spacesJson = (await spacesRes.json()) as {
    results?: Array<{ id: string; key: string; name: string }>;
  };
  const spaces = spacesJson.results ?? [];
  if (spaces.length === 0) {
    throw new Error('No Confluence spaces found on this site.');
  }

  const targetSpace =
    (params.spaceKey
      ? spaces.find(
          (s) =>
            s.key.toLowerCase() === params.spaceKey!.toLowerCase() || s.id === params.spaceKey
        )
      : undefined) ??
    spaces.find((s) => s.key.toUpperCase() === radar.projectKey) ??
    spaces[0]!;

  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const title = `BlastRadius Release Readiness — ${radar.projectKey} (${stamp} UTC)`;
  const storageHtml = buildConfluenceReleaseBriefHtml(radar);

  const pageRes = await safeRequestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      spaceId: targetSpace.id,
      status: 'current',
      title,
      body: {
        representation: 'storage',
        value: storageHtml,
      },
    }),
  });

  if (!pageRes.ok) {
    const errText = await pageRes.text().catch(() => '');
    throw new Error(`Failed to publish Confluence page (${pageRes.status}): ${errText.slice(0, 140)}`);
  }

  const created = (await pageRes.json()) as {
    id: string;
    title: string;
    _links?: { base?: string; webui?: string };
  };

  const base = created._links?.base || siteUrl;
  const webUrl = created._links?.webui
    ? `${base}${created._links.webui}`
    : `${siteUrl}/wiki/spaces/${targetSpace.key}/pages/${created.id}`;

  return {
    pageId: created.id,
    title: created.title,
    webUrl,
    radar,
  };
}
