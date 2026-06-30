import { Router } from 'express';
import { getChannel } from '../services/eventBus.js';
import type { StreamEvent } from '../types.js';

export const streamRouter = Router();

/** Server-Sent Events stream of a case's live analysis events. */
streamRouter.get('/stream/:caseId', (req, res) => {
  const channel = getChannel(req.params.caseId);
  if (!channel) {
    res.status(404).json({ error: 'Unknown case.' });
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders?.();

  const send = (evt: StreamEvent) => {
    res.write(`event: ${evt.type}\n`);
    res.write(`data: ${JSON.stringify(evt)}\n\n`);
  };

  // Replay anything already buffered (the client subscribes just after POST).
  for (const evt of channel.buffer) send(evt);

  if (channel.done) {
    res.end();
    return;
  }

  const onEvent = (evt: StreamEvent) => {
    send(evt);
    if (evt.type === 'done' || evt.type === 'error') {
      channel.emitter.off('event', onEvent);
      res.end();
    }
  };
  channel.emitter.on('event', onEvent);

  // Heartbeat to keep the connection alive through proxies.
  const hb = setInterval(() => res.write(': ping\n\n'), 15000);

  req.on('close', () => {
    clearInterval(hb);
    channel.emitter.off('event', onEvent);
  });
});
