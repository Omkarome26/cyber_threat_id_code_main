export type AuthCheckStatus = "pass" | "fail" | "softfail" | "neutral" | "none" | "missing";

export interface EmailHop {
  hopNumber: number;
  raw: string;
  fromHost: string | null;
  byHost: string | null;
  ip: string | null;
  timestamp: string | null;
}

export interface EmailSpoofingFlag {
  code: string;
  severity: "critical" | "high" | "medium" | "low";
  message: string;
  points: number;
}

export interface EmailAnalysisReport {
  subject: string;
  fromAddress: string | null;
  fromDomain: string | null;
  returnPathAddress: string | null;
  returnPathDomain: string | null;
  replyToAddress: string | null;
  replyToDomain: string | null;
  messageId: string | null;
  auth: {
    spf: AuthCheckStatus;
    dkim: AuthCheckStatus;
    dmarc: AuthCheckStatus;
  };
  hops: EmailHop[];
  flags: EmailSpoofingFlag[];
  verdict: "safe" | "suspicious" | "malicious";
  riskScore: number;
  mitreTactic: string | null;
  mitreTechnique: string | null;
  remediation: string[];
  analyzedAt: string;
}

function unfoldHeaders(raw: string): string[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const unfolded: string[] = [];
  for (const line of lines) {
    if (/^[ \t]+/.test(line) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += " " + line.trim();
    } else if (line.trim() === "") {
      // Stop at header/body separator if full .eml was pasted
      break;
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function extractEmailAddress(value?: string): string | null {
  if (!value) return null;
  const angleMatch = value.match(/<([^<>\s]+@[^<>\s]+)>/);
  if (angleMatch) return angleMatch[1].toLowerCase();
  const bareMatch = value.match(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/);
  return bareMatch ? bareMatch[1].toLowerCase() : null;
}

function extractDomain(email: string | null): string | null {
  if (!email) return null;
  const idx = email.lastIndexOf("@");
  return idx >= 0 ? email.slice(idx + 1).toLowerCase() : null;
}

function rootDomain(domain: string): string {
  const parts = domain.toLowerCase().split(".");
  if (parts.length <= 2) return domain.toLowerCase();
  return parts.slice(-2).join(".");
}

function parseAuthMechanism(authHeader: string, mech: "spf" | "dkim" | "dmarc"): AuthCheckStatus {
  const regex = new RegExp(`\\b${mech}=(pass|fail|softfail|neutral|none|temperror|permerror)\\b`, "i");
  const match = authHeader.match(regex);
  if (!match) return "missing";
  const val = match[1].toLowerCase();
  if (val === "pass") return "pass";
  if (val === "softfail") return "softfail";
  if (val === "neutral") return "neutral";
  if (val === "none") return "none";
  return "fail";
}

function parseReceivedHops(receivedValues: string[]): EmailHop[] {
  // Received headers are top-down (newest first); reverse for chronological origin -> dest
  const chronological = [...receivedValues].reverse();
  return chronological.map((raw, idx) => {
    const fromMatch = raw.match(/\bfrom\s+([^\s(]+)/i);
    const byMatch = raw.match(/\bby\s+([^\s(]+)/i);
    const ipMatch = raw.match(/\[(\d{1,3}(?:\.\d{1,3}){3})\]|\((\d{1,3}(?:\.\d{1,3}){3})\)/);
    const semiIdx = raw.lastIndexOf(";");
    const timestamp = semiIdx >= 0 ? raw.slice(semiIdx + 1).trim() : null;

    return {
      hopNumber: idx + 1,
      raw,
      fromHost: fromMatch ? fromMatch[1] : null,
      byHost: byMatch ? byMatch[1] : null,
      ip: ipMatch ? ipMatch[1] || ipMatch[2] : null,
      timestamp,
    };
  });
}

export function analyzeEmailHeaders(rawHeaders: string): EmailAnalysisReport {
  const trimmed = rawHeaders.trim();
  if (!trimmed) {
    throw new Error("Raw email headers are required.");
  }

  const lines = unfoldHeaders(trimmed);
  const headerMap = new Map<string, string[]>();

  for (const line of lines) {
    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();
    const existing = headerMap.get(key) ?? [];
    existing.push(val);
    headerMap.set(key, existing);
  }

  const subject = headerMap.get("subject")?.[0] || "(No Subject)";
  const fromAddress = extractEmailAddress(headerMap.get("from")?.[0]);
  const fromDomain = extractDomain(fromAddress);
  const returnPathAddress = extractEmailAddress(headerMap.get("return-path")?.[0]);
  const returnPathDomain = extractDomain(returnPathAddress);
  const replyToAddress = extractEmailAddress(headerMap.get("reply-to")?.[0]);
  const replyToDomain = extractDomain(replyToAddress);
  const messageId = headerMap.get("message-id")?.[0] || null;

  const authResultsAll = [
    ...(headerMap.get("authentication-results") ?? []),
    ...(headerMap.get("received-spf") ?? []).map((s) => `spf=${s.split(/\s+/)[0]}`),
  ].join(" ; ");

  const spf = parseAuthMechanism(authResultsAll, "spf");
  const dkim = parseAuthMechanism(authResultsAll, "dkim");
  const dmarc = parseAuthMechanism(authResultsAll, "dmarc");

  const hops = parseReceivedHops(headerMap.get("received") ?? []);
  const flags: EmailSpoofingFlag[] = [];

  if (spf === "fail" || spf === "softfail") {
    flags.push({
      code: "SPF_FAILED",
      severity: spf === "fail" ? "high" : "medium",
      message: `SPF check returned "${spf}" — sending server is not authorized for the envelope domain.`,
      points: spf === "fail" ? 28 : 18,
    });
  } else if (spf === "missing" || spf === "none") {
    flags.push({
      code: "SPF_MISSING",
      severity: "low",
      message: "No passing SPF verification found in Authentication-Results.",
      points: 8,
    });
  }

  if (dkim === "fail") {
    flags.push({
      code: "DKIM_FAILED",
      severity: "high",
      message: "DKIM cryptographic signature failed verification (possible message tampering or spoofing).",
      points: 28,
    });
  } else if (dkim === "missing" || dkim === "none") {
    flags.push({
      code: "DKIM_MISSING",
      severity: "low",
      message: "DKIM signature missing or unverified.",
      points: 8,
    });
  }

  if (dmarc === "fail") {
    flags.push({
      code: "DMARC_FAILED",
      severity: "critical",
      message: "DMARC alignment failed — strong indicator of domain spoofing.",
      points: 35,
    });
  }

  if (fromDomain && returnPathDomain && rootDomain(fromDomain) !== rootDomain(returnPathDomain)) {
    flags.push({
      code: "FROM_RETURN_PATH_MISMATCH",
      severity: "high",
      message: `From domain (${fromDomain}) does not match Return-Path domain (${returnPathDomain}).`,
      points: 22,
    });
  }

  if (fromDomain && replyToDomain && rootDomain(fromDomain) !== rootDomain(replyToDomain)) {
    flags.push({
      code: "FROM_REPLY_TO_MISMATCH",
      severity: "high",
      message: `Reply-To domain (${replyToDomain}) differs from From domain (${fromDomain}) — common BEC reply-hijack tactic.`,
      points: 24,
    });
  }

  if (fromDomain && messageId) {
    const msgIdDomain = extractDomain(messageId.replace(/[<>]/g, ""));
    if (msgIdDomain && rootDomain(msgIdDomain) !== rootDomain(fromDomain)) {
      flags.push({
        code: "MESSAGE_ID_DOMAIN_MISMATCH",
        severity: "medium",
        message: `Message-ID domain (${msgIdDomain}) differs from From domain (${fromDomain}).`,
        points: 12,
      });
    }
  }

  if (fromDomain?.includes("xn--")) {
    flags.push({
      code: "HOMOGRAPH_SENDER_DOMAIN",
      severity: "critical",
      message: `Sender domain uses Punycode (${fromDomain}) — potential lookalike domain spoofing.`,
      points: 35,
    });
  }

  const riskScore = Math.max(
    0,
    Math.min(
      100,
      flags.reduce((acc, f) => acc + f.points, 0)
    )
  );

  let verdict: EmailAnalysisReport["verdict"] = "safe";
  if (riskScore >= 60) verdict = "malicious";
  else if (riskScore >= 25) verdict = "suspicious";

  const mitreTactic = verdict === "safe" ? null : "Initial Access";
  const mitreTechnique = verdict === "safe" ? null : "T1566.001";

  const remediation: string[] = [];
  if (verdict !== "safe") {
    remediation.push(
      "Quarantine this message across all recipient mailboxes and purge any forwarded copies."
    );
  }
  if (spf !== "pass" || dkim !== "pass" || dmarc !== "pass") {
    remediation.push(
      "Enforce DMARC policy (p=reject) and verify SPF/DKIM alignment on your mail gateway."
    );
  }
  if (fromDomain && replyToDomain && rootDomain(fromDomain) !== rootDomain(replyToDomain)) {
    remediation.push(
      `Block replies to ${replyToDomain} and warn finance/executive staff of Business Email Compromise (BEC).`
    );
  }
  if (hops[0]?.ip) {
    remediation.push(
      `Inspect origin relay IP ${hops[0].ip} against threat reputation feeds and block if unauthorized.`
    );
  }
  if (remediation.length === 0) {
    remediation.push("SPF, DKIM, DMARC, and header domain alignment passed. No spoofing indicators found.");
  }

  return {
    subject,
    fromAddress,
    fromDomain,
    returnPathAddress,
    returnPathDomain,
    replyToAddress,
    replyToDomain,
    messageId,
    auth: { spf, dkim, dmarc },
    hops,
    flags,
    verdict,
    riskScore,
    mitreTactic,
    mitreTechnique,
    remediation,
    analyzedAt: new Date().toISOString(),
  };
}
