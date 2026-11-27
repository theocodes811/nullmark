import type { DetectedEntity, EntityType } from '../engine/entityTypes';

export interface ComplianceFrameworkHit {
  id: 'GDPR' | 'DPDP' | 'PCI_DSS' | 'SOC2_SECRETS';
  name: string;
  region: string;
  triggered: boolean;
  entityCount: number;
  matchedTypes: EntityType[];
  summary: string;
}

export interface LinkageHotspot {
  locationLabel: string;
  distinctTypes: EntityType[];
  entityCount: number;
}

export interface ComplianceRiskReport {
  blastRadiusScore: number;
  severity: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  frameworks: ComplianceFrameworkHit[];
  linkageHotspots: LinkageHotspot[];
  aiSafetyVerdict: string;
}

const WEIGHT_BY_TYPE: Record<EntityType, number> = {
  SECRET: 28,
  CREDIT_CARD: 22,
  AADHAAR: 20,
  PAN: 18,
  EMAIL: 8,
  PHONE: 8,
  IP_ADDRESS: 5,
};

function countTypes(
  entities: readonly DetectedEntity[],
  types: readonly EntityType[],
): { count: number; matched: EntityType[] } {
  const matchedSet = new Set<EntityType>();
  let count = 0;
  for (const e of entities) {
    if (types.includes(e.type)) {
      count += 1;
      matchedSet.add(e.type);
    }
  }
  return { count, matched: Array.from(matchedSet) };
}

/**
 * Evaluates regulatory compliance exposure (GDPR, DPDP, PCI-DSS, SOC2 Secrets)
 * and quasi-identifier linkage risk across lines or CSV rows.
 */
export function evaluateComplianceRisk(
  entities: readonly DetectedEntity[],
  sourceText?: string,
): ComplianceRiskReport {
  if (entities.length === 0) {
    return {
      blastRadiusScore: 0,
      severity: 'LOW',
      frameworks: [
        { id: 'GDPR', name: 'GDPR (Art. 4)', region: 'EU', triggered: false, entityCount: 0, matchedTypes: [], summary: 'No personal identifiers detected' },
        { id: 'DPDP', name: 'DPDP Act 2023', region: 'India', triggered: false, entityCount: 0, matchedTypes: [], summary: 'No Indian/personal PII detected' },
        { id: 'PCI_DSS', name: 'PCI-DSS', region: 'Global', triggered: false, entityCount: 0, matchedTypes: [], summary: 'No payment card data detected' },
        { id: 'SOC2_SECRETS', name: 'Credential / SOC2', region: 'DevSec', triggered: false, entityCount: 0, matchedTypes: [], summary: 'No API keys or private keys detected' },
      ],
      linkageHotspots: [],
      aiSafetyVerdict: 'Safe for external LLM prompts — zero sensitive entities detected.',
    };
  }

  const gdpr = countTypes(entities, ['EMAIL', 'PHONE', 'IP_ADDRESS']);
  const dpdp = countTypes(entities, ['EMAIL', 'PHONE', 'PAN', 'AADHAAR']);
  const pci = countTypes(entities, ['CREDIT_CARD']);
  const secrets = countTypes(entities, ['SECRET']);

  const frameworks: ComplianceFrameworkHit[] = [
    {
      id: 'GDPR',
      name: 'GDPR (Art. 4)',
      region: 'EU',
      triggered: gdpr.count > 0,
      entityCount: gdpr.count,
      matchedTypes: gdpr.matched,
      summary: gdpr.count > 0 ? `${gdpr.count} direct/online identifier(s) subject to consent & minimization` : 'Clear',
    },
    {
      id: 'DPDP',
      name: 'DPDP Act 2023',
      region: 'India',
      triggered: dpdp.count > 0,
      entityCount: dpdp.count,
      matchedTypes: dpdp.matched,
      summary: dpdp.count > 0 ? `${dpdp.count} personal/national ID field(s) requiring fiduciary protection` : 'Clear',
    },
    {
      id: 'PCI_DSS',
      name: 'PCI-DSS',
      region: 'Global',
      triggered: pci.count > 0,
      entityCount: pci.count,
      matchedTypes: pci.matched,
      summary: pci.count > 0 ? `${pci.count} Luhn-valid PAN/cardholder number(s) in scope` : 'Clear',
    },
    {
      id: 'SOC2_SECRETS',
      name: 'Credential / SOC2',
      region: 'DevSec',
      triggered: secrets.count > 0,
      entityCount: secrets.count,
      matchedTypes: secrets.matched,
      summary: secrets.count > 0 ? `${secrets.count} high-entropy credential(s) — immediate rotation/redaction risk` : 'Clear',
    },
  ];

  // Detect quasi-identifier linkage hotspots (same line or same CSV row)
  const lineStarts: number[] = [0];
  if (sourceText) {
    for (let i = 0; i < sourceText.length; i += 1) {
      if (sourceText.charCodeAt(i) === 10) lineStarts.push(i + 1);
    }
  }

  const findLine = (offset: number): number => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (lineStarts[mid]! <= offset) lo = mid + 1;
      else hi = mid - 1;
    }
    return Math.max(1, hi + 1);
  };

  const buckets = new Map<string, { label: string; types: Set<EntityType>; count: number }>();
  for (const e of entities) {
    const key = e.metadata.cell
      ? `row:${e.metadata.cell.row}`
      : sourceText
        ? `line:${findLine(e.start)}`
        : 'doc:0';
    const label = e.metadata.cell
      ? `CSV Row ${e.metadata.cell.row}`
      : sourceText
        ? `Line ${findLine(e.start)}`
        : 'Document';
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { label, types: new Set<EntityType>(), count: 0 };
      buckets.set(key, bucket);
    }
    bucket.types.add(e.type);
    bucket.count += 1;
  }

  const linkageHotspots: LinkageHotspot[] = [];
  for (const b of buckets.values()) {
    if (b.types.size >= 2) {
      linkageHotspots.push({
        locationLabel: b.label,
        distinctTypes: Array.from(b.types),
        entityCount: b.count,
      });
    }
  }
  linkageHotspots.sort((a, b) => b.distinctTypes.length - a.distinctTypes.length || b.entityCount - a.entityCount);

  // Compute bounded 0-100 blast radius score
  const uniqueTypes = new Set<EntityType>(entities.map((e) => e.type));
  let rawScore = 0;
  for (const t of uniqueTypes) {
    rawScore += WEIGHT_BY_TYPE[t];
  }
  rawScore += Math.min(20, entities.length * 2);
  rawScore += Math.min(18, linkageHotspots.length * 6);
  const blastRadiusScore = Math.min(100, rawScore);

  const severity: ComplianceRiskReport['severity'] =
    blastRadiusScore >= 75 || secrets.count > 0
      ? 'CRITICAL'
      : blastRadiusScore >= 50
        ? 'HIGH'
        : blastRadiusScore >= 25
          ? 'MODERATE'
          : 'LOW';

  const aiSafetyVerdict =
    severity === 'CRITICAL'
      ? 'DO NOT PASTE RAW INTO EXTERNAL LLMs — High-impact credentials or multi-factor PII detected.'
      : severity === 'HIGH'
        ? 'Sanitize with Pseudonymize or Synthetic Shadow mode before sharing with AI models.'
        : 'Moderate PII exposure — apply redaction before external sharing.';

  return {
    blastRadiusScore,
    severity,
    frameworks,
    linkageHotspots: linkageHotspots.slice(0, 5),
    aiSafetyVerdict,
  };
}
