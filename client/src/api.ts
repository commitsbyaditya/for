import type { StreamEvent } from './types';

const STREAM_EVENTS = [
  'status',
  'thinking',
  'tool_call',
  'tool_result',
  'signal',
  'alert',
  'evidence',
  'claims',
  'financial',
  'report',
  'error',
  'done',
];

export async function startUpload(doc: File | null, tx: File | null): Promise<string> {
  const fd = new FormData();
  if (doc) fd.append('doc', doc);
  if (tx) fd.append('tx', tx);
  const res = await fetch('/api/analyze', { method: 'POST', body: fd });
  if (!res.ok) throw new Error((await res.json()).error ?? 'Upload failed');
  return (await res.json()).caseId;
}

export async function startDemo(key: 'clean' | 'contradiction' | 'inflated'): Promise<string> {
  const res = await fetch(`/api/demo/${key}`, { method: 'POST' });
  if (!res.ok) throw new Error((await res.json()).error ?? 'Demo failed');
  return (await res.json()).caseId;
}

/** Subscribe to a case's live event stream. Returns an unsubscribe fn. */
export function subscribe(caseId: string, onEvent: (e: StreamEvent) => void): () => void {
  const es = new EventSource(`/api/stream/${caseId}`);
  for (const type of STREAM_EVENTS) {
    es.addEventListener(type, (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as StreamEvent;
        onEvent(parsed);
        if (parsed.type === 'done' || parsed.type === 'error') es.close();
      } catch {
        /* ignore malformed */
      }
    });
  }
  es.onerror = () => es.close();
  return () => es.close();
}
