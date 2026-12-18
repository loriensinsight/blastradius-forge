import React from 'react';
import type { BlastRadiusTier } from '../types';

interface Props {
  score: number;
  tier: BlastRadiusTier;
  compact?: boolean;
}

export function tierBadgeStyle(tier: BlastRadiusTier): string {
  switch (tier) {
    case 'LOW':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'ELEVATED':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'HIGH':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'CRITICAL':
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
}

function strokeColor(tier: BlastRadiusTier): string {
  switch (tier) {
    case 'LOW':
      return '#10B981';
    case 'ELEVATED':
      return '#F59E0B';
    case 'HIGH':
      return '#F97316';
    case 'CRITICAL':
      return '#E11D48';
  }
}

export const ConfidenceGauge: React.FC<Props> = ({ score, tier, compact = false }) => {
  const size = compact ? 76 : 96;
  const stroke = compact ? 7 : 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, score));
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="flex items-center gap-3">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#E2E8F0"
            strokeWidth={stroke}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={strokeColor(tier)}
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            fill="none"
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`${compact ? 'text-lg' : 'text-2xl'} font-bold tracking-tight text-slate-900 font-mono-tabular`}>
            {pct}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            / 100
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Release Confidence
        </span>
        <span
          className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tierBadgeStyle(
            tier
          )}`}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: strokeColor(tier) }}
          />
          {tier} BLAST RADIUS
        </span>
      </div>
    </div>
  );
};
