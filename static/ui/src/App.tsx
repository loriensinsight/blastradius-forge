import React, { useCallback, useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import type { BlastRadiusReport, ProjectRadarReport } from './types';
import { IssuePanelView } from './components/IssuePanelView';
import { ProjectRadarView } from './components/ProjectRadarView';

interface ContextInfo {
  moduleType: string;
  issueKey: string | null;
  projectKey: string | null;
  cloudId: string;
  siteUrl: string;
}

export const App: React.FC = () => {
  const [ctx, setCtx] = useState<ContextInfo | null>(null);
  const [issueReport, setIssueReport] = useState<BlastRadiusReport | null>(null);
  const [radarReport, setRadarReport] = useState<ProjectRadarReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const c = (await invoke('getContext')) as ContextInfo;
      setCtx(c);
      if (c.issueKey) {
        const rep = (await invoke('analyzeIssue', {
          issueKey: c.issueKey,
        })) as BlastRadiusReport;
        setIssueReport(rep);
        setRadarReport(null);
      } else if (c.projectKey) {
        const rad = (await invoke('scanProjectRadar', {
          projectKey: c.projectKey,
          persistSnapshot: isRefresh,
        })) as ProjectRadarReport;
        setRadarReport(rad);
        setIssueReport(null);
      } else {
        setError('No Jira issue or project context detected.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load BlastRadius Teamwork Graph data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            Querying Atlassian Teamwork Graph (/graphql/twg)…
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Resolving multi-hop Jira blockers, Confluence runbooks, goals, and contributor ownership.
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
          <div className="font-bold">BlastRadius encountered an issue</div>
          <p className="mt-1 text-xs">{error}</p>
          <button
            type="button"
            onClick={() => loadData(false)}
            className="mt-3 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Retry Query
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-5">
      {issueReport ? (
        <IssuePanelView
          report={issueReport}
          onRefresh={() => loadData(true)}
          refreshing={refreshing}
        />
      ) : radarReport ? (
        <ProjectRadarView
          radar={radarReport}
          onRefresh={() => loadData(true)}
          refreshing={refreshing}
        />
      ) : (
        <div className="p-6 text-xs text-slate-500">
          Ready on {ctx?.siteUrl || 'Atlassian Cloud'}.
        </div>
      )}
    </div>
  );
};
