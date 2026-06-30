// Client mirror of the server's domain types (kept minimal).
export type Severity = 'info' | 'low' | 'medium' | 'high';

export interface Signal {
  module: 'forensics' | 'financial' | 'crossSource';
  severity: Severity;
  claim: string;
  evidence: string;
  source: string;
  detail?: Record<string, unknown>;
}

export interface Alert {
  title: string;
  reasoning: string;
  supporting: string[];
  severity: Severity;
  provenance: string[];
}

export interface GraphNode {
  id: string;
  type: 'owner' | 'property' | 'valuation' | 'transactions';
  label: string;
}
export interface GraphEdge {
  from: string;
  to: string;
  relation: string;
  conflict: boolean;
}

export interface RiskReport {
  score: number;
  decision: 'approve' | 'review' | 'escalate';
  summary: string;
  alerts: Alert[];
  contradictions: string[];
  graph: { nodes: GraphNode[]; edges: GraphEdge[] };
}

export interface ForensicEvidence {
  docId: string;
  metadata: Record<string, string>;
  metadataFlags: string[];
  elaImageBase64?: string;
  originalImageBase64?: string;
  ocrText: string;
  aiFindings: string[];
}

export interface BenfordPoint {
  digit: number;
  observed: number;
  expected: number;
}

export interface StreamEvent {
  type: string;
  ts: number;
  payload: any;
}

// Aggregated live state the UI renders.
export interface LiveLog {
  kind: 'status' | 'thinking' | 'tool_call' | 'tool_result' | 'signal' | 'alert';
  text: string;
  severity?: Severity;
  ts: number;
}
