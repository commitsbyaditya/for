// Shared domain types for Forensiq AI.
// A Signal is a normalized observation emitted by any analysis module.
// Alerts are the explainable, human-facing conclusions the agent records.

export type Severity = 'info' | 'low' | 'medium' | 'high';

export type ModuleName = 'forensics' | 'financial' | 'crossSource';

export interface Signal {
  module: ModuleName;
  severity: Severity;
  /** What the document/applicant asserts. */
  claim: string;
  /** What we actually observed. */
  evidence: string;
  /** Where the evidence came from (e.g. "EXIF metadata", "Land Registry"). */
  source: string;
  /** Optional structured payload for charts / drill-down. */
  detail?: Record<string, unknown>;
}

export interface Alert {
  title: string;
  reasoning: string;
  supporting: string[];
  severity: Severity;
  /** Sources that back this alert (provenance for explainability). */
  provenance: string[];
}

export type EntityType = 'owner' | 'property' | 'valuation' | 'transactions';

export interface GraphNode {
  id: string;
  type: EntityType;
  label: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: string;
  /** True when independent sources disagree along this edge. */
  conflict: boolean;
}

export interface ConsistencyGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export type Decision = 'approve' | 'review' | 'escalate';

export interface RiskReport {
  score: number; // 0-100, higher = riskier
  decision: Decision;
  summary: string;
  alerts: Alert[];
  contradictions: string[];
  graph: ConsistencyGraph;
}

// ---- Forensic evidence surfaced to the UI ----
export interface ForensicEvidence {
  docId: string;
  metadata: Record<string, string>;
  metadataFlags: string[];
  elaImageBase64?: string; // amplified Error-Level-Analysis image
  originalImageBase64?: string;
  ocrText: string;
  aiFindings: string[];
}

// ---- Live event stream (SSE) ----
export type StreamEventType =
  | 'status'
  | 'thinking'
  | 'tool_call'
  | 'tool_result'
  | 'signal'
  | 'alert'
  | 'report'
  | 'error'
  | 'done';

export interface StreamEvent {
  type: StreamEventType;
  ts: number;
  payload: unknown;
}

// ---- Extracted claims from a document ----
export interface ExtractedClaims {
  propertyId?: string;
  ownerName?: string;
  propertyType?: string; // e.g. "residential building", "agricultural land"
  areaSqFt?: number;
  declaredValue?: number;
  declaredIncome?: number;
  raw: string;
}
