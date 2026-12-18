import React from 'react';
import type { TwgQueryTrace } from '../types';

interface Props {
  traces: TwgQueryTrace[];
  open: boolean;
  onToggle: () => void;
}

export const TwgTelemetryPanel: React.FC<Props> = ({ traces, open, onToggle }) => {
  const okCount = traces.filter((t) => t.status === 'ok').length;
  const errCount = traces.filter((t) => t.status === 'error').length;
  const avgLatency =
    traces.length > 0
      ? Math.round(traces.reduce((acc, t) => acc + t.latencyMs, 0) / traces.length)
      : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left transition hover:bg-slate-50"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-200">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
            Teamwork Graph /graphql/twg
          </span>
          <span className="text-xs text-slate-600 font-mono-tabular">
            {traces.length} queries · {okCount} hydrated · avg {avgLatency}ms
            {errCount > 0 ? ` · ${errCount} schema notice` : ''}
          </span>
        </div>
        <span className="text-xs font-medium text-indigo-600">
          {open ? 'Hide query telemetry ▲' : 'Inspect TWG telemetry ▼'}
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-3">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {traces.map((trace, idx) => {
              const badge =
                trace.status === 'ok'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : trace.status === 'empty'
                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200';
              return (
                <div
                  key={`${trace.name}-${idx}`}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular font-semibold text-slate-800">
                        {trace.name}
                      </span>
                      <span className={`rounded border px-1.5 py-0.2 text-[10px] font-semibold uppercase ${badge}`}>
                        {trace.status}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500" title={trace.detail}>
                      {trace.detail}
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-mono-tabular text-[11px] text-slate-500">
                    <div>{trace.latencyMs} ms</div>
                    <div>{trace.nodeCount} nodes</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
