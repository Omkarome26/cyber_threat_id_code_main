import { isPrivateIp, isValidIpOrCidr } from "@contracts/validation";

export type ThreatTypeValue =
  | "ddos"
  | "malware"
  | "phishing"
  | "unauthorized_access"
  | "ransomware"
  | "sql_injection"
  | "xss"
  | "data_exfiltration"
  | "botnet"
  | "insider_threat";

export type HeuristicClassification = "malicious" | "suspicious" | "benign";

export interface HeuristicInput {
  title?: string;
  description?: string;
  threatType?: ThreatTypeValue;
  sourceIp?: string;
  targetIp?: string;
  port?: number;
  protocol?: string;
}

export interface HeuristicResult {
  score: number; // 0 - 100
  confidence: number; // 0.0 - 1.0
  classification: HeuristicClassification;
  suggestedSeverity: "critical" | "high" | "medium" | "low";
  mitreTactic: string;
  mitreTechnique: string;
  signals: string[];
  engine: "heuristic-v1";
}

const THREAT_TYPE_BASELINES: Record<
  ThreatTypeValue,
  { weight: number; tactic: string; technique: string; label: string }
> = {
  ransomware: { weight: 46, tactic: "Impact", technique: "T1486", label: "Data Encrypted for Impact" },
  data_exfiltration: { weight: 42, tactic: "Exfiltration", technique: "T1041", label: "Exfiltration Over C2 Channel" },
  ddos: { weight: 40, tactic: "Impact", technique: "T1498", label: "Network Denial of Service" },
  malware: { weight: 36, tactic: "Command and Control", technique: "T1071.001", label: "Application Layer Protocol" },
  sql_injection: { weight: 35, tactic: "Initial Access", technique: "T1190", label: "Exploit Public-Facing Application" },
  unauthorized_access: { weight: 32, tactic: "Credential Access", technique: "T1110", label: "Brute Force / Unauthorized Access" },
  botnet: { weight: 32, tactic: "Command and Control", technique: "T1071.004", label: "Botnet Command Channel" },
  insider_threat: { weight: 30, tactic: "Collection", technique: "T1078", label: "Valid Accounts Misuse" },
  phishing: { weight: 28, tactic: "Initial Access", technique: "T1566.002", label: "Spearphishing Link / Payload" },
  xss: { weight: 24, tactic: "Initial Access", technique: "T1189", label: "Drive-by Compromise / XSS" },
};

const HIGH_RISK_PORTS: Record<number, { weight: number; label: string }> = {
  22: { weight: 14, label: "SSH (port 22) targeted" },
  23: { weight: 20, label: "Cleartext Telnet (port 23) activity" },
  25: { weight: 10, label: "SMTP mail relay (port 25)" },
  53: { weight: 12, label: "DNS (port 53) potential tunneling/amplification" },
  445: { weight: 22, label: "SMB (port 445) lateral movement / ransomware vector" },
  1433: { weight: 18, label: "MSSQL (port 1433) database exposure" },
  3306: { weight: 18, label: "MySQL (port 3306) database exposure" },
  3389: { weight: 20, label: "RDP (port 3389) remote access vector" },
  4444: { weight: 26, label: "Known reverse-shell listener port 4444" },
  5555: { weight: 22, label: "Suspicious non-standard control port 5555" },
  6667: { weight: 22, label: "IRC C2 / botnet port 6667" },
  8080: { weight: 10, label: "Alt-HTTP proxy/admin port 8080" },
};

const KEYWORD_RULES: Array<{
  pattern: RegExp;
  weight: number;
  signal: string;
  tactic?: string;
  technique?: string;
}> = [
  { pattern: /\b(ransom|encrypt|locker|wiped)\b/i, weight: 18, signal: "Payload references file encryption or ransom activity", tactic: "Impact", technique: "T1486" },
  { pattern: /\b(c2|beacon|command.?and.?control|callback)\b/i, weight: 16, signal: "Command-and-control beaconing pattern described", tactic: "Command and Control", technique: "T1071.001" },
  { pattern: /\b(exfil|tunnel|large transfer|gbps|dump)\b/i, weight: 16, signal: "High-volume exfiltration or tunneling indicator", tactic: "Exfiltration", technique: "T1041" },
  { pattern: /\b(brute.?force|credential|password spray|failed login)\b/i, weight: 14, signal: "Credential stuffing or brute-force pattern", tactic: "Credential Access", technique: "T1110" },
  { pattern: /\b(union select|sql|injection|xss|script|payload)\b/i, weight: 14, signal: "Injection or exploit payload signature", tactic: "Initial Access", technique: "T1190" },
  { pattern: /\b(ddos|flood|syn|amplification|volumetric)\b/i, weight: 15, signal: "Volumetric denial-of-service traffic pattern", tactic: "Impact", technique: "T1498" },
  { pattern: /\b(scan|nmap|recon|probe|enumeration)\b/i, weight: 10, signal: "Network reconnaissance / port scanning activity", tactic: "Reconnaissance", technique: "T1046" },
  { pattern: /\b(benign|authorized|false positive|scheduled backup|health check)\b/i, weight: -25, signal: "Authorized / benign operational context detected" },
];

const HIGH_RISK_PREFIXES = ["185.220.", "45.142.", "91.203.", "198.51.100."];

export function analyzeThreatHeuristic(input: HeuristicInput): HeuristicResult {
  let score = 15;
  const signals: string[] = [];

  let mitreTactic = "Discovery";
  let mitreTechnique = "T1046";

  if (input.threatType && THREAT_TYPE_BASELINES[input.threatType]) {
    const baseline = THREAT_TYPE_BASELINES[input.threatType];
    score += baseline.weight;
    mitreTactic = baseline.tactic;
    mitreTechnique = baseline.technique;
    signals.push(`Category baseline (${input.threatType.replace(/_/g, " ")}): +${baseline.weight} risk`);
  }

  const src = input.sourceIp?.trim();
  const dst = input.targetIp?.trim();

  if (src && isValidIpOrCidr(src)) {
    const srcPrivate = isPrivateIp(src);
    if (!srcPrivate) {
      score += 12;
      signals.push(`External source IP (${src}) crossing perimeter`);
    } else {
      score += 4;
      signals.push(`Internal source IP (${src}) — possible lateral or insider activity`);
    }

    if (HIGH_RISK_PREFIXES.some((prefix) => src.startsWith(prefix))) {
      score += 14;
      signals.push(`Source IP (${src}) matches known high-risk / Tor exit prefix`);
    }
  }

  if (dst && isValidIpOrCidr(dst) && isPrivateIp(dst) && src && !isPrivateIp(src)) {
    score += 8;
    signals.push(`External-to-internal targeting (${src} -> ${dst})`);
  }

  if (input.port && HIGH_RISK_PORTS[input.port]) {
    const portRule = HIGH_RISK_PORTS[input.port];
    score += portRule.weight;
    signals.push(portRule.label);
  } else if (input.port && input.port > 1024) {
    score += 5;
    signals.push(`Non-privileged / ephemeral destination port ${input.port}`);
  }

  const proto = input.protocol?.trim().toUpperCase();
  if (proto === "SMB" || proto === "IRC" || proto === "TELNET" || proto === "RDP") {
    score += 10;
    signals.push(`High-risk protocol ${proto} observed`);
  } else if (proto === "DNS" || proto === "SSH") {
    score += 6;
    signals.push(`Sensitive protocol ${proto} monitored`);
  }

  const text = `${input.title || ""} ${input.description || ""}`.trim();
  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(text)) {
      score += rule.weight;
      signals.push(rule.signal);
      if (rule.tactic && rule.technique && !input.threatType) {
        mitreTactic = rule.tactic;
        mitreTechnique = rule.technique;
      }
    }
  }

  const clampedScore = Math.max(5, Math.min(99, Math.round(score)));
  const confidence = Number((clampedScore / 100).toFixed(2));

  let classification: HeuristicClassification = "benign";
  if (clampedScore >= 70) {
    classification = "malicious";
  } else if (clampedScore >= 40) {
    classification = "suspicious";
  }

  let suggestedSeverity: "critical" | "high" | "medium" | "low" = "low";
  if (clampedScore >= 85) {
    suggestedSeverity = "critical";
  } else if (clampedScore >= 65) {
    suggestedSeverity = "high";
  } else if (clampedScore >= 40) {
    suggestedSeverity = "medium";
  }

  if (signals.length === 0) {
    signals.push("Baseline heuristic check completed with no elevated risk indicators");
  }

  return {
    score: clampedScore,
    confidence,
    classification,
    suggestedSeverity,
    mitreTactic,
    mitreTechnique,
    signals,
    engine: "heuristic-v1",
  };
}
