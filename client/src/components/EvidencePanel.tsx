import { Bar, CartesianGrid, Legend, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BenfordPoint, ForensicEvidence } from '../types';

export default function EvidencePanel({
  evidence,
  benford,
}: {
  evidence: ForensicEvidence | null;
  benford: BenfordPoint[] | null;
}) {
  return (
    <div className="rounded-xl border border-edge bg-panel/60 p-4 space-y-5">
      <h2 className="font-semibold">Evidence</h2>

      {evidence?.originalImageBase64 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-200 mb-2">Error-Level Analysis</h3>
          <div className="grid grid-cols-2 gap-3">
            <figure>
              <img
                src={`data:image/png;base64,${evidence.originalImageBase64}`}
                alt="original"
                className="rounded-lg border border-edge w-full"
              />
              <figcaption className="text-[10px] text-slate-500 mt-1 text-center">Original</figcaption>
            </figure>
            <figure>
              <img
                src={`data:image/png;base64,${evidence.elaImageBase64}`}
                alt="ELA"
                className="rounded-lg border border-edge w-full bg-black"
              />
              <figcaption className="text-[10px] text-slate-500 mt-1 text-center">
                ELA — bright regions = inconsistent compression (possible edits)
              </figcaption>
            </figure>
          </div>
        </div>
      )}

      {evidence && (Object.keys(evidence.metadata).length > 0 || evidence.metadataFlags.length > 0) && (
        <div>
          <h3 className="text-sm font-semibold text-slate-200 mb-2">Document metadata</h3>
          <table className="w-full text-xs">
            <tbody>
              {Object.entries(evidence.metadata).map(([k, v]) => (
                <tr key={k} className="border-b border-edge/50">
                  <td className="py-1 pr-3 text-slate-400">{k}</td>
                  <td className="py-1 text-slate-200">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {evidence.metadataFlags.map((f, i) => (
            <p key={i} className="mt-1 text-xs text-amber-300">⚑ {f}</p>
          ))}
        </div>
      )}

      {evidence?.aiFindings && evidence.aiFindings.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-200 mb-2">AI vision findings</h3>
          <ul className="list-disc pl-5 text-xs text-slate-300 space-y-0.5">
            {evidence.aiFindings.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      {benford && benford.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-200 mb-2">
            Benford's Law — leading digit distribution
          </h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={benford} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="#1e2b45" vertical={false} />
                <XAxis dataKey="digit" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{ background: '#0b1220', border: '1px solid #1e2b45', borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="observed" name="Observed" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                <Line dataKey="expected" name="Benford expected" stroke="#f59e0b" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {evidence?.ocrText && (
        <details className="text-xs">
          <summary className="cursor-pointer text-slate-400">Extracted document text (OCR)</summary>
          <pre className="mt-2 whitespace-pre-wrap text-slate-300 bg-ink/60 rounded p-2 max-h-40 overflow-auto scroll-thin">
            {evidence.ocrText}
          </pre>
        </details>
      )}
    </div>
  );
}
