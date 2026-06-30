import { useCallback, useRef, useState } from 'react';
import { startDemo, startUpload, subscribe } from './api';
import type { BenfordPoint, ForensicEvidence, LiveLog, RiskReport, Signal, StreamEvent } from './types';
import UploadPanel from './components/UploadPanel';
import LiveReasoning from './components/LiveReasoning';
import RiskDashboard from './components/RiskDashboard';
import ConsistencyGraph from './components/ConsistencyGraph';
import EvidencePanel from './components/EvidencePanel';

type Phase = 'idle' | 'running' | 'done';

export default function App() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [logs, setLogs] = useState<LiveLog[]>([]);
  const [report, setReport] = useState<RiskReport | null>(null);
  const [evidence, setEvidence] = useState<ForensicEvidence | null>(null);
  const [benford, setBenford] = useState<BenfordPoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  const reset = () => {
    setLogs([]);
    setReport(null);
    setEvidence(null);
    setBenford(null);
    setError(null);
  };

  const pushLog = (l: LiveLog) => setLogs((prev) => [...prev, l]);

  const handleEvent = useCallback((e: StreamEvent) => {
    switch (e.type) {
      case 'status':
        pushLog({ kind: 'status', text: String(e.payload), ts: e.ts });
        break;
      case 'thinking':
        // Coalesce streamed thinking deltas into the last thinking log line.
        setLogs((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.kind === 'thinking') {
            const copy = prev.slice(0, -1);
            return [...copy, { ...last, text: last.text + String(e.payload) }];
          }
          return [...prev, { kind: 'thinking', text: String(e.payload), ts: e.ts }];
        });
        break;
      case 'tool_call':
        pushLog({ kind: 'tool_call', text: `${e.payload.name}(${JSON.stringify(e.payload.input ?? {})})`, ts: e.ts });
        break;
      case 'tool_result':
        pushLog({ kind: 'tool_result', text: `${e.payload.name} → ${e.payload.summary ?? 'done'}`, ts: e.ts });
        break;
      case 'signal': {
        const s = e.payload as Signal;
        pushLog({ kind: 'signal', text: `[${s.source}] ${s.evidence}`, severity: s.severity, ts: e.ts });
        break;
      }
      case 'alert':
        pushLog({ kind: 'alert', text: e.payload.title, severity: e.payload.severity, ts: e.ts });
        break;
      case 'evidence':
        setEvidence(e.payload as ForensicEvidence);
        break;
      case 'financial':
        if (e.payload?.benford) setBenford(e.payload.benford as BenfordPoint[]);
        break;
      case 'report':
        setReport(e.payload as RiskReport);
        break;
      case 'error':
        setError(String(e.payload));
        setPhase('done');
        break;
      case 'done':
        setPhase('done');
        break;
    }
  }, []);

  const run = async (starter: () => Promise<string>) => {
    unsubRef.current?.();
    reset();
    setPhase('running');
    try {
      const caseId = await starter();
      unsubRef.current = subscribe(caseId, handleEvent);
    } catch (err) {
      setError((err as Error).message);
      setPhase('idle');
    }
  };

  return (
    <div className="min-h-full">
      <header className="border-b border-edge px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-brand to-indigo-500 grid place-items-center font-black text-white">
            F
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Forensiq AI</h1>
            <p className="text-xs text-slate-400">
              Agentic cross-source document integrity for underwriting · real-time anomaly detection
            </p>
          </div>
        </div>
        <span className="text-xs px-3 py-1 rounded-full bg-edge text-slate-300">claude-opus-4-8</span>
      </header>

      <main className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-5 p-5">
        <div className="space-y-5">
          <UploadPanel
            disabled={phase === 'running'}
            onUpload={(doc, tx) => run(() => startUpload(doc, tx))}
            onDemo={(key) => run(() => startDemo(key))}
          />
          <LiveReasoning logs={logs} phase={phase} />
        </div>

        <div className="space-y-5">
          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-200">{error}</div>
          )}
          {!report && phase !== 'running' && !error && (
            <div className="rounded-xl border border-edge bg-panel/60 p-10 text-center text-slate-400">
              <p className="text-lg font-semibold text-slate-200">No case analyzed yet</p>
              <p className="mt-1 text-sm">
                Upload a property document + transaction statement, or run a seeded demo case on the left.
              </p>
            </div>
          )}
          {report && <RiskDashboard report={report} />}
          {report && <ConsistencyGraph graph={report.graph} />}
          {(evidence || benford) && <EvidencePanel evidence={evidence} benford={benford} />}
        </div>
      </main>
    </div>
  );
}
