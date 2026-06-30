import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { analyzeRouter } from './routes/analyze.js';
import { streamRouter } from './routes/stream.js';
import { aiEnabled } from './services/anthropic.js';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ai: aiEnabled(), model: 'claude-opus-4-8' });
});

app.use('/api', analyzeRouter);
app.use('/api', streamRouter);

const PORT = Number(process.env.PORT ?? 3001);
app.listen(PORT, () => {
  console.log(`\n  Forensiq API → http://localhost:${PORT}`);
  console.log(`  AI reasoning: ${aiEnabled() ? 'ENABLED (claude-opus-4-8)' : 'DISABLED (rule-based fallback)'}\n`);
});
