import React, { useState } from 'react';
import { invoke } from '@forge/bridge';
import type { BlastRadiusReport } from '../types';
import { BlastGraph } from './BlastGraph';
import { ConfidenceGauge } from './ConfidenceGauge';
import { TwgTelemetryPanel } from './TwgTelemetryPanel';

interface Props {
  report: BlastRadiusReport;
  onRefresh: () => void;
  refreshing?: boolean;
  onCloseDrilldown?: () => void;
}

export const IssuePanelView: React.FC<Props> = ({
  report,
  onRefresh,
  refreshing = false,
  onCloseDrilldown,
}) => {
  const [telemetryOpen, setTelemetryOpen] = useState(true);
  const [postingComment, setPostingComment] = useState(false);
  const [commentStatus, setCommentStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handlePostComment() {
    setPostingComment(true);
    setErrorMsg(null);
    setCommentStatus(null);
    try {
      const res = (await invoke('postRiskComment', {
        issueKey: report.issueKey,
      })) as { commentId: string };
      setCommentStatus(`Posted BlastRadius Readiness Brief to ${report.issueKey} (comment #${res.commentId}).`);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to post Jira comment');
    } finally {
      setPostingComment(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Executive Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white font-mono-tabular">
                {report.issueKey}
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                {report.issueStatus}
              </span>
              <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                {report.twgNodeCount} TWG / {report.totalConnectedNodes} Context Nodes
              </span>
            </div>
            <h2 className="mt-1.5 text-base font-bold text-slate-900 truncate">
              {report.issueSummary}
            </h2>
            <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-500 truncate">
              {report.issueAri}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <ConfidenceGauge score={report.confidenceScore} tier={report.tier} compact />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {refreshing ? 'Scanning…' : 'Rescan Graph'}
              </button>
              <button
                type="button"
                onClick={handlePostComment}
                disabled={postingComment}
                className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
              >
                {postingComment ? 'Posting…' : 'Post Risk Brief to Jira'}
              </button>
              {onCloseDrilldown && (
                <button
                  type="button"
                  onClick={onCloseDrilldown}
                  className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Close ✕
                </button>
              )}
            </div>
          </div>
        </div>

        {commentStatus && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            {commentStatus}
          </div>
        )}
        {errorMsg && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Interactive Blast Radius Topology Graph */}
      <BlastGraph
        nodes={report.nodes}
        edges={report.edges}
        focusNodeId={`issue:${report.issueKey}`}
        height={390}
      />

      {/* Pillars + Pre-Ship Checklist & Reviewers */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            5-Pillar Release Confidence Breakdown
          </h3>
          <div className="mt-3 space-y-3">
            {report.pillars.map((p) => {
              const pct = Math.round((p.score / p.maxScore) * 100);
              const barColor =
                pct >= 75 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500';
              return (
                <div key={p.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{p.label}</span>
                    <span className="font-mono-tabular font-bold text-slate-700">
                      {p.score} / {p.maxScore}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{p.summary}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Pre-Ship Gate Checklist
            </h3>
            <div className="mt-3 space-y-2">
              {report.checklist.map((item) => {
                const badge =
                  item.status === 'pass'
                    ? 'bg-emerald-100 text-emerald-700'
                    : item.status === 'warn'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-700';
                const symbol = item.status === 'pass' ? 'PASS' : item.status === 'warn' ? 'WARN' : 'RISK';
                return (
                  <div
                    key={item.id}
                    className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
                  >
                    <span className={`mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${badge}`}>
                      {symbol}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800">{item.label}</div>
                      <div className="text-[11px] text-slate-500">{item.detail}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Suggested Cross-Team Reviewers
              </h3>
              <span className="text-[11px] text-slate-400">Ranked by graph proximity</span>
            </div>
            {report.reviewers.length === 0 ? (
              <p className="mt-2.5 text-xs text-slate-500">
                No external reviewer mapped yet — link a Confluence ADR or cross-team dependency to surface owners.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {report.reviewers.slice(0, 4).map((rev) => (
                  <div
                    key={rev.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{rev.displayName}</span>
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          {rev.role}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{rev.rationale}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                      {rev.source}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Teamwork Graph API Telemetry */}
      <TwgTelemetryPanel
        traces={report.twgTraces}
        open={telemetryOpen}
        onToggle={() => setTelemetryOpen((o) => !o)}
      />
    </div>
  );
};
