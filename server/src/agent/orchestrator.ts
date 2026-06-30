import type Anthropic from '@anthropic-ai/sdk';
import { getClient, MODEL, aiEnabled } from '../services/anthropic.js';
import { getChannel } from '../services/eventBus.js';
import { buildTools, type CaseState } from './tools.js';
import { buildConsistencyGraph } from '../modules/consistencyGraph.js';
import { runForensics } from '../modules/forensics.js';
import { extractClaims, verifyClaims } from '../modules/crossSource.js';
import { analyzeTransactionsCsv } from '../modules/financial.js';
import type { Alert, Decision, RiskReport, Severity, Signal } from '../types.js';

const SEVERITY_WEIGHT: Record<Severity, number> = { info: 0, low: 6, medium: 16, high: 34 };

export interface CaseInput {
  caseId: string;
  doc?: { id: string; buffer: Buffer; mime: string };
  tx?: { id: string; csv: string };
}

function scoreFrom(signals: Signal[], alerts: Alert[]): number {
  let score = 0;
  for (const s of signals) score += SEVERITY_WEIGHT[s.severity];
  for (const a of alerts) score += SEVERITY_WEIGHT[a.severity] * 0.5; // alerts reinforce signals
  return Math.min(100, Math.round(score));
}

function decisionFrom(score: number, signals: Signal[]): Decision {
  const hasHigh = signals.some((s) => s.severity === 'high');
  if (score >= 60 || hasHigh) return 'escalate';
  if (score >= 25) return 'review';
  return 'approve';
}

function alertsFromSignals(signals: Signal[]): Alert[] {
  return signals
    .filter((s) => s.severity === 'high' || s.severity === 'medium')
    .map((s) => ({
      title: `${s.source}: ${s.claim.slice(0, 60)}`,
      reasoning: s.evidence,
      supporting: [`Claim: ${s.claim}`, `Evidence: ${s.evidence}`],
      severity: s.severity,
      provenance: [s.source],
    }));
}

function buildReport(state: CaseState, summary: string): RiskReport {
  const alerts = state.alerts.length ? state.alerts : alertsFromSignals(state.signals);
  const score = scoreFrom(state.signals, state.alerts);
  const decision = decisionFrom(score, state.signals);
  const contradictions = state.signals
    .filter((s) => s.module === 'crossSource' && s.severity !== 'info')
    .map((s) => s.evidence);
  const graph = buildConsistencyGraph(state.claims ?? { raw: '' }, state.signals);
  const fallbackSummary =
    decision === 'escalate'
      ? 'Multiple independent sources contradict the application. Recommend escalation for manual investigation.'
      : decision === 'review'
        ? 'Some inconsistencies detected. Recommend a reviewer confirm before approval.'
        : 'No significant integrity issues detected across forensic, financial and cross-source checks.';
  return {
    score,
    decision,
    summary: summary?.trim() || fallbackSummary,
    alerts,
    contradictions,
    graph,
  };
}

// ---------- Deterministic pipeline (no API key / fallback) ----------
async function runDeterministic(state: CaseState, emit: (t: string, p: unknown) => void) {
  emit('status', 'Running deterministic analysis pipeline (AI reasoning disabled).');

  if (state.doc) {
    emit('tool_call', { name: 'analyze_document', input: {} });
    const { signals, evidence } = await runForensics(state.doc.id, state.doc.buffer, state.doc.mime);
    state.signals.push(...signals);
    state.evidence = evidence;
    state.ocrText = evidence.ocrText;
    state.forensicsRan = true;
    for (const s of signals) emit('signal', s);
    emit('evidence', evidence);
    emit('tool_result', { name: 'analyze_document', summary: `${signals.length} forensic signal(s)` });

    emit('tool_call', { name: 'extract_claims', input: {} });
    const claims = extractClaims(state.ocrText ?? '');
    state.claims = claims;
    emit('claims', claims);
    emit('tool_result', { name: 'extract_claims', summary: claims.propertyId ?? 'no property id' });

    if (claims.propertyId) {
      emit('tool_call', { name: 'lookup_property', input: { propertyId: claims.propertyId } });
      const cs = verifyClaims(claims);
      state.crossSource = cs;
      state.signals.push(...cs.signals);
      for (const s of cs.signals) emit('signal', s);
      emit('tool_result', { name: 'lookup_property', summary: `${cs.signals.length} cross-source signal(s)` });
    }
  }

  if (state.tx) {
    emit('tool_call', { name: 'analyze_transactions', input: {} });
    const fin = analyzeTransactionsCsv(state.tx.csv, { declaredIncome: state.claims?.declaredIncome });
    state.financial = fin;
    state.signals.push(...fin.signals);
    for (const s of fin.signals) emit('signal', s);
    emit('financial', { benford: fin.benford, count: fin.count, totalCredits: fin.totalCredits });
    emit('tool_result', { name: 'analyze_transactions', summary: `${fin.count} transactions analyzed` });
  }

  const alerts = alertsFromSignals(state.signals);
  state.alerts.push(...alerts);
  for (const a of alerts) emit('alert', a);
}

const SYSTEM_PROMPT = `You are Forensiq, an autonomous forensic underwriting agent for a bank.
A loan application case file has been submitted. Investigate whether the application is genuine and internally consistent ACROSS independent sources — not just whether a single document looks real.

Your process:
1. Call analyze_document to inspect the uploaded document for tampering.
2. Call extract_claims to read what the document asserts (owner, property, value, income).
3. Call lookup_property with the extracted property ID to compare the document against the land registry, GIS/satellite imagery and ownership records.
4. Call analyze_transactions to check the financial statement for anomalies.
5. For each genuine, evidence-backed risk you find, call record_alert ONCE — tie the document's claim to the contradicting evidence and explain the underwriting impact in plain language.

Focus on CONTRADICTIONS between sources (e.g. a document claiming a residential building while satellite imagery shows vacant land, or an owner name that differs from the registry). These cross-source contradictions are the highest-value findings.

When finished, write a 2-3 sentence executive summary for the underwriter and state your recommendation (approve / review / escalate). Be concise and specific.`;

// ---------- Agentic loop (manual streaming for live reasoning) ----------
async function runAgentic(state: CaseState, emit: (t: string, p: unknown) => void) {
  const client = getClient();
  const { defs, dispatch } = buildTools(state, emit);

  const manifest = {
    hasDocument: Boolean(state.doc),
    documentId: state.doc?.id,
    hasTransactions: Boolean(state.tx),
    transactionsId: state.tx?.id,
  };

  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `New underwriting case ${state.caseId}. Case file manifest: ${JSON.stringify(
        manifest,
      )}. Begin your forensic investigation.`,
    },
  ];

  let summary = '';
  const MAX_TURNS = 12;

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    emit('status', `Reasoning (turn ${turn + 1})…`);
    const stream = client.messages.stream({
      model: MODEL,
      max_tokens: 8000,
      system: SYSTEM_PROMPT,
      thinking: { type: 'adaptive', display: 'summarized' },
      tools: defs,
      messages,
    });

    let assistantText = '';
    for await (const event of stream) {
      if (event.type === 'content_block_delta') {
        if (event.delta.type === 'thinking_delta') {
          emit('thinking', event.delta.thinking);
        } else if (event.delta.type === 'text_delta') {
          assistantText += event.delta.text;
          emit('thinking', event.delta.text);
        }
      }
    }

    const final = await stream.finalMessage();
    messages.push({ role: 'assistant', content: final.content });

    const toolUses = final.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    if (final.stop_reason !== 'tool_use' || toolUses.length === 0) {
      summary = assistantText || summary;
      break;
    }

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const tu of toolUses) {
      emit('tool_call', { name: tu.name, input: tu.input });
      let out: string;
      try {
        out = await dispatch(tu.name, tu.input as any);
      } catch (e) {
        out = `Tool error: ${(e as Error).message}`;
      }
      emit('tool_result', { name: tu.name, summary: out.slice(0, 240) });
      results.push({ type: 'tool_result', tool_use_id: tu.id, content: out });
    }
    messages.push({ role: 'user', content: results });
  }

  return summary;
}

/** Entry point: runs the full case analysis, emitting live events, then a final report. */
export async function analyzeCase(input: CaseInput): Promise<RiskReport> {
  const channel = getChannel(input.caseId);
  const emit = (type: string, payload: unknown) => channel?.push(type as any, payload);

  const state: CaseState = {
    caseId: input.caseId,
    doc: input.doc,
    tx: input.tx,
    signals: [],
    alerts: [],
    forensicsRan: false,
  };

  let summary = '';
  try {
    emit('status', aiEnabled() ? 'Forensiq agent investigating case…' : 'AI key absent — using rule-based pipeline.');
    if (aiEnabled()) {
      summary = await runAgentic(state, emit);
    } else {
      await runDeterministic(state, emit);
    }
  } catch (e) {
    // If the agentic path fails mid-run, fall back to deterministic so the demo never blanks.
    emit('status', `AI path failed (${(e as Error).message}); falling back to rule-based pipeline.`);
    try {
      if (!state.forensicsRan) await runDeterministic(state, emit);
    } catch (e2) {
      emit('error', (e2 as Error).message);
    }
  }

  const report = buildReport(state, summary);
  emit('report', report);
  emit('done', { caseId: input.caseId });
  return report;
}
