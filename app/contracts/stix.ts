export interface StixThreatInput {
  id: number;
  title: string;
  description?: string | null;
  threatType: string;
  severity: string;
  sourceIp?: string | null;
  targetIp?: string | null;
  port?: number | null;
  protocol?: string | null;
  status: string;
  confidence?: number | null;
  mlPrediction?: string | null;
  mitreTactic?: string | null;
  mitreTechnique?: string | null;
  createdAt: Date | string;
  updatedAt?: Date | string;
}

export interface StixBundle {
  type: "bundle";
  id: string;
  objects: Array<Record<string, unknown>>;
}

function deterministicUuid(prefix: string, seed: string): string {
  // Produces a deterministic RFC-4122 v4-formatted UUID string from seed
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const full = `${prefix}:${seed}`;
  for (let i = 0; i < full.length; i++) {
    h1 = Math.imul(h1 ^ full.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ full.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  const hex =
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    ((h1 ^ 0xdeadbeef) >>> 0).toString(16).padStart(8, "0") +
    ((h2 ^ 0xcafebabe) >>> 0).toString(16).padStart(8, "0");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function buildStixPattern(threat: StixThreatInput): string {
  const parts: string[] = [];
  if (threat.sourceIp) {
    const clean = threat.sourceIp.split("/")[0]?.trim();
    if (clean?.includes(":")) {
      parts.push(`ipv6-addr:value = '${clean}'`);
    } else if (clean) {
      parts.push(`ipv4-addr:value = '${clean}'`);
    }
  }
  if (threat.port && threat.port > 0) {
    parts.push(`network-traffic:dst_port = ${threat.port}`);
  }
  if (parts.length === 0) {
    const safeTitle = threat.title.replace(/'/g, "\\'");
    parts.push(`x-cti-event:title = '${safeTitle}'`);
  }
  return `[${parts.join(" AND ")}]`;
}

export function buildStixBundle(threat: StixThreatInput): StixBundle {
  const createdIso = new Date(threat.createdAt).toISOString();
  const modifiedIso = threat.updatedAt
    ? new Date(threat.updatedAt).toISOString()
    : createdIso;

  const identityId = `identity--${deterministicUuid("identity", "cti-soc-command")}`;
  const indicatorId = `indicator--${deterministicUuid("indicator", String(threat.id))}`;
  const attackPatternId = `attack-pattern--${deterministicUuid(
    "attack-pattern",
    threat.mitreTechnique || threat.threatType
  )}`;
  const relationshipId = `relationship--${deterministicUuid(
    "rel",
    `${threat.id}:${threat.mitreTechnique || threat.threatType}`
  )}`;

  const identityObj = {
    type: "identity",
    spec_version: "2.1",
    id: identityId,
    created: createdIso,
    modified: modifiedIso,
    name: "CTI SOC Command Center",
    identity_class: "organization",
  };

  const indicatorObj = {
    type: "indicator",
    spec_version: "2.1",
    id: indicatorId,
    created: createdIso,
    modified: modifiedIso,
    created_by_ref: identityId,
    name: threat.title,
    description: threat.description || `${threat.threatType} indicator (${threat.severity})`,
    indicator_types: [threat.mlPrediction === "malicious" ? "malicious-activity" : "anomalous-activity"],
    pattern: buildStixPattern(threat),
    pattern_type: "stix",
    valid_from: createdIso,
    confidence: Math.round((threat.confidence ?? 0.7) * 100),
    labels: [threat.threatType, threat.severity, threat.status],
  };

  const attackPatternObj: Record<string, unknown> = {
    type: "attack-pattern",
    spec_version: "2.1",
    id: attackPatternId,
    created: createdIso,
    modified: modifiedIso,
    created_by_ref: identityId,
    name: threat.mitreTactic
      ? `${threat.mitreTactic}${threat.mitreTechnique ? ` (${threat.mitreTechnique})` : ""}`
      : threat.threatType.replace(/_/g, " "),
    description: `MITRE ATT&CK pattern associated with ${threat.threatType.replace(/_/g, " ")}`,
  };

  if (threat.mitreTechnique) {
    attackPatternObj.external_references = [
      {
        source_name: "mitre-attack",
        external_id: threat.mitreTechnique,
        url: `https://attack.mitre.org/techniques/${threat.mitreTechnique.replace(".", "/")}/`,
      },
    ];
  }

  const relationshipObj = {
    type: "relationship",
    spec_version: "2.1",
    id: relationshipId,
    created: createdIso,
    modified: modifiedIso,
    created_by_ref: identityId,
    relationship_type: "indicates",
    source_ref: indicatorId,
    target_ref: attackPatternId,
  };

  return {
    type: "bundle",
    id: `bundle--${deterministicUuid("bundle", `${threat.id}:${createdIso}`)}`,
    objects: [identityObj, indicatorObj, attackPatternObj, relationshipObj],
  };
}
