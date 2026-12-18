import React, { useMemo, useState } from 'react';
import { router } from '@forge/bridge';
import type { GraphEdge, GraphNode, NodeKind } from '../types';

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  focusNodeId: string;
  height?: number;
}

type CategoryFilter = 'all' | 'work' | 'docs' | 'goals' | 'dev' | 'people';

interface PositionedNode {
  node: GraphNode;
  x: number;
  y: number;
  isFocus: boolean;
}

const KIND_STYLE: Record<
  NodeKind,
  { fill: string; stroke: string; text: string; tag: string; tagBg: string }
> = {
  blocker: {
    fill: '#FFF1F2',
    stroke: '#E11D48',
    text: '#881337',
    tag: 'BLOCKER',
    tagBg: '#FFE4E6',
  },
  issue: {
    fill: '#EFF6FF',
    stroke: '#2563EB',
    text: '#1E3A8A',
    tag: 'JIRA',
    tagBg: '#DBEAFE',
  },
  confluence: {
    fill: '#F0FDFA',
    stroke: '#0D9488',
    text: '#134E4A',
    tag: 'DOC',
    tagBg: '#CCFBF1',
  },
  goal: {
    fill: '#F5F3FF',
    stroke: '#7C3AED',
    text: '#4C1D95',
    tag: 'GOAL',
    tagBg: '#EDE9FE',
  },
  team: {
    fill: '#F5F3FF',
    stroke: '#6366F1',
    text: '#312E81',
    tag: 'TEAM',
    tagBg: '#E0E7FF',
  },
  dev_artifact: {
    fill: '#FFFBEB',
    stroke: '#D97706',
    text: '#78350F',
    tag: 'DEV',
    tagBg: '#FEF3C7',
  },
  person: {
    fill: '#ECFDF5',
    stroke: '#059669',
    text: '#064E3B',
    tag: 'OWNER',
    tagBg: '#D1FAE5',
  },
};

function matchesFilter(node: GraphNode, filter: CategoryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'work') return node.kind === 'issue' || node.kind === 'blocker';
  if (filter === 'docs') return node.kind === 'confluence';
  if (filter === 'goals') return node.kind === 'goal' || node.kind === 'team';
  if (filter === 'dev') return node.kind === 'dev_artifact';
  if (filter === 'people') return node.kind === 'person';
  return true;
}

function edgeColor(relation: GraphEdge['relation']): string {
  if (relation === 'BLOCKS' || relation === 'BLOCKED_BY') return '#E11D48';
  if (relation === 'DOCUMENTS') return '#0D9488';
  if (relation === 'ALIGNS_GOAL' || relation === 'TEAM') return '#7C3AED';
  if (relation === 'DEPLOYS') return '#D97706';
  if (relation === 'OWNED_BY' || relation === 'CONTRIBUTOR') return '#059669';
  return '#64748B';
}

function openExternalLink(url: string) {
  try {
    router.open(url);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export const BlastGraph: React.FC<Props> = ({
  nodes,
  edges,
  focusNodeId,
  height = 410,
}) => {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(focusNodeId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [copiedAri, setCopiedAri] = useState(false);

  const visibleNodes = useMemo(() => {
    const filtered = nodes.filter(
      (n) => n.id === focusNodeId || matchesFilter(n, filter)
    );
    return filtered.slice(0, 26);
  }, [nodes, focusNodeId, filter]);

  const visibleIdSet = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(
    () => edges.filter((e) => visibleIdSet.has(e.from) && visibleIdSet.has(e.to)),
    [edges, visibleIdSet]
  );

  const width = 760;
  const cx = width / 2;
  const cy = height / 2;

  const positioned = useMemo<PositionedNode[]>(() => {
    const focusNode = visibleNodes.find((n) => n.id === focusNodeId) ?? visibleNodes[0];
    if (!focusNode) return [];

    const others = visibleNodes.filter((n) => n.id !== focusNode.id);
    const directSet = new Set<string>();
    for (const e of visibleEdges) {
      if (e.from === focusNode.id) directSet.add(e.to);
      if (e.to === focusNode.id) directSet.add(e.from);
    }

    const ring1 = others.filter((n) => directSet.has(n.id));
    const ring2 = others.filter((n) => !directSet.has(n.id));

    const out: PositionedNode[] = [
      { node: focusNode, x: cx, y: cy, isFocus: true },
    ];

    const placeRing = (items: GraphNode[], rx: number, ry: number, phaseOffset: number) => {
      const count = items.length;
      items.forEach((item, idx) => {
        const angle = phaseOffset + (2 * Math.PI * idx) / Math.max(1, count);
        out.push({
          node: item,
          x: cx + rx * Math.cos(angle),
          y: cy + ry * Math.sin(angle),
          isFocus: false,
        });
      });
    };

    // Group ring1 by kind so same categories cluster cleanly
    const order: NodeKind[] = ['blocker', 'issue', 'confluence', 'goal', 'team', 'dev_artifact', 'person'];
    ring1.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));

    placeRing(
      ring1,
      ring2.length > 0 ? 195 : 235,
      ring2.length > 0 ? 122 : 145,
      -Math.PI / 2
    );
    if (ring2.length > 0) {
      placeRing(ring2, 315, 175, -Math.PI / 3);
    }

    return out;
  }, [visibleNodes, visibleEdges, focusNodeId, cx, cy]);

  const posMap = useMemo(() => {
    const m = new Map<string, PositionedNode>();
    for (const p of positioned) m.set(p.node.id, p);
    return m;
  }, [positioned]);

  const activeNode =
    nodes.find((n) => n.id === selectedId) ??
    nodes.find((n) => n.id === focusNodeId) ??
    nodes[0];

  const activeHighlightId = hoveredId ?? selectedId;

  const filterButtons: Array<{ id: CategoryFilter; label: string }> = [
    { id: 'all', label: `All (${nodes.length})` },
    { id: 'work', label: 'Work Items' },
    { id: 'docs', label: 'Confluence' },
    { id: 'goals', label: 'Goals & Teams' },
    { id: 'dev', label: 'Dev' },
    { id: 'people', label: 'People' },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  filter === btn.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-slate-500">
            Click any node to inspect ARI &amp; provenance
          </span>
        </div>

        <div
          className="relative w-full"
          style={{
            backgroundImage:
              'radial-gradient(circle, #CBD5E1 1px, transparent 1px)',
            backgroundSize: '18px 18px',
            backgroundColor: '#F8FAFC',
          }}
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto block select-none"
          >
            <defs>
              <marker
                id="arrow-slate"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748B" />
              </marker>
              <marker
                id="arrow-rose"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#E11D48" />
              </marker>
            </defs>

            {/* Concentric radar rings */}
            <ellipse
              cx={cx}
              cy={cy}
              rx={195}
              ry={122}
              fill="none"
              stroke="#E2E8F0"
              strokeDasharray="4 4"
            />
            <ellipse
              cx={cx}
              cy={cy}
              rx={315}
              ry={175}
              fill="none"
              stroke="#E2E8F0"
              strokeDasharray="4 4"
            />

            {/* Edges */}
            {visibleEdges.map((edge, idx) => {
              const from = posMap.get(edge.from);
              const to = posMap.get(edge.to);
              if (!from || !to) return null;
              const isHighlighted =
                activeHighlightId === edge.from || activeHighlightId === edge.to;
              const stroke = edgeColor(edge.relation);
              const midX = (from.x + to.x) / 2;
              const midY = (from.y + to.y) / 2 - 14;
              const d = `M ${from.x} ${from.y} Q ${midX} ${midY} ${to.x} ${to.y}`;
              return (
                <g key={`${edge.from}-${edge.to}-${idx}`} opacity={isHighlighted ? 0.95 : 0.42}>
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isHighlighted ? 2.2 : 1.4}
                    strokeDasharray={edge.relation === 'BLOCKS' ? undefined : '4 3'}
                    markerEnd={
                      edge.relation === 'BLOCKS' ? 'url(#arrow-rose)' : 'url(#arrow-slate)'
                    }
                  />
                  {isHighlighted && (
                    <g transform={`translate(${midX}, ${midY + 4})`}>
                      <rect
                        x={-28}
                        y={-9}
                        width={56}
                        height={15}
                        rx={4}
                        fill="#FFFFFF"
                        stroke={stroke}
                        strokeWidth={0.8}
                      />
                      <text
                        textAnchor="middle"
                        y={2}
                        fontSize={8}
                        fontWeight={600}
                        fill={stroke}
                      >
                        {edge.relation}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Nodes */}
            {positioned.map(({ node, x, y, isFocus }) => {
              const style = KIND_STYLE[node.kind];
              const isSelected = activeNode?.id === node.id;
              const boxW = isFocus ? 132 : 112;
              const boxH = isFocus ? 46 : 38;
              const shortLabel =
                node.label.length > 16 ? `${node.label.slice(0, 15)}…` : node.label;

              return (
                <g
                  key={node.id}
                  transform={`translate(${x}, ${y})`}
                  onClick={() => {
                    setSelectedId(node.id);
                    setCopiedAri(false);
                  }}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className="cursor-pointer"
                >
                  {isFocus && (
                    <rect
                      x={-boxW / 2 - 5}
                      y={-boxH / 2 - 5}
                      width={boxW + 10}
                      height={boxH + 10}
                      rx={14}
                      fill="none"
                      stroke="#6366F1"
                      strokeWidth={1.6}
                      strokeOpacity={0.35}
                    />
                  )}
                  <rect
                    x={-boxW / 2}
                    y={-boxH / 2}
                    width={boxW}
                    height={boxH}
                    rx={10}
                    fill={style.fill}
                    stroke={isSelected ? '#0F172A' : style.stroke}
                    strokeWidth={isSelected ? 2.2 : 1.5}
                  />
                  {/* Kind pill */}
                  <rect
                    x={-boxW / 2 + 6}
                    y={-boxH / 2 + 5}
                    width={style.tag.length * 5.2 + 8}
                    height={12}
                    rx={3}
                    fill={style.tagBg}
                  />
                  <text
                    x={-boxW / 2 + 10}
                    y={-boxH / 2 + 13.5}
                    fontSize={7.5}
                    fontWeight={700}
                    fill={style.text}
                  >
                    {style.tag}
                  </text>

                  {/* Teamwork Graph provenance badge */}
                  {node.source === 'twg' && (
                    <g transform={`translate(${boxW / 2 - 28}, ${-boxH / 2 + 5})`}>
                      <rect width={22} height={12} rx={3} fill="#4F46E5" />
                      <text x={11} y={8.5} textAnchor="middle" fontSize={7} fontWeight={700} fill="#FFFFFF">
                        TWG
                      </text>
                    </g>
                  )}

                  <text
                    x={0}
                    y={isFocus ? 12 : 10}
                    textAnchor="middle"
                    fontSize={isFocus ? 11.5 : 10}
                    fontWeight={700}
                    fill="#0F172A"
                  >
                    {shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Node Inspector Drawer */}
      <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between">
        {activeNode ? (
          <div>
            <div className="flex items-center justify-between gap-2">
              <span
                className="rounded px-2 py-0.5 text-[11px] font-bold uppercase"
                style={{
                  backgroundColor: KIND_STYLE[activeNode.kind].tagBg,
                  color: KIND_STYLE[activeNode.kind].text,
                }}
              >
                {KIND_STYLE[activeNode.kind].tag}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  activeNode.source === 'twg'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {activeNode.source === 'twg'
                  ? 'Teamwork Graph'
                  : activeNode.source === 'confluence'
                  ? 'Confluence REST'
                  : 'Jira REST'}
              </span>
            </div>

            <h4 className="mt-2.5 text-sm font-bold text-slate-900 break-words">
              {activeNode.label}
            </h4>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              {activeNode.subtitle}
            </p>

            <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 border border-slate-200 text-xs">
              <span className="text-slate-500">Status</span>
              <span className="font-semibold text-slate-800">{activeNode.status}</span>
            </div>

            <div className="mt-2.5 rounded-lg bg-slate-50 p-2.5 border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Atlassian ARI
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeNode.ari).catch(() => undefined);
                    setCopiedAri(true);
                  }}
                  className="text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
                >
                  {copiedAri ? 'Copied!' : 'Copy ARI'}
                </button>
              </div>
              <p className="mt-1 break-all font-mono-tabular text-[11px] text-slate-700">
                {activeNode.ari}
              </p>
            </div>

            <div className="mt-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Graph Relationships
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {edges
                  .filter((e) => e.from === activeNode.id || e.to === activeNode.id)
                  .slice(0, 6)
                  .map((e, idx) => {
                    const peerId = e.from === activeNode.id ? e.to : e.from;
                    const peer = nodes.find((n) => n.id === peerId);
                    const dir = e.from === activeNode.id ? '→' : '←';
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded border border-slate-100 bg-slate-50/70 px-2 py-1 text-[11px]"
                      >
                        <span className="font-mono-tabular font-semibold text-slate-600">
                          {e.relation}
                        </span>
                        <span className="truncate text-slate-700 max-w-[140px]">
                          {dir} {peer?.label ?? peerId}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        ) : null}

        {activeNode?.url && (
          <button
            type="button"
            onClick={() => openExternalLink(activeNode.url!)}
            className="mt-4 w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            Open {activeNode.label} in Atlassian ↗
          </button>
        )}
      </div>
    </div>
  );
};
