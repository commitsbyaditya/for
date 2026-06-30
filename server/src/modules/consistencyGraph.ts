import type { ConsistencyGraph, GraphEdge, GraphNode, Signal, ExtractedClaims } from '../types.js';

/**
 * Build the Consistency Knowledge-Graph: entities (owner / property /
 * valuation / transactions) connected by edges. An edge is marked
 * `conflict: true` when independent sources disagree along it — these light
 * up red in the UI and are the visual heart of the demo.
 */
export function buildConsistencyGraph(
  claims: ExtractedClaims,
  signals: Signal[],
): ConsistencyGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const add = (n: GraphNode) => {
    if (!nodes.find((x) => x.id === n.id)) nodes.push(n);
  };

  const propLabel = claims.propertyId ?? 'Property';
  add({ id: 'document', type: 'property', label: `Document\n${propLabel}` });
  add({ id: 'owner', type: 'owner', label: claims.ownerName ?? 'Applicant' });
  add({ id: 'registry', type: 'property', label: 'Land Registry' });
  add({ id: 'gis', type: 'property', label: 'GIS / Satellite' });
  add({ id: 'valuation', type: 'valuation', label: claims.declaredValue ? `₹${claims.declaredValue.toLocaleString('en-IN')}` : 'Valuation' });
  add({ id: 'transactions', type: 'transactions', label: 'Bank Transactions' });

  const has = (pred: (s: Signal) => boolean) => signals.some(pred);

  const ownerConflict = has((s) => s.source === 'Land Registry' && /registered owner/i.test(s.evidence) && s.severity !== 'info');
  const gisConflict = has((s) => s.source === 'GIS / Satellite' && s.severity !== 'info');
  const valConflict = has((s) => /circle-rate|inflated/i.test(s.evidence) && s.severity !== 'info');
  const txConflict = has((s) => s.module === 'financial' && (s.severity === 'high' || s.severity === 'medium'));
  const forensicConflict = has((s) => s.module === 'forensics' && (s.severity === 'high' || s.severity === 'medium'));

  edges.push({ from: 'owner', to: 'document', relation: 'claims ownership of', conflict: false });
  edges.push({ from: 'document', to: 'registry', relation: 'verified against', conflict: ownerConflict });
  edges.push({ from: 'document', to: 'gis', relation: 'ground-truth check', conflict: gisConflict });
  edges.push({ from: 'document', to: 'valuation', relation: 'declares', conflict: forensicConflict });
  edges.push({ from: 'valuation', to: 'registry', relation: 'vs circle rate', conflict: valConflict });
  edges.push({ from: 'owner', to: 'transactions', relation: 'income evidenced by', conflict: txConflict });

  return { nodes, edges };
}
