import { EventEmitter } from 'node:events';
import type { StreamEvent, StreamEventType } from '../types.js';

/**
 * Per-case event bus. The orchestrator emits StreamEvents as it works;
 * the SSE route subscribes and forwards them to the browser in real time.
 *
 * Events emitted before a subscriber attaches are buffered so a late
 * EventSource connection still replays the full run (important because the
 * client subscribes a moment after POST /api/analyze returns the caseId).
 */
class CaseChannel {
  readonly emitter = new EventEmitter();
  readonly buffer: StreamEvent[] = [];
  done = false;

  push(type: StreamEventType, payload: unknown) {
    const evt: StreamEvent = { type, ts: Date.now(), payload };
    this.buffer.push(evt);
    if (type === 'done' || type === 'error') this.done = true;
    this.emitter.emit('event', evt);
  }
}

const channels = new Map<string, CaseChannel>();

export function createChannel(caseId: string): CaseChannel {
  const ch = new CaseChannel();
  channels.set(caseId, ch);
  // Clean up finished channels after a grace period.
  setTimeout(() => channels.delete(caseId), 10 * 60 * 1000);
  return ch;
}

export function getChannel(caseId: string): CaseChannel | undefined {
  return channels.get(caseId);
}

/** Convenience emitter bound to a single case. */
export function emitter(caseId: string) {
  return {
    push: (type: StreamEventType, payload: unknown) =>
      getChannel(caseId)?.push(type, payload),
  };
}
