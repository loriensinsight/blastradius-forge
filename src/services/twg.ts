import api from '@forge/api';
import {
  buildConfluencePageAri,
  buildIssueAri,
  buildJiraProjectAri,
  buildUserAri,
  type TwgQueryTrace,
} from '../core/blastRadius';

export interface TwgIssueDirectResult {
  id?: string;
  key?: string;
  summary?: string;
  statusName?: string;
  issueTypeName?: string;
  assigneeName?: string;
  reporterName?: string;
  webUrl?: string;
}

export interface TwgRelatedIssueNode {
  id: string;
  key?: string;
  title?: string;
  summary?: string;
  statusName?: string;
  relationKind?: string;
  webUrl?: string;
}

export interface TwgDevArtifactNode {
  id: string;
  kind: 'pr' | 'deployment' | 'build' | 'commit' | 'branch' | 'design';
  title: string;
  status: string;
  url?: string;
}

export interface TwgGoalNode {
  id: string;
  key?: string;
  name: string;
  status: string;
  url?: string;
}

export interface TwgTeamNode {
  id: string;
  name: string;
  members: Array<{ accountId?: string; displayName: string }>;
}

export interface TwgPageContext {
  linkedPages: Array<{ id: string; title: string; url?: string }>;
  contributors: Array<{ accountId?: string; displayName: string }>;
}

interface GraphQlResult<T = Record<string, unknown>> {
  ok: boolean;
  data?: T;
  trace: TwgQueryTrace;
}

function summarizeErrors(errors: unknown): string {
  if (!Array.isArray(errors) || errors.length === 0) return 'Unknown GraphQL error';
  return errors
    .slice(0, 2)
    .map((e) => (typeof e === 'object' && e !== null && 'message' in e ? String((e as { message: unknown }).message) : String(e)))
    .join('; ');
}

function extractAccountIdFromAri(ari?: string): string | undefined {
  if (!ari) return undefined;
  const idx = ari.lastIndexOf('/');
  return idx !== -1 ? ari.slice(idx + 1) : undefined;
}

async function runTwgQuery<T = Record<string, unknown>>(
  operationName: string,
  query: string,
  variables: Record<string, unknown> | undefined,
  countNodes: (data: T) => number,
  detailBuilder: (data: T, count: number) => string
): Promise<GraphQlResult<T>> {
  const started = Date.now();
  try {
    const response = await api.asUser().requestTeamworkGraph(query, variables ?? {}, operationName);
    const latencyMs = Date.now() - started;

    let payload: { data?: T; errors?: unknown } | null = null;
    try {
      payload = (await response.json()) as { data?: T; errors?: unknown };
    } catch {
      return {
        ok: false,
        trace: {
          name: operationName,
          status: 'error',
          latencyMs,
          nodeCount: 0,
          detail: `HTTP ${response.status} non-JSON response`,
        },
      };
    }

    if (!response.ok || (payload?.errors && !payload?.data)) {
      return {
        ok: false,
        trace: {
          name: operationName,
          status: 'error',
          latencyMs,
          nodeCount: 0,
          detail: `HTTP ${response.status}: ${summarizeErrors(payload?.errors)}`,
        },
      };
    }

    const data = payload?.data;
    if (!data) {
      return {
        ok: false,
        trace: {
          name: operationName,
          status: 'error',
          latencyMs,
          nodeCount: 0,
          detail: summarizeErrors(payload?.errors),
        },
      };
    }

    const nodeCount = countNodes(data);
    const hasPartialError = Array.isArray(payload?.errors) && payload.errors.length > 0;
    const status = hasPartialError ? 'error' : nodeCount > 0 ? 'ok' : 'empty';
    const baseDetail = detailBuilder(data, nodeCount);
    const detail = hasPartialError ? `${baseDetail} (${summarizeErrors(payload?.errors)})` : baseDetail;

    return {
      ok: !hasPartialError,
      data,
      trace: {
        name: operationName,
        status,
        latencyMs,
        nodeCount,
        detail,
      },
    };
  } catch (err) {
    return {
      ok: false,
      trace: {
        name: operationName,
        status: 'error',
        latencyMs: Date.now() - started,
        nodeCount: 0,
        detail: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

export async function pingTeamworkGraph(): Promise<TwgQueryTrace> {
  const res = await runTwgQuery<{ echo?: string }>(
    'BlastRadius_Echo',
    `query BlastRadius_Echo { echo(myString: "BlastRadius TWG Live") }`,
    undefined,
    (d) => (d.echo ? 1 : 0),
    (d) => (d.echo ? `Connected: "${d.echo}"` : 'Empty echo')
  );
  return res.trace;
}

export async function introspectTwgQueryFields(targetNames: string[]): Promise<TwgQueryTrace> {
  const res = await runTwgQuery<{
    __type?: { fields?: Array<{ name: string }> };
  }>(
    'BlastRadius_IntrospectQuery',
    `query BlastRadius_IntrospectQuery {
      __type(name: "Query") {
        fields {
          name
        }
      }
    }`,
    undefined,
    (d) => d.__type?.fields?.length ?? 0,
    (d, count) => {
      const names = new Set((d.__type?.fields ?? []).map((f) => f.name));
      const matched = targetNames.filter((n) => names.has(n));
      return `Schema Query fields=${count}; matched=${matched.join(',') || 'none'}`;
    }
  );
  return res.trace;
}

export async function fetchIssueHierarchyTwg(
  cloudId: string,
  issueId: string
): Promise<{ nodes: TwgRelatedIssueNode[]; trace: TwgQueryTrace }> {
  const issueAri = buildIssueAri(cloudId, issueId);
  const query = `
    query BlastRadius_IssueHierarchy($id: ID!) {
      jiraWorkItemHierarchy(id: $id, first: 25) {
        edges {
          node {
            __typename
            ... on JiraWorkItem {
              id
              key
              summary
              status { name }
              webUrl
            }
          }
        }
      }
    }
  `;

  const res = await runTwgQuery<{
    jiraWorkItemHierarchy?: {
      edges?: Array<{
        relationship?: string;
        node?: {
          id?: string;
          key?: string;
          summary?: string;
          status?: { name?: string };
          webUrl?: string;
        };
      }>;
    };
  }>(
    'BlastRadius_IssueHierarchy',
    query,
    { id: issueAri },
    (d) => d.jiraWorkItemHierarchy?.edges?.length ?? 0,
    (_d, count) => `Traversed ${count} hierarchy item(s)`
  );

  const nodes: TwgRelatedIssueNode[] = [];
  for (const edge of res.data?.jiraWorkItemHierarchy?.edges ?? []) {
    if (!edge.node?.id) continue;
    nodes.push({
      id: edge.node.id,
      key: edge.node.key,
      summary: edge.node.summary,
      statusName: edge.node.status?.name,
      relationKind: edge.relationship,
      webUrl: edge.node.webUrl,
    });
  }

  return { nodes, trace: res.trace };
}

export async function fetchIssueDevArtifactsTwg(
  cloudId: string,
  issueId: string
): Promise<{ artifacts: TwgDevArtifactNode[]; trace: TwgQueryTrace }> {
  const issueAri = buildIssueAri(cloudId, issueId);
  const query = `
    query BlastRadius_IssueDevArtifacts($id: ID!) {
      jiraWorkItemDevelopmentArtifacts(id: $id, first: 25) {
        edges {
          node {
            __typename
          }
        }
      }
    }
  `;

  const res = await runTwgQuery<{
    jiraWorkItemDevelopmentArtifacts?: {
      edges?: Array<{
        node?: {
          __typename?: string;
          id?: string;
          title?: string;
          name?: string;
          status?: string;
          url?: string;
        };
      }>;
    };
  }>(
    'BlastRadius_IssueDevArtifacts',
    query,
    { id: issueAri },
    (d) => d.jiraWorkItemDevelopmentArtifacts?.edges?.length ?? 0,
    (_d, count) => `${count} external dev artifact edge(s)`
  );

  const artifacts: TwgDevArtifactNode[] = [];
  for (const edge of res.data?.jiraWorkItemDevelopmentArtifacts?.edges ?? []) {
    const n = edge.node;
    if (!n) continue;
    const t = (n.__typename ?? '').toLowerCase();
    const kind: TwgDevArtifactNode['kind'] = t.includes('deploy')
      ? 'deployment'
      : t.includes('build')
      ? 'build'
      : t.includes('commit')
      ? 'commit'
      : t.includes('branch')
      ? 'branch'
      : t.includes('design')
      ? 'design'
      : 'pr';
    artifacts.push({
      id: n.id ?? `${kind}-${artifacts.length + 1}`,
      kind,
      title: n.title ?? n.name ?? n.__typename ?? 'Dev Artifact',
      status: n.status ?? 'Connected',
      url: n.url,
    });
  }

  return { artifacts, trace: res.trace };
}

export async function fetchIssueGoalsTwg(
  cloudId: string,
  issueId: string
): Promise<{ goals: TwgGoalNode[]; trace: TwgQueryTrace }> {
  const issueAri = buildIssueAri(cloudId, issueId);
  const query = `
    query BlastRadius_IssueGoals($id: ID!) {
      jiraWorkItemGoals(id: $id, first: 15) {
        edges {
          node {
            __typename
            ... on AtlassianGoal {
              id
              key
              name
              url
            }
          }
        }
      }
    }
  `;

  const res = await runTwgQuery<{
    jiraWorkItemGoals?: {
      edges?: Array<{
        node?: {
          id?: string;
          key?: string;
          name?: string;
          url?: string;
        };
      }>;
    };
  }>(
    'BlastRadius_IssueGoals',
    query,
    { id: issueAri },
    (d) => d.jiraWorkItemGoals?.edges?.length ?? 0,
    (_d, count) => `${count} linked Atlassian Goal(s)`
  );

  const goals: TwgGoalNode[] = [];
  for (const edge of res.data?.jiraWorkItemGoals?.edges ?? []) {
    if (!edge.node?.id) continue;
    goals.push({
      id: edge.node.id,
      key: edge.node.key,
      name: edge.node.name ?? edge.node.key ?? 'Atlassian Goal',
      status: 'Aligned',
      url: edge.node.url,
    });
  }

  return { goals, trace: res.trace };
}

export async function fetchIssueCommentsCountTwg(
  cloudId: string,
  issueId: string
): Promise<{ count: number; trace: TwgQueryTrace }> {
  const issueAri = buildIssueAri(cloudId, issueId);
  const query = `
    query BlastRadius_IssueComments($id: ID!) {
      jiraWorkItemComments(id: $id, since: "P30D", first: 20) {
        edges {
          node {
            __typename
          }
        }
      }
    }
  `;

  const res = await runTwgQuery<{
    jiraWorkItemComments?: { edges?: Array<{ node?: { __typename?: string } }> };
  }>(
    'BlastRadius_IssueComments',
    query,
    { id: issueAri },
    (d) => d.jiraWorkItemComments?.edges?.length ?? 0,
    (_d, count) => `${count} discussion comment(s) in P30D`
  );

  return { count: res.trace.nodeCount, trace: res.trace };
}

export async function fetchSpaceWorkItemsTwg(
  cloudId: string,
  projectId: string
): Promise<{ items: TwgRelatedIssueNode[]; trace: TwgQueryTrace }> {
  const spaceAri = buildJiraProjectAri(cloudId, projectId);
  const query = `
    query BlastRadius_SpaceWorkItems($spaceAri: ID!) {
      jiraSpaceWorkItems(spaceAri: $spaceAri, first: 25) {
        edges {
          node {
            __typename
            ... on JiraWorkItem {
              id
              key
              summary
              status { name }
              webUrl
            }
          }
        }
      }
    }
  `;

  const res = await runTwgQuery<{
    jiraSpaceWorkItems?: {
      edges?: Array<{
        node?: {
          id?: string;
          key?: string;
          summary?: string;
          status?: { name?: string };
          webUrl?: string;
        };
      }>;
    };
  }>(
    'BlastRadius_SpaceWorkItems',
    query,
    { spaceAri },
    (d) => d.jiraSpaceWorkItems?.edges?.length ?? 0,
    (_d, count) => `Indexed ${count} Jira space work item(s)`
  );

  const items: TwgRelatedIssueNode[] = [];
  for (const edge of res.data?.jiraSpaceWorkItems?.edges ?? []) {
    if (!edge.node?.id) continue;
    items.push({
      id: edge.node.id,
      key: edge.node.key,
      summary: edge.node.summary,
      statusName: edge.node.status?.name,
      webUrl: edge.node.webUrl,
    });
  }

  return { items, trace: res.trace };
}

export async function fetchSpaceTeamsTwg(
  cloudId: string,
  projectId: string
): Promise<{ teams: TwgTeamNode[]; trace: TwgQueryTrace }> {
  const spaceAri = buildJiraProjectAri(cloudId, projectId);
  const query = `
    query BlastRadius_SpaceTeams($spaceAri: ID!) {
      atlassianTeamsBySpace(spaceAri: $spaceAri, first: 10) {
        edges {
          node {
            __typename
            ... on AtlassianTeam {
              id
              displayName
            }
          }
        }
      }
    }
  `;

  const res = await runTwgQuery<{
    atlassianTeamsBySpace?: {
      edges?: Array<{
        node?: {
          id?: string;
          displayName?: string;
        };
      }>;
    };
  }>(
    'BlastRadius_SpaceTeams',
    query,
    { spaceAri },
    (d) => d.atlassianTeamsBySpace?.edges?.length ?? 0,
    (_d, count) => `${count} Atlassian Team(s) linked to space`
  );

  const teams: TwgTeamNode[] = [];
  for (const edge of res.data?.atlassianTeamsBySpace?.edges ?? []) {
    if (!edge.node?.id) continue;
    teams.push({
      id: edge.node.id,
      name: edge.node.displayName ?? 'Atlassian Team',
      members: [],
    });
  }

  return { teams, trace: res.trace };
}

export async function fetchUserContentTwg(
  accountId: string
): Promise<{ itemIds: string[]; trace: TwgQueryTrace }> {
  const userAri = buildUserAri(accountId);
  const query = `
    query BlastRadius_UserContent($userId: ID!) {
      atlassianUserContent(userId: $userId, since: "P90D", first: 25) {
        edges {
          node {
            __typename
            ... on JiraWorkItem { id key }
            ... on ConfluencePage { id title }
          }
        }
      }
    }
  `;

  const res = await runTwgQuery<{
    atlassianUserContent?: {
      edges?: Array<{
        node?: {
          id?: string;
          key?: string;
          title?: string;
        };
      }>;
    };
  }>(
    'BlastRadius_UserContent',
    query,
    { userId: userAri },
    (d) => d.atlassianUserContent?.edges?.length ?? 0,
    (_d, count) => `${count} user-authored/watched artifacts in P90D`
  );

  const itemIds = (res.data?.atlassianUserContent?.edges ?? [])
    .map((e) => e.node?.id ?? '')
    .filter(Boolean);

  return { itemIds, trace: res.trace };
}

export async function fetchConfluencePageGraphTwg(
  cloudId: string,
  pageId: string
): Promise<{ context: TwgPageContext; trace: TwgQueryTrace }> {
  const pageAri = buildConfluencePageAri(cloudId, pageId);
  const query = `
    query BlastRadius_PageGraph($id: ID!) {
      confluencePageLinkedConfluencePages(id: $id, first: 10) {
        edges {
          node {
            __typename
            ... on ConfluencePage {
              id
              title
            }
          }
        }
      }
      confluencePageContributors(id: $id, first: 10) {
        edges {
          node {
            __typename
            ... on AtlassianUser {
              id
              name
            }
          }
        }
      }
    }
  `;

  const res = await runTwgQuery<{
    confluencePageLinkedConfluencePages?: {
      edges?: Array<{ node?: { id?: string; title?: string } }>;
    };
    confluencePageContributors?: {
      edges?: Array<{ node?: { id?: string; name?: string } }>;
    };
  }>(
    'BlastRadius_PageGraph',
    query,
    { id: pageAri },
    (d) =>
      (d.confluencePageLinkedConfluencePages?.edges?.length ?? 0) +
      (d.confluencePageContributors?.edges?.length ?? 0),
    (d) =>
      `${d.confluencePageLinkedConfluencePages?.edges?.length ?? 0} linked page(s), ${
        d.confluencePageContributors?.edges?.length ?? 0
      } contributor(s)`
  );

  const linkedPages = (res.data?.confluencePageLinkedConfluencePages?.edges ?? [])
    .filter((e) => e.node?.id)
    .map((e) => ({
      id: e.node!.id!,
      title: e.node!.title ?? 'Linked Confluence Page',
    }));

  const contributors = (res.data?.confluencePageContributors?.edges ?? [])
    .filter((e) => e.node?.name || e.node?.id)
    .map((e) => ({
      accountId: extractAccountIdFromAri(e.node?.id),
      displayName: e.node?.name ?? 'Confluence Contributor',
    }));

  return {
    context: { linkedPages, contributors },
    trace: res.trace,
  };
}
