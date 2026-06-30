import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { ExtractedClaims, Signal } from '../types.js';

/**
 * Cross-Source Verification — SIMULATED (seeded fixtures).
 *
 * Real government registries, GIS and satellite imagery are not accessible in a
 * hackathon, so they are simulated with seeded records keyed by property ID.
 * The interface (lookupRegistry / lookupGis / lookupOwnership) is intentionally
 * shaped like a real API client so it can be swapped for live integrations.
 */

const here = dirname(fileURLToPath(import.meta.url));
const load = (f: string) => JSON.parse(readFileSync(join(here, '..', 'fixtures', f), 'utf8'));

const REGISTRY: Record<string, any> = load('registry.json');
const GIS: Record<string, any> = load('gis.json');
const OWNERSHIP: Record<string, any> = load('ownership.json');

export function lookupRegistry(propertyId: string) {
  return REGISTRY[propertyId] ?? null;
}
export function lookupGis(propertyId: string) {
  return GIS[propertyId] ?? null;
}
export function lookupOwnership(propertyId: string) {
  return OWNERSHIP[propertyId] ?? null;
}

function normName(s?: string) {
  return (s ?? '').toLowerCase().replace(/[^a-z ]/g, '').trim();
}

/**
 * Extract underwriting claims from OCR text using labelled-field heuristics.
 * Demo documents use clear labels ("Owner:", "Property ID:", etc.). Returns
 * whatever could be parsed; missing fields are simply omitted.
 */
export function extractClaims(ocrText: string): ExtractedClaims {
  const text = ocrText.replace(/\r/g, '');
  const grab = (re: RegExp) => {
    const m = text.match(re);
    return m ? m[1].trim() : undefined;
  };
  const num = (s?: string) => {
    if (!s) return undefined;
    const n = Number(s.replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) ? n : undefined;
  };

  return {
    propertyId: grab(/Property\s*(?:ID|No\.?|Number)\s*[:\-]?\s*([A-Z]{2,}-?\d{3,})/i),
    ownerName: grab(/Owner(?:\s*Name)?\s*[:\-]?\s*([A-Za-z][A-Za-z .]{2,40})/i),
    propertyType: grab(/(?:Property\s*Type|Type\s*of\s*Property|Land\s*Use)\s*[:\-]?\s*([A-Za-z ]{3,40})/i),
    areaSqFt: num(grab(/Area\s*[:\-]?\s*([\d,]+)\s*(?:sq\.?\s*ft|sqft)/i)),
    declaredValue: num(grab(/(?:Declared\s*Value|Valuation|Market\s*Value|Value)\s*[:\-]?\s*(?:Rs\.?|INR|₹)?\s*([\d,]+)/i)),
    declaredIncome: num(grab(/(?:Annual\s*Income|Declared\s*Income|Income)\s*[:\-]?\s*(?:Rs\.?|INR|₹)?\s*([\d,]+)/i)),
    raw: ocrText.slice(0, 1500),
  };
}

export interface CrossSourceResult {
  signals: Signal[];
  registry: any;
  gis: any;
  ownership: any;
}

export function verifyClaims(claims: ExtractedClaims): CrossSourceResult {
  const signals: Signal[] = [];
  const pid = claims.propertyId;

  if (!pid) {
    signals.push({
      module: 'crossSource',
      severity: 'low',
      claim: 'Document references a registered property.',
      evidence: 'No property identifier could be extracted, so registry/GIS cross-verification could not be performed.',
      source: 'Cross-source verification',
    });
    return { signals, registry: null, gis: null, ownership: null };
  }

  const registry = lookupRegistry(pid);
  const gis = lookupGis(pid);
  const ownership = lookupOwnership(pid);

  if (!registry) {
    signals.push({
      module: 'crossSource',
      severity: 'high',
      claim: `Property ${pid} is a genuine registered property.`,
      evidence: `Property ID ${pid} was not found in the land registry — the property may not exist or the ID is fabricated.`,
      source: 'Land Registry',
    });
    return { signals, registry: null, gis, ownership };
  }

  // --- Owner mismatch ---
  if (claims.ownerName && normName(claims.ownerName) !== normName(registry.registeredOwner)) {
    signals.push({
      module: 'crossSource',
      severity: 'high',
      claim: `Applicant is the owner "${claims.ownerName}".`,
      evidence: `Land registry lists the registered owner of ${pid} as "${registry.registeredOwner}", not "${claims.ownerName}".`,
      source: 'Land Registry',
      detail: { claimed: claims.ownerName, registered: registry.registeredOwner },
    });
  }

  // --- Land-use / property-type mismatch (document vs GIS/satellite) ---
  if (gis) {
    const pt = claims.propertyType ?? '';
    // A claimed *built structure* (building/house/flat) that satellite imagery
    // doesn't see is a contradiction. A "plot"/"land" claim legitimately has none.
    const claimsBuilding = /building|house|villa|apartment|bungalow|flat/i.test(pt) && !/plot|land|site|vacant/i.test(pt);
    if (claimsBuilding && gis.structureDetected === false) {
      signals.push({
        module: 'crossSource',
        severity: 'high',
        claim: `Property is a "${claims.propertyType}".`,
        evidence: `Satellite/GIS imagery (${gis.lastImageryDate}) shows land use "${gis.landUse}" with NO structure detected — the claimed building does not exist on the ground.`,
        source: 'GIS / Satellite',
        detail: { claimedType: claims.propertyType, gisLandUse: gis.landUse, structureDetected: gis.structureDetected },
      });
    }
  }

  // --- Valuation vs registry circle rate ---
  if (claims.declaredValue && registry.circleRateValue) {
    const ratio = claims.declaredValue / registry.circleRateValue;
    if (ratio > 1.8) {
      signals.push({
        module: 'crossSource',
        severity: ratio > 3 ? 'high' : 'medium',
        claim: `Property is valued at ₹${claims.declaredValue.toLocaleString('en-IN')}.`,
        evidence: `Declared valuation is ${ratio.toFixed(
          1,
        )}× the registry circle-rate value of ₹${registry.circleRateValue.toLocaleString(
          'en-IN',
        )} — likely inflated to secure a larger loan.`,
        source: 'Land Registry',
        detail: { declared: claims.declaredValue, circleRate: registry.circleRateValue, ratio: +ratio.toFixed(1) },
      });
    }
  }

  // --- Encumbrance / dispute ---
  if (registry.encumbrance && registry.encumbrance !== 'none') {
    signals.push({
      module: 'crossSource',
      severity: 'medium',
      claim: 'Property is free of encumbrances and can be pledged as collateral.',
      evidence: `Registry records an active encumbrance: "${registry.encumbrance}".`,
      source: 'Land Registry',
    });
  }
  if (ownership?.disputed) {
    signals.push({
      module: 'crossSource',
      severity: 'high',
      claim: 'Ownership is clear and undisputed.',
      evidence: `Ownership records flag this property as disputed: ${ownership.disputeNote ?? 'under litigation'}.`,
      source: 'Ownership records',
    });
  }

  if (!signals.length) {
    signals.push({
      module: 'crossSource',
      severity: 'info',
      claim: `Property ${pid} details as declared.`,
      evidence: 'Owner, land use, valuation and encumbrance are consistent across registry, ownership and GIS records.',
      source: 'Cross-source verification',
    });
  }

  return { signals, registry, gis, ownership };
}
