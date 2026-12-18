import React, { useState } from 'react';
import { invoke, router } from '@forge/bridge';
import type { BlastRadiusReport, ProjectRadarReport } from '../types';
import { BlastGraph } from './BlastGraph';
import { ConfidenceGauge, tierBadgeStyle } from './ConfidenceGauge';
import { IssuePanelView } from './IssuePanelView';
import { TwgTelemetryPanel } from './TwgTelemetryPanel';

interface Props {
  radar: ProjectRadarReport;
  onRefresh: () => void;
  refreshing: boolean;
}

export const ProjectRadarView: React.FC<Props> = ({ radar, onRefresh, refreshing }) => {
  const [telemetryOpen, setTelemetryOpen] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [publishedInfo, setPublishedInfo] = useState<{ title: string; webUrl: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [drilldownReport, setDrilldownReport] = useState<BlastRadiusReport | null>(null);
  const [loadingIssueKey, setLoadingIssueKey] = useState<string | null>(null);

  async function handlePublishBrief() {
    setPublishing(true);
    setErrorMsg(null);
    setPublishedInfo(null);
    try {
      const res = (await invoke('publishReleaseBrief', {
        projectKey: radar.projectKey,
      })) as { title: string; webUrl: string };
      setPublishedInfo(res);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to publish Release Brief');
    } finally {
      setPublishing(false);
    }
  }

  async function openIssueDrilldown(issueKey: string) {
    setLoadingIssueKey(issueKey);
    setErrorMsg(null);
    try {
      const rep = (await invoke('analyzeIssue', { issueKey })) as BlastRadiusReport;
      setDrilldownReport(rep);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : `Failed to analyze ${issueKey}`);
    } finally {
      setLoadingIssueKey(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Executive Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white">
                BlastRadius Radar
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800 font-mono-tabular">
                {radar.projectKey} · {radar.projectName}
              </span>
              <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                {radar.twgNodeCount} TWG Graph Nodes
              </span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
              Teamwork Graph Release Confidence &amp; Impact Topology
            </h1>
            <p className="mt-0.5 font-mono-tabular text-xs text-slate-500">
              Space ARI: {radar.spaceAri}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <ConfidenceGauge score={radar.aggregateConfidence} tier={radar.tier} />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {refreshing ? 'Refreshing TWG…' : 'Refresh Teamwork Graph'}
              </button>
              <button
                type="button"
                onClick={handlePublishBrief}
                disabled={publishing}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50"
              >
                {publishing ? 'Publishing…' : 'Publish Release Brief to Confluence'}
              </button>
            </div>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Tracked Work Items
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-tabular">
              {radar.totalIssues}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Open Blockers
            </div>
            <div className={`mt-1 text-2xl font-bold font-mono-tabular ${radar.openBlockers > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {radar.openBlockers}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Bus-Factor Alerts
            </div>
            <div className={`mt-1 text-2xl font-bold font-mono-tabular ${radar.busFactorAlerts > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {radar.busFactorAlerts}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Confluence Doc Coverage
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-tabular">
              {radar.docCoveragePct}%
            </div>
          </div>
        </div>

        {publishedInfo && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
            <span>
              Published <strong>{publishedInfo.title}</strong> to Confluence.
            </span>
            <button
              type="button"
              onClick={() => {
                try {
                  router.open(publishedInfo.webUrl);
                } catch {
                  window.open(publishedInfo.webUrl, '_blank', 'noopener,noreferrer');
                }
              }}
              className="rounded-md bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
            >
              Open Confluence Brief ↗
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Inline Issue Drill-Down when selected */}
      {drilldownReport && (
        <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 p-4">
          <IssuePanelView
            report={drilldownReport}
            onRefresh={() => openIssueDrilldown(drilldownReport.issueKey)}
            refreshing={loadingIssueKey === drilldownReport.issueKey}
            onCloseDrilldown={() => setDrilldownReport(null)}
          />
        </div>
      )}

      {/* Space-Wide Interactive Topology Graph */}
      <BlastGraph
        nodes={radar.nodes}
        edges={radar.edges}
        focusNodeId={`project:${radar.projectKey}`}
        height={430}
      />

      {/* Leaderboard + Reviewers & Snapshot History */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Release Risk Leaderboard (Lowest Confidence First)
            </h3>
            <span className="text-[11px] text-slate-400">
              Click any row to inspect issue blast radius
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Issue</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Confidence</th>
                  <th className="px-3 py-2.5">Blockers</th>
                  <th className="px-3 py-2.5">Docs</th>
                  <th className="px-3 py-2.5">Owner</th>
                  <th className="px-4 py-2.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {radar.issues.map((row) => (
                  <tr
                    key={row.issueKey}
                    onClick={() => openIssueDrilldown(row.issueKey)}
                    className="cursor-pointer transition hover:bg-indigo-50/40"
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-mono-tabular font-bold text-slate-900">
                        {row.issueKey}
                      </div>
                      <div className="max-w-[230px] truncate text-[11px] text-slate-500">
                        {row.summary}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{row.status}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold font-mono-tabular ${tierBadgeStyle(
                          row.tier
                        )}`}
                      >
                        {row.confidenceScore} · {row.tier}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-700">
                      {row.blockerCount}
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-slate-700">
                      {row.docCount}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{row.assignee}</td>
                    <td className="px-4 py-2.5 text-right">
                      <span className="font-semibold text-indigo-600">
                        {loadingIssueKey === row.issueKey ? 'Loading…' : 'Radar →'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Top Recommended Reviewers
            </h3>
            {radar.topReviewers.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No cross-team reviewers surfaced yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {radar.topReviewers.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{rev.displayName}</span>
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                        {rev.role}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{rev.rationale}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Confidence Snapshot History (@forge/kvs)
            </h3>
            {radar.history.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Publish a Release Brief or refresh with snapshot tracking to record historical trends.
              </p>
            ) : (
              <div className="mt-3 space-y-1.5">
                {radar.history.slice(-5).reverse().map((h, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-[11px] font-mono-tabular"
                  >
                    <span className="text-slate-500">{h.timestamp.slice(0, 16).replace('T', ' ')}</span>
                    <span className="font-bold text-slate-800">
                      {h.confidenceScore}/100 · {h.openBlockers} blockers
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Teamwork Graph Query Telemetry */}
      <TwgTelemetryPanel
        traces={radar.twgTraces}
        open={telemetryOpen}
        onToggle={() => setTelemetryOpen((o) => !o)}
      />
    </div>
  );
};
