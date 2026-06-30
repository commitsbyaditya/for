import { useEffect, useRef } from 'react';
import type { LiveLog } from '../types';

const KIND_STYLE: Record<LiveLog['kind'], { label: string; cls: string }> = {
  status: { label: 'STATUS', cls: 'text-slate-400' },
  thinking: { label: 'THINKING', cls: 'text-indigo-300' },
  tool_call: { label: 'TOOL →', cls: 'text-cyan-300' },
  tool_result: { label: 'RESULT', cls: 'text-cyan-200/70' },
  signal: { label: 'SIGNAL', cls: 'text-amber-300' },
  alert: { label: 'ALERT', cls: 'text-red-300' },
};

const SEV_DOT: Record<string, string> = {
  high: 'bg-red-500',
  medium: 'bg-amber-400',
  low: 'bg-yellow-300',
  info: 'bg-slate-500',
};

export default function LiveReasoning({ logs, phase }: { logs: LiveLog[]; phase: 'idle' | 'running' | 'done' }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  return (
    <div className="rounded-xl border border-edge bg-panel/60 p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold">Live agent reasoning</h2>
        {phase === 'running' && (
          <span className="flex items-center gap-1.5 text-xs text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" /> investigating
          </span>
        )}
      </div>

      <div className="scroll-thin h-[420px] overflow-y-auto space-y-2 pr-1 font-mono text-xs leading-relaxed">
        {logs.length === 0 && (
          <p className="text-slate-500">The agent's tool calls, findings and reasoning will stream here in real time.</p>
        )}
        {logs.map((l, i) => {
          const k = KIND_STYLE[l.kind];
          return (
            <div key={i} className="flex gap-2">
              <span className={`shrink-0 w-16 ${k.cls} opacity-80`}>{k.label}</span>
              <span className="text-slate-200 whitespace-pre-wrap break-words">
                {l.severity && (
                  <span className={`inline-block mr-1.5 h-2 w-2 rounded-full align-middle ${SEV_DOT[l.severity]}`} />
                )}
                {l.text}
              </span>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
    </div>
  );
}
