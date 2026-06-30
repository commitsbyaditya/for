import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createChannel } from '../services/eventBus.js';
import { analyzeCase, type CaseInput } from '../agent/orchestrator.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, '..', 'fixtures');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
export const analyzeRouter = Router();

/** Kick off a case from uploaded files. Returns a caseId immediately; the
 *  analysis runs async and streams over /api/stream/:caseId. */
analyzeRouter.post(
  '/analyze',
  upload.fields([
    { name: 'doc', maxCount: 1 },
    { name: 'tx', maxCount: 1 },
  ]),
  (req, res) => {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const docFile = files?.doc?.[0];
    const txFile = files?.tx?.[0];

    if (!docFile && !txFile) {
      return res.status(400).json({ error: 'Upload at least a document or a transaction CSV.' });
    }

    const caseId = randomUUID();
    createChannel(caseId);

    const input: CaseInput = {
      caseId,
      doc: docFile ? { id: docFile.originalname, buffer: docFile.buffer, mime: docFile.mimetype } : undefined,
      tx: txFile ? { id: txFile.originalname, csv: txFile.buffer.toString('utf8') } : undefined,
    };

    res.json({ caseId });
    setImmediate(() => analyzeCase(input).catch((e) => console.error('analyzeCase failed', e)));
  },
);

// Seeded demo cases so judges can run the full flow without uploading files.
const DEMO: Record<string, { doc?: string; tx?: string; mime: string }> = {
  clean: { doc: 'case1_doc.png', tx: 'case1_clean.csv', mime: 'image/png' },
  contradiction: { doc: 'case2_doc.png', tx: 'case2.csv', mime: 'image/png' },
  inflated: { doc: 'case3_doc.png', tx: 'case3_fabricated.csv', mime: 'image/png' },
};

analyzeRouter.post('/demo/:key', (req, res) => {
  const spec = DEMO[req.params.key];
  if (!spec) return res.status(404).json({ error: 'Unknown demo case.' });

  const caseId = randomUUID();
  createChannel(caseId);

  const input: CaseInput = { caseId };
  try {
    if (spec.doc) {
      input.doc = { id: spec.doc, buffer: readFileSync(join(fixtures, spec.doc)), mime: spec.mime };
    }
    if (spec.tx) {
      input.tx = { id: spec.tx, csv: readFileSync(join(fixtures, spec.tx), 'utf8') };
    }
  } catch (e) {
    return res.status(500).json({ error: `Demo fixtures missing: ${(e as Error).message}` });
  }

  res.json({ caseId });
  setImmediate(() => analyzeCase(input).catch((e) => console.error('demo analyzeCase failed', e)));
});
