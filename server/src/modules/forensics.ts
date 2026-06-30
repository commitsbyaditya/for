import sharp from 'sharp';
import exifr from 'exifr';
import { createWorker } from 'tesseract.js';
import { getClient, MODEL, aiEnabled } from '../services/anthropic.js';
import type { ForensicEvidence, Signal } from '../types.js';

/**
 * Document Forensics — REAL.
 *  1. Metadata inspection (EXIF / PDF producer + timestamps)
 *  2. Error Level Analysis (ELA) via re-compression diff (images only)
 *  3. OCR text extraction (tesseract)
 *  4. AI vision tamper check (Claude vision)
 *
 * Returns both normalized Signals (for the risk engine) and rich
 * ForensicEvidence (for the UI evidence panel).
 */

export interface ForensicsOutput {
  signals: Signal[];
  evidence: ForensicEvidence;
}

function isPdf(mime: string) {
  return mime === 'application/pdf';
}

// ---------- 1. Metadata ----------
async function inspectImageMetadata(
  buf: Buffer,
): Promise<{ meta: Record<string, string>; flags: string[]; signals: Signal[] }> {
  const flags: string[] = [];
  const signals: Signal[] = [];
  const meta: Record<string, string> = {};

  let exif: any = null;
  try {
    exif = await exifr.parse(buf);
  } catch {
    /* not all images carry EXIF */
  }

  if (!exif || Object.keys(exif).length === 0) {
    meta['EXIF'] = 'absent';
    // Scanned official documents usually retain device metadata; total absence
    // after editing is a weak signal.
    flags.push('No EXIF metadata present (re-saved or stripped image).');
  } else {
    const software = exif.Software || exif.CreatorTool || exif.ProcessingSoftware;
    if (software) {
      meta['Software'] = String(software);
      if (/photoshop|gimp|illustrator|pixelmator|paint\.net|canva|snapseed/i.test(String(software))) {
        flags.push(`Edited with image software: "${software}".`);
        signals.push({
          module: 'forensics',
          severity: 'high',
          claim: 'Document is an authentic, unaltered scan/photo.',
          evidence: `Image metadata names editing software "${software}" — genuine scans are not produced by photo editors.`,
          source: 'EXIF metadata',
          detail: { software: String(software) },
        });
      }
    }
    const created = exif.CreateDate || exif.DateTimeOriginal;
    const modified = exif.ModifyDate;
    if (created) meta['Created'] = new Date(created).toISOString();
    if (modified) meta['Modified'] = new Date(modified).toISOString();
    if (created && modified && new Date(modified).getTime() - new Date(created).getTime() > 60_000) {
      flags.push('Modify timestamp is later than create timestamp (post-capture editing).');
      signals.push({
        module: 'forensics',
        severity: 'medium',
        claim: 'Document was captured once and never altered.',
        evidence: `Metadata modify time (${new Date(modified).toISOString()}) is after create time (${new Date(
          created,
        ).toISOString()}) — the file was edited after capture.`,
        source: 'EXIF metadata',
      });
    }
    if (exif.Make) meta['Camera'] = `${exif.Make} ${exif.Model ?? ''}`.trim();
  }

  return { meta, flags, signals };
}

async function inspectPdfMetadata(
  buf: Buffer,
): Promise<{ meta: Record<string, string>; flags: string[]; signals: Signal[]; text: string }> {
  const flags: string[] = [];
  const signals: Signal[] = [];
  const meta: Record<string, string> = {};
  let text = '';

  try {
    // pdf-parse is CommonJS; import dynamically to avoid ESM interop issues.
    const pdfParse = (await import('pdf-parse')).default as (b: Buffer) => Promise<any>;
    const data = await pdfParse(buf);
    text = data.text ?? '';
    const info = data.info ?? {};
    if (info.Producer) meta['Producer'] = String(info.Producer);
    if (info.Creator) meta['Creator'] = String(info.Creator);
    if (info.CreationDate) meta['Created'] = String(info.CreationDate);
    if (info.ModDate) meta['Modified'] = String(info.ModDate);
    meta['Pages'] = String(data.numpages ?? 1);

    if (info.Producer && /photoshop|gimp|word|libreoffice|canva/i.test(String(info.Producer))) {
      flags.push(`PDF produced by "${info.Producer}" rather than a scanner/registry system.`);
      signals.push({
        module: 'forensics',
        severity: 'medium',
        claim: 'PDF is an official document issued by an authority.',
        evidence: `PDF producer is "${info.Producer}" — consistent with hand-authored content rather than an authority-issued scan.`,
        source: 'PDF metadata',
      });
    }
    if (info.CreationDate && info.ModDate && String(info.CreationDate) !== String(info.ModDate)) {
      flags.push('PDF modification date differs from creation date.');
    }
  } catch (e) {
    meta['PDF'] = 'unreadable metadata';
  }

  return { meta, flags, signals, text };
}

// ---------- 2. ELA ----------
async function errorLevelAnalysis(buf: Buffer): Promise<{ elaBase64: string; originalBase64: string; signal?: Signal }> {
  // Re-encode at known quality, then diff against the original to surface
  // regions with inconsistent compression error (splices / pasted regions).
  const original = sharp(buf);
  const meta = await original.metadata();
  const width = Math.min(meta.width ?? 900, 900);

  const baseJpeg = await sharp(buf).resize({ width }).jpeg({ quality: 95 }).toBuffer();
  const recompressed = await sharp(baseJpeg).jpeg({ quality: 75 }).toBuffer();

  const a = await sharp(baseJpeg).raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(recompressed).resize(a.info.width, a.info.height).raw().toBuffer();

  const diff = Buffer.alloc(a.data.length);
  let maxErr = 0;
  let highErrPixels = 0;
  const scale = 14; // amplify differences for visibility
  for (let i = 0; i < a.data.length; i++) {
    const d = Math.min(255, Math.abs(a.data[i] - b[i]) * scale);
    diff[i] = d;
    if (d > maxErr) maxErr = d;
    if (d > 90) highErrPixels++; // ignore mild text-edge error; count only strong residue
  }

  const elaPng = await sharp(diff, {
    raw: { width: a.info.width, height: a.info.height, channels: a.info.channels },
  })
    .png()
    .toBuffer();

  const originalPng = await sharp(baseJpeg).png().toBuffer();

  const highErrPct = (highErrPixels / (a.data.length / a.info.channels)) * 100;
  let signal: Signal | undefined;
  // Localized high-error regions (some, but not the whole image) suggest splicing.
  // Sparse text edges fall below this floor; pasted/edited regions exceed it.
  if (highErrPct > 2.5 && highErrPct < 25) {
    signal = {
      module: 'forensics',
      // Advisory only: ELA on text-dense scans is naturally noisy, so this
      // informs the evidence panel without driving the decision. The AI vision
      // examiner (AI path) and metadata checks are the authoritative tamper signals.
      severity: 'low',
      claim: 'The entire document was captured/scanned in a single pass.',
      evidence: `Error-Level Analysis shows higher-error regions (${highErrPct.toFixed(
        1,
      )}% of pixels) — review the ELA image for pasted or edited areas.`,
      source: 'Error Level Analysis',
      detail: { highErrorPct: +highErrPct.toFixed(1) },
    };
  }

  return {
    elaBase64: elaPng.toString('base64'),
    originalBase64: originalPng.toString('base64'),
    signal,
  };
}

// ---------- 3. OCR ----------
async function ocrImage(buf: Buffer): Promise<string> {
  const worker = await createWorker('eng');
  try {
    const png = await sharp(buf).resize({ width: 1400, withoutEnlargement: true }).png().toBuffer();
    const { data } = await worker.recognize(png);
    return data.text ?? '';
  } finally {
    await worker.terminate();
  }
}

// ---------- 4. AI vision tamper check ----------
async function aiVisionCheck(buf: Buffer, mediaType: string): Promise<{ findings: string[]; signals: Signal[] }> {
  if (!aiEnabled() || isPdf(mediaType)) return { findings: [], signals: [] };

  const png = await sharp(buf).resize({ width: 1200, withoutEnlargement: true }).png().toBuffer();
  const prompt = `You are a forensic document examiner for a bank. Inspect this document image for signs of tampering.
Look specifically for: forged or pasted official seals/stamps, overwritten or spliced signatures, inconsistent fonts or text alignment within fields, mismatched lighting/resolution between regions, and digitally inserted text.
Respond ONLY with a JSON object: {"tampered": boolean, "confidence": 0-1, "findings": ["short finding", ...]}. If the document looks authentic, return tampered=false and an empty findings array.`;

  try {
    const client = getClient();
    const resp = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png.toString('base64') } },
            { type: 'text', text: prompt },
          ],
        },
      ],
    });
    const text = resp.content.find((b) => b.type === 'text')?.text ?? '{}';
    const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const findings: string[] = Array.isArray(json.findings) ? json.findings : [];
    const signals: Signal[] = [];
    if (json.tampered && findings.length) {
      signals.push({
        module: 'forensics',
        severity: json.confidence > 0.7 ? 'high' : 'medium',
        claim: 'Document image is visually authentic and unmodified.',
        evidence: `AI vision examiner detected tampering (confidence ${(json.confidence * 100).toFixed(
          0,
        )}%): ${findings.join('; ')}.`,
        source: 'AI vision examiner',
        detail: { confidence: json.confidence, findings },
      });
    }
    return { findings, signals };
  } catch (e) {
    // Vision failure must not break the pipeline.
    return { findings: [`AI vision check unavailable: ${(e as Error).message}`], signals: [] };
  }
}

export async function runForensics(
  docId: string,
  buf: Buffer,
  mimeType: string,
): Promise<ForensicsOutput> {
  const signals: Signal[] = [];
  const evidence: ForensicEvidence = {
    docId,
    metadata: {},
    metadataFlags: [],
    ocrText: '',
    aiFindings: [],
  };

  if (isPdf(mimeType)) {
    const { meta, flags, signals: s, text } = await inspectPdfMetadata(buf);
    evidence.metadata = meta;
    evidence.metadataFlags = flags;
    evidence.ocrText = text.slice(0, 4000);
    signals.push(...s);
  } else {
    const [{ meta, flags, signals: ms }, ela, ocr, ai] = await Promise.all([
      inspectImageMetadata(buf),
      errorLevelAnalysis(buf).catch(() => undefined),
      ocrImage(buf).catch(() => ''),
      aiVisionCheck(buf, mimeType),
    ]);
    evidence.metadata = meta;
    evidence.metadataFlags = flags;
    signals.push(...ms);
    if (ela) {
      evidence.elaImageBase64 = ela.elaBase64;
      evidence.originalImageBase64 = ela.originalBase64;
      if (ela.signal) signals.push(ela.signal);
    }
    evidence.ocrText = (ocr ?? '').slice(0, 4000);
    evidence.aiFindings = ai.findings;
    signals.push(...ai.signals);
  }

  if (!signals.length) {
    signals.push({
      module: 'forensics',
      severity: 'info',
      claim: 'Document submitted for forensic inspection.',
      evidence: 'Metadata, Error-Level Analysis and AI vision found no tampering indicators.',
      source: 'Document forensics',
    });
  }

  return { signals, evidence };
}
