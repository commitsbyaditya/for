import type { RiskReport } from '../types';
import AlertCard from './AlertCard';

const DECISION: Record<RiskReport['decision'], { label: string; cls: string; ring: string }> = {
  approve: { label: 'APPROVE', cls: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/40', ring: '#34d399' },
  review: { label: 'MANUAL REVIEW', cls: 'text-amber-300 bg-amber-500/10 border-amber-500/40', ring: '#fbbf24' },
  escalate: { label: 'ESCALATE', cls: 'text-red-300 bg-red-500/10 border-red-500/40', ring: '#f87171' },
};

export default function RiskDashboard({ report }: { report: RiskReport }) {
  const d = DECISION[report.decision];
  const circumference = 2 * Math.PI * 42;
  const dash = (report.score / 100) * circumference;

  return (
    <div className="rounded-xl border border-edge bg-panel/60 p-5">
      {report.decision === 'escalate' && (
        <div className="mb-4 rounded-lg border border-red-500/50 bg-red-500/15 px-4 py-2 text-sm font-semibold text-red-200">
          ⚠ Auto-escalated for manual investigation — high-confidence integrity failure detected.
        </div>
      )}

      <div className="flex items-center gap-6">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r="42" fill="none" stroke="#1e2b45" strokeWidth="10" />
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke={d.ring}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circumference}`}
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <div className="text-center">
              <div className="text-2xl font-black">{report.score}</div>
              <div className="text-[10px] text-slate-400">RISK</div>
            </div>
          </div>
        </div>

        <div className="flex-1">
          <span className={`inline-block rounded-md border px-3 py-1 text-sm font-bold ${d.cls}`}>{d.label}</span>
          <p className="mt-2 text-sm text-slate-300">{report.summary}</p>
        </div>
      </div>

      <div className="mt-5">
        <h3 className="mb-2 text-sm font-semibold text-slate-200">
          Explainable alerts <span className="text-slate-500">({report.alerts.length})</span>
        </h3>
        {report.alerts.length === 0 && <p className="text-sm text-slate-400">No risk alerts — application is internally consistent.</p>}
        <div className="space-y-2">
          {report.alerts.map((a, i) => (
            <AlertCard key={i} alert={a} />
          ))}
        </div>
      </div>
    </div>
  );
}
