import type Anthropic from '@anthropic-ai/sdk';
import { runForensics } from '../modules/forensics.js';
import { extractClaims, verifyClaims, lookupRegistry, lookupGis, lookupOwnership } from '../modules/crossSource.js';
import { analyzeTransactionsCsv, type FinancialResult } from '../modules/financial.js';
import type { Alert, ExtractedClaims, ForensicEvidence, Signal } from '../types.js';

type CrossSource = ReturnType<typeof verifyClaims>;

export interface CaseState {
  caseId: string;
  doc?: { id: string; buffer: Buffer; mime: string };
  tx?: { id: string; csv: string };
  signals: Signal[];
  alerts: Alert[];
  evidence?: ForensicEvidence;
  claims?: ExtractedClaims;
  ocrText?: string;
  crossSource?: CrossSource;
  financial?: FinancialResult;
  forensicsRan: boolean;
}

export type Emit = (type: string, payload: unknown) => void;

/** Tool schemas exposed to Claude, plus a dispatcher that mutates case state. */
export function buildTools(state: CaseState, emit: Emit) {
  const defs: Anthropic.Tool[] = [
    {
      name: 'analyze_document',
      description:
        'Run forensic analysis on the uploaded document: metadata inspection, Error-Level Analysis, OCR, and AI vision tamper detection. Returns detected tampering indicators and extracted text. Call this first.',
      input_schema: { type: 'object', properties: {}, required: [] },
    },
    {
      name: 'extract_claims',
      description:
        'Extract the underwriting claims the document asserts (property ID, owner name, property type, area, declared value, declared income) from its text.',
      input_schema: { type: 'object', properties: {}, required: [] },
    },
    {
      name: 'lookup_property',
      description:
        'Look up independent sources for a property ID: land registry (registered owner, circle-rate value, encumbrance), GIS/satellite imagery (actual land use, whether a structure exists), and ownership/dispute records. Use this to verify the document against ground truth.',
      input_schema: {
        type: 'object',
        properties: { propertyId: { type: 'string', description: 'e.g. PROP-2002' } },
        required: ['propertyId'],
      },
    },
    {
      name: 'analyze_transactions',
      description:
        'Run anomaly detection on the applicant’s bank transaction statement (Benford’s Law, statistical outliers, round-number/duplicate clustering, income coherence). Returns detected financial anomalies.',
      input_schema: { type: 'object', properties: {}, required: [] },
    },
    {
      name: 'record_alert',
      description:
        'Record a confirmed, explainable underwriting risk alert. Call once per distinct risk you have evidence for. Tie the document claim to the contradicting evidence and your reasoning.',
      input_schema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short alert title' },
          severity: { type: 'string', enum: ['low', 'medium', 'high'] },
          reasoning: { type: 'string', description: 'Why this is a risk, in plain language for an underwriter' },
          supporting: { type: 'array', items: { type: 'string' }, description: 'Claim vs evidence bullet points' },
          provenance: { type: 'array', items: { type: 'string' }, description: 'Sources backing this alert' },
        },
        required: ['title', 'severity', 'reasoning'],
      },
    },
  ];

  async function dispatch(name: string, input: any): Promise<string> {
    switch (name) {
      case 'analyze_document': {
        if (!state.doc) return 'No document was uploaded for this case.';
        if (!state.forensicsRan) {
          const { signals, evidence } = await runForensics(state.doc.id, state.doc.buffer, state.doc.mime);
          state.signals.push(...signals);
          state.evidence = evidence;
          state.ocrText = evidence.ocrText;
          state.forensicsRan = true;
          for (const s of signals) emit('signal', s);
          emit('evidence', evidence);
        }
        const flags = state.evidence?.metadataFlags ?? [];
        const ai = state.evidence?.aiFindings ?? [];
        return JSON.stringify({
          metadataFlags: flags,
          aiVisionFindings: ai,
          forensicSignals: state.signals.filter((s) => s.module === 'forensics').map((s) => ({ severity: s.severity, evidence: s.evidence })),
          ocrPreview: (state.ocrText ?? '').slice(0, 600),
        });
      }
      case 'extract_claims': {
        if (!state.forensicsRan && state.doc) {
          // Need OCR text first.
          const { signals, evidence } = await runForensics(state.doc.id, state.doc.buffer, state.doc.mime);
          state.signals.push(...signals);
          state.evidence = evidence;
          state.ocrText = evidence.ocrText;
          state.forensicsRan = true;
          for (const s of signals) emit('signal', s);
          emit('evidence', evidence);
        }
        const claims = extractClaims(state.ocrText ?? '');
        state.claims = claims;
        emit('claims', claims);
        return JSON.stringify(claims);
      }
      case 'lookup_property': {
        const pid = String(input?.propertyId ?? '').trim();
        const registry = lookupRegistry(pid);
        const gis = lookupGis(pid);
        const ownership = lookupOwnership(pid);
        // Compute deterministic cross-source signals for the graph + fallback score.
        if (state.claims) {
          const cs = verifyClaims({ ...state.claims, propertyId: pid });
          state.crossSource = cs;
          for (const s of cs.signals) {
            if (!state.signals.includes(s)) state.signals.push(s);
            emit('signal', s);
          }
        }
        return JSON.stringify({ propertyId: pid, registry, gis, ownership });
      }
      case 'analyze_transactions': {
        if (!state.tx) return 'No transaction statement was uploaded for this case.';
        const fin = analyzeTransactionsCsv(state.tx.csv, { declaredIncome: state.claims?.declaredIncome });
        state.financial = fin;
        state.signals.push(...fin.signals);
        for (const s of fin.signals) emit('signal', s);
        emit('financial', { benford: fin.benford, count: fin.count, totalCredits: fin.totalCredits });
        return JSON.stringify({
          transactionsAnalyzed: fin.count,
          anomalies: fin.signals.filter((s) => s.severity !== 'info').map((s) => ({ severity: s.severity, evidence: s.evidence })),
        });
      }
      case 'record_alert': {
        const alert: Alert = {
          title: String(input.title),
          reasoning: String(input.reasoning),
          supporting: Array.isArray(input.supporting) ? input.supporting.map(String) : [],
          severity: (['low', 'medium', 'high'].includes(input.severity) ? input.severity : 'medium') as Alert['severity'],
          provenance: Array.isArray(input.provenance) ? input.provenance.map(String) : [],
        };
        state.alerts.push(alert);
        emit('alert', alert);
        return 'Alert recorded.';
      }
      default:
        return `Unknown tool: ${name}`;
    }
  }

  return { defs, dispatch };
}
