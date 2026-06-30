import type { GraphEdge, GraphNode } from '../types';

// Fixed layout for the known entity ids; unknown ids fall back to a circle.
const POS: Record<string, { x: number; y: number }> = {
  owner: { x: 90, y: 80 },
  document: { x: 300, y: 70 },
  registry: { x: 520, y: 60 },
  gis: { x: 520, y: 180 },
  valuation: { x: 300, y: 210 },
  transactions: { x: 90, y: 210 },
};

const TYPE_COLOR: Record<GraphNode['type'], string> = {
  owner: '#60a5fa',
  property: '#a78bfa',
  valuation: '#f59e0b',
  transactions: '#34d399',
};

export default function ConsistencyGraph({ graph }: { graph: { nodes: GraphNode[]; edges: GraphEdge[] } }) {
  const W = 620;
  const H = 280;
  const pos = (id: string, i: number) => {
    if (POS[id]) return POS[id];
    const angle = (i / Math.max(graph.nodes.length, 1)) * Math.PI * 2;
    return { x: W / 2 + Math.cos(angle) * 180, y: H / 2 + Math.sin(angle) * 110 };
  };
  const idIndex = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const at = (id: string) => pos(id, idIndex.get(id) ?? 0);

  const hasConflict = graph.edges.some((e) => e.conflict);

  return (
    <div className="rounded-xl border border-edge bg-panel/60 p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold">Consistency knowledge-graph</h2>
        <span className="text-xs text-slate-400">
          {hasConflict ? (
            <span className="text-red-300">red edges = sources disagree</span>
          ) : (
            <span className="text-emerald-300">all sources consistent</span>
          )}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        {graph.edges.map((e, i) => {
          const a = at(e.from);
          const b = at(e.to);
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          return (
            <g key={i}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={e.conflict ? '#f87171' : '#334766'}
                strokeWidth={e.conflict ? 2.5 : 1.5}
                strokeDasharray={e.conflict ? '6 4' : undefined}
              >
                {e.conflict && (
                  <animate attributeName="stroke-dashoffset" from="10" to="0" dur="0.6s" repeatCount="indefinite" />
                )}
              </line>
              <text x={mx} y={my - 4} textAnchor="middle" className="fill-slate-500" fontSize="9">
                {e.relation}
              </text>
            </g>
          );
        })}
        {graph.nodes.map((n) => {
          const p = at(n.id);
          const lines = n.label.split('\n');
          return (
            <g key={n.id}>
              <circle cx={p.x} cy={p.y} r="26" fill="#0b1220" stroke={TYPE_COLOR[n.type]} strokeWidth="2" />
              {lines.map((ln, j) => (
                <text
                  key={j}
                  x={p.x}
                  y={p.y + 3 + (j - (lines.length - 1) / 2) * 11}
                  textAnchor="middle"
                  className="fill-slate-200"
                  fontSize="9"
                  fontWeight={j === 0 ? 600 : 400}
                >
                  {ln.length > 14 ? ln.slice(0, 13) + '…' : ln}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
