import type { Alert } from '../types';

const SEV: Record<Alert['severity'], string> = {
  high: 'border-red-500/50 bg-red-500/10',
  medium: 'border-amber-500/50 bg-amber-500/10',
  low: 'border-yellow-500/40 bg-yellow-500/5',
  info: 'border-edge bg-ink/40',
};
const BADGE: Record<Alert['severity'], string> = {
  high: 'bg-red-500 text-white',
  medium: 'bg-amber-400 text-black',
  low: 'bg-yellow-300 text-black',
  info: 'bg-slate-600 text-white',
};

export default function AlertCard({ alert }: { alert: Alert }) {
  return (
    <div className={`rounded-lg border p-3 ${SEV[alert.severity]}`}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold text-slate-100 text-sm">{alert.title}</h4>
        <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${BADGE[alert.severity]}`}>
          {alert.severity}
        </span>
      </div>
      <p className="mt-1.5 text-sm text-slate-300">{alert.reasoning}</p>
      {alert.supporting.length > 0 && (
        <ul className="mt-2 space-y-1">
          {alert.supporting.map((s, i) => (
            <li key={i} className="text-xs text-slate-400 pl-3 border-l-2 border-edge">
              {s}
            </li>
          ))}
        </ul>
      )}
      {alert.provenance.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {alert.provenance.map((p, i) => (
            <span key={i} className="rounded bg-edge px-2 py-0.5 text-[10px] text-slate-300">
              {p}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
