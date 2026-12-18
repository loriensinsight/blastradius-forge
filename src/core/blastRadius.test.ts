import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConfluenceReleaseBriefHtml,
  buildJiraRiskCommentAdf,
  buildProjectRadar,
  evaluateBlastRadius,
  tierFromScore,
} from './blastRadius';

describe('BlastRadius core graph & scoring engine', () => {
  it('scores a well-documented, unblocked issue as LOW blast radius', () => {
    const report = evaluateBlastRadius({
      cloudId: 'cloud-123',
      siteUrl: 'https://example.atlassian.net',
      projectKey: 'ENG',
      issueId: '10002',
      issueKey: 'ENG-2',
      issueSummary: 'Idempotent Webhook Retry Worker',
      issueStatus: 'In Progress',
      statusCategory: 'indeterminate',
      priority: 'High',
      assignee: { accountId: 'u1', displayName: 'Alice Chen', source: 'twg' },
      reporter: { accountId: 'u2', displayName: 'Bob Patel', source: 'twg' },
      relatedIssues: [
        {
          id: '10001',
          key: 'ENG-1',
          summary: 'Checkout v4 Migration',
          status: 'In Progress',
          statusCategory: 'indeterminate',
          relation: 'PARENT',
          source: 'twg',
        },
      ],
      confluencePages: [
        {
          pageId: '5001',
          title: 'ADR-014 Idempotency',
          source: 'twg',
          contributors: [{ accountId: 'u3', displayName: 'Carol Diaz', source: 'twg' }],
          linkedPages: [{ pageId: '5002', title: 'Webhook Runbook', source: 'twg' }],
        },
        {
          pageId: '5002',
          title: 'Webhook Runbook',
          source: 'confluence',
          contributors: [],
          linkedPages: [],
        },
      ],
      devArtifacts: [
        { id: 'pr-42', kind: 'pr', title: 'PR #42 retry queue', status: 'OPEN', source: 'twg' },
      ],
      goals: [{ id: 'g-1', key: 'GOAL-9', name: '99.99% Checkout Reliability', status: 'On Track', source: 'twg' }],
      teams: [{ id: 't-1', name: 'Checkout Core', source: 'twg', members: [{ accountId: 'u4', displayName: 'Dan Kim' }] }],
      commentCount: 3,
      twgTraces: [{ name: 'BlastRadius_IssueHierarchy', status: 'ok', latencyMs: 42, nodeCount: 1, detail: 'ok' }],
    });

    assert.equal(report.confidenceScore, 100);
    assert.equal(report.tier, 'LOW');
    assert.equal(report.issueAri, 'ari:cloud:jira:cloud-123:issue/10002');
    assert.ok(report.twgNodeCount >= 5);
    assert.equal(report.reviewers[0]?.displayName, 'Carol Diaz');
  });

  it('penalizes open blockers and elevates blocker owner to top reviewer', () => {
    const report = evaluateBlastRadius({
      cloudId: 'cloud-123',
      siteUrl: 'https://example.atlassian.net',
      projectKey: 'ENG',
      issueId: '10002',
      issueKey: 'ENG-2',
      issueSummary: 'Idempotent Webhook Retry Worker',
      issueStatus: 'In Progress',
      statusCategory: 'indeterminate',
      priority: 'Highest',
      assignee: { accountId: 'u1', displayName: 'Alice Chen', source: 'jira' },
      reporter: null,
      relatedIssues: [
        {
          id: '10003',
          key: 'ENG-3',
          summary: 'Race condition in refund queue',
          status: 'To Do',
          statusCategory: 'new',
          relation: 'BLOCKED_BY',
          assigneeAccountId: 'u9',
          assigneeName: 'Elena Vance',
          source: 'twg',
        },
        {
          id: '10004',
          key: 'ENG-4',
          summary: 'DB Pool Backpressure',
          status: 'To Do',
          statusCategory: 'new',
          relation: 'BLOCKED_BY',
          source: 'jira',
        },
      ],
      confluencePages: [],
      devArtifacts: [],
      goals: [],
      teams: [],
      commentCount: 0,
      twgTraces: [],
    });

    assert.equal(tierFromScore(report.confidenceScore), report.tier);
    assert.ok(report.confidenceScore < 40, `Expected CRITICAL (<40), got ${report.confidenceScore}`);
    assert.equal(report.tier, 'CRITICAL');
    assert.equal(report.reviewers[0]?.displayName, 'Elena Vance');
    assert.equal(report.reviewers[0]?.role, 'Blocker Owner');
  });

  it('flags single-owner bus factor when only one contributor is connected', () => {
    const report = evaluateBlastRadius({
      cloudId: 'c1',
      siteUrl: 'https://example.atlassian.net',
      projectKey: 'ENG',
      issueId: '10',
      issueKey: 'ENG-10',
      issueSummary: 'Solo migration task',
      issueStatus: 'In Progress',
      statusCategory: 'indeterminate',
      priority: 'Medium',
      assignee: { accountId: 'u1', displayName: 'Solo Dev', source: 'jira' },
      reporter: { accountId: 'u1', displayName: 'Solo Dev', source: 'jira' },
      relatedIssues: [],
      confluencePages: [],
      devArtifacts: [],
      goals: [],
      teams: [],
      commentCount: 0,
      twgTraces: [],
    });

    const ownershipPillar = report.pillars.find((p) => p.key === 'ownership');
    assert.ok(ownershipPillar && ownershipPillar.score <= 7);
    assert.equal(report.checklist.find((c) => c.id === 'bus-factor')?.status, 'warn');
  });

  it('aggregates project radar metrics and ranks riskiest issues first', () => {
    const safe = evaluateBlastRadius({
      cloudId: 'c1',
      siteUrl: 'https://example.atlassian.net',
      projectKey: 'ENG',
      issueId: '1',
      issueKey: 'ENG-1',
      issueSummary: 'Safe doc task',
      issueStatus: 'Done',
      statusCategory: 'done',
      priority: 'Low',
      assignee: { accountId: 'u1', displayName: 'Alice', source: 'twg' },
      reporter: { accountId: 'u2', displayName: 'Bob', source: 'twg' },
      relatedIssues: [],
      confluencePages: [{ pageId: 'p1', title: 'Runbook', source: 'twg', contributors: [], linkedPages: [] }],
      devArtifacts: [],
      goals: [{ id: 'g1', name: 'Ship v4', status: 'Active', source: 'twg' }],
      teams: [],
      commentCount: 2,
      twgTraces: [],
    });

    const risky = evaluateBlastRadius({
      cloudId: 'c1',
      siteUrl: 'https://example.atlassian.net',
      projectKey: 'ENG',
      issueId: '2',
      issueKey: 'ENG-2',
      issueSummary: 'Blocked worker',
      issueStatus: 'In Progress',
      statusCategory: 'indeterminate',
      priority: 'High',
      assignee: { accountId: 'u1', displayName: 'Alice', source: 'jira' },
      reporter: null,
      relatedIssues: [
        {
          id: '3',
          key: 'ENG-3',
          summary: 'Critical bug',
          status: 'To Do',
          statusCategory: 'new',
          relation: 'BLOCKED_BY',
          assigneeAccountId: 'u9',
          assigneeName: 'Dan',
          source: 'twg',
        },
      ],
      confluencePages: [],
      devArtifacts: [],
      goals: [],
      teams: [],
      commentCount: 0,
      twgTraces: [],
    });

    const radar = buildProjectRadar({
      projectKey: 'ENG',
      projectName: 'Checkout Platform',
      spaceAri: 'ari:cloud:jira:c1:project/100',
      cloudId: 'c1',
      issueReports: [safe, risky],
      projectTwgTraces: [{ name: 'BlastRadius_SpaceWorkItems', status: 'ok', latencyMs: 55, nodeCount: 2, detail: 'ok' }],
      history: [],
    });

    assert.equal(radar.totalIssues, 2);
    assert.equal(radar.openBlockers, 1);
    assert.equal(radar.issues[0].issueKey, 'ENG-2');
    assert.equal(radar.docCoveragePct, 50);

    const html = buildConfluenceReleaseBriefHtml(radar);
    assert.ok(html.includes('ENG-2') && html.includes('Checkout Platform'));

    const adf = buildJiraRiskCommentAdf(risky);
    assert.equal(adf.type, 'doc');
    assert.ok(JSON.stringify(adf).includes('ENG-2'));
  });

  it('prefers Teamwork Graph source badges over Jira fallback when deduplicating graph nodes', () => {
    const report = evaluateBlastRadius({
      cloudId: 'c1',
      siteUrl: 'https://example.atlassian.net',
      projectKey: 'ENG',
      issueId: '2',
      issueKey: 'ENG-2',
      issueSummary: 'Webhook Worker',
      issueStatus: 'In Progress',
      statusCategory: 'indeterminate',
      priority: 'High',
      assignee: { accountId: 'u1', displayName: 'Alice', source: 'jira' },
      reporter: null,
      relatedIssues: [
        {
          id: '3',
          key: 'ENG-3',
          summary: 'Queue Fix',
          status: 'To Do',
          statusCategory: 'new',
          relation: 'BLOCKED_BY',
          source: 'jira',
        },
        {
          id: '3',
          key: 'ENG-3',
          summary: 'Queue Fix',
          status: 'To Do',
          statusCategory: 'new',
          relation: 'BLOCKED_BY',
          source: 'twg',
        },
      ],
      confluencePages: [],
      devArtifacts: [],
      goals: [],
      teams: [],
      commentCount: 1,
      twgTraces: [{ name: 'BlastRadius_IssueDirect', status: 'ok', latencyMs: 18, nodeCount: 1, detail: 'ok' }],
    });

    const eng3Node = report.nodes.find((n) => n.id === 'issue:ENG-3');
    assert.equal(eng3Node?.source, 'twg');
  });
});
