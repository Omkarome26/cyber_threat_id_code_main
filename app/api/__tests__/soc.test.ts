import { describe, expect, it } from "vitest";
import { analyzeThreatHeuristic } from "../lib/heuristic-engine";
import { isValidIpOrCidr, optionalIpSchema, optionalPortSchema } from "@contracts/validation";
import { isSsrfBlockedIp, validateAndNormalizeUrl } from "../lib/url-scanner";
import { analyzeEmailHeaders } from "../lib/email-analyzer";
import { buildStixBundle } from "@contracts/stix";
import { validateRoleGovernanceChange } from "../admin-router";
import { generateTotpCode, generateTotpSecret, verifyTotpCode } from "../lib/totp";
import { computeSlaCompliancePercent, evaluateThreatSla } from "@contracts/sla";

describe("1. Heuristic Scoring Engine & MITRE ATT&CK Mapping", () => {
  it("scores high-risk ransomware SMB activity as malicious and maps to MITRE Impact/T1486", () => {
    const res = analyzeThreatHeuristic({
      title: "Ransomware SMB encryption sweep",
      description: "Rapid encryption activity detected over SMB",
      threatType: "ransomware",
      sourceIp: "185.220.101.42",
      targetIp: "10.0.5.67",
      port: 445,
      protocol: "SMB",
    });

    expect(res.engine).toBe("heuristic-v1");
    expect(res.classification).toBe("malicious");
    expect(res.score).toBeGreaterThanOrEqual(80);
    expect(res.mitreTactic).toBe("Impact");
    expect(res.mitreTechnique).toBe("T1486");
  });

  it("downgrades benign authorized context below suspicious threshold", () => {
    const res = analyzeThreatHeuristic({
      title: "Authorized nightly scheduled backup",
      description: "Benign scheduled backup false positive health check",
      sourceIp: "10.0.1.5",
      targetIp: "10.0.1.10",
      port: 443,
    });

    expect(res.classification).toBe("benign");
    expect(res.score).toBeLessThan(40);
  });
});

describe("2. IP/CIDR, Port Validators & SSRF URL Blocker", () => {
  it("validates IPv4, IPv6, CIDR, and ports strictly", () => {
    expect(isValidIpOrCidr("185.220.101.42")).toBe(true);
    expect(isValidIpOrCidr("10.0.0.0/24")).toBe(true);
    expect(isValidIpOrCidr("999.0.0.1")).toBe(false);
    expect(optionalIpSchema.safeParse("192.168.1.5").success).toBe(true);
    expect(optionalIpSchema.safeParse("invalid-ip").success).toBe(false);
    expect(optionalPortSchema.safeParse(443).success).toBe(true);
    expect(optionalPortSchema.safeParse(0).success).toBe(false);
    expect(optionalPortSchema.safeParse(70000).success).toBe(false);
  });

  it("blocks SSRF localhost, metadata, and RFC1918 targets", () => {
    expect(() => validateAndNormalizeUrl("https://example.com/check")).not.toThrow();
    expect(() => validateAndNormalizeUrl("file:///etc/passwd")).toThrow();
    expect(() => validateAndNormalizeUrl("http://localhost:3000")).toThrow();
    expect(() => validateAndNormalizeUrl("http://127.0.0.1/internal")).toThrow();
    expect(() => validateAndNormalizeUrl("http://169.254.169.254/latest")).toThrow();
    expect(() => validateAndNormalizeUrl("http://10.0.0.1")).toThrow();
    expect(() => validateAndNormalizeUrl("http://192.168.1.1")).toThrow();
    expect(() => validateAndNormalizeUrl("http://172.16.0.5")).toThrow();
    expect(isSsrfBlockedIp("::1")).toBe(true);
    expect(isSsrfBlockedIp("8.8.8.8")).toBe(false);
  });
});

describe("3. Email Header SPF/DKIM/DMARC & Spoofing Parser", () => {
  it("detects failed SPF/DKIM/DMARC and From/Return-Path/Reply-To domain mismatches", () => {
    const raw = [
      "Return-Path: <bounce@attacker-relay.xyz>",
      "Received: from relay.attacker-relay.xyz ([185.220.101.42]) by mx.corp.com; Mon, 07 Dec 2026 12:00:00 +0000",
      "Authentication-Results: mx.corp.com; spf=fail smtp.mailfrom=attacker-relay.xyz; dkim=fail; dmarc=fail",
      'From: "Finance" <cfo@corp.com>',
      "Reply-To: <wire@evil-collect.xyz>",
      "Subject: Urgent Wire Transfer",
      "Message-ID: <123@attacker-relay.xyz>",
    ].join("\n");

    const report = analyzeEmailHeaders(raw);
    expect(report.auth.spf).toBe("fail");
    expect(report.auth.dkim).toBe("fail");
    expect(report.auth.dmarc).toBe("fail");
    expect(report.verdict).toBe("malicious");
    expect(report.riskScore).toBeGreaterThanOrEqual(70);
    expect(report.hops[0]?.ip).toBe("185.220.101.42");

    const codes = report.flags.map((f) => f.code);
    expect(codes).toContain("SPF_FAILED");
    expect(codes).toContain("DKIM_FAILED");
    expect(codes).toContain("DMARC_FAILED");
    expect(codes).toContain("FROM_RETURN_PATH_MISMATCH");
    expect(codes).toContain("FROM_REPLY_TO_MISMATCH");
  });
});

describe("4. STIX 2.1 Bundle Generator Schema Validity", () => {
  it("produces a valid STIX 2.1 bundle with identity, indicator, attack-pattern, and relationship", () => {
    const bundle = buildStixBundle({
      id: 42,
      title: "DDoS Flood",
      description: "Volumetric SYN flood",
      threatType: "ddos",
      severity: "critical",
      sourceIp: "185.220.101.42",
      port: 80,
      protocol: "TCP",
      status: "active",
      confidence: 0.95,
      mlPrediction: "malicious",
      mitreTactic: "Impact",
      mitreTechnique: "T1498",
      createdAt: "2026-12-07T10:00:00.000Z",
    });

    expect(bundle.type).toBe("bundle");
    expect(bundle.id).toMatch(/^bundle--/);
    expect(bundle.objects).toHaveLength(4);

    const types = bundle.objects.map((o) => o.type);
    expect(types).toEqual(["identity", "indicator", "attack-pattern", "relationship"]);

    const indicator = bundle.objects[1];
    expect(indicator.spec_version).toBe("2.1");
    expect(indicator.pattern_type).toBe("stix");
    expect(indicator.pattern).toContain("ipv4-addr:value = '185.220.101.42'");
    expect(indicator.pattern).toContain("network-traffic:dst_port = 80");

    const attackPattern = bundle.objects[2];
    expect(attackPattern.external_references).toBeDefined();

    const rel = bundle.objects[3];
    expect(rel.relationship_type).toBe("indicates");
    expect(rel.source_ref).toBe(indicator.id);
    expect(rel.target_ref).toBe(attackPattern.id);
  });
});

describe("5. Admin Governance, TOTP 2FA & SLA Tracking", () => {
  it("prevents admin self-demotion and demoting the last remaining admin", () => {
    expect(() =>
      validateRoleGovernanceChange({
        actorId: 1,
        targetId: 1,
        targetCurrentRole: "admin",
        nextRole: "analyst",
        totalAdmins: 2,
      })
    ).toThrow(/cannot demote yourself/i);

    expect(() =>
      validateRoleGovernanceChange({
        actorId: 1,
        targetId: 2,
        targetCurrentRole: "admin",
        nextRole: "responder",
        totalAdmins: 1,
      })
    ).toThrow(/last remaining administrator/i);

    expect(() =>
      validateRoleGovernanceChange({
        actorId: 1,
        targetId: 2,
        targetCurrentRole: "admin",
        nextRole: "responder",
        totalAdmins: 2,
      })
    ).not.toThrow();
  });

  it("verifies valid RFC-6238 TOTP codes and rejects wrong codes", () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const step = Math.floor(now / 1000 / 30);
    const code = generateTotpCode(secret, step);

    expect(verifyTotpCode(secret, code, 1, now)).toBe(true);
    expect(verifyTotpCode(secret, "000000", 0, now)).toBe(
      code === "000000"
    );
  });

  it("evaluates SLA deadlines and compliance percentages accurately", () => {
    const now = Date.now();
    const freshCritical = {
      severity: "critical",
      status: "active",
      createdAt: new Date(now - 5 * 60 * 1000),
    };
    const breachedCritical = {
      severity: "critical",
      status: "active",
      createdAt: new Date(now - 30 * 60 * 1000),
    };

    expect(evaluateThreatSla(freshCritical, now).breached).toBe(false);
    expect(evaluateThreatSla(breachedCritical, now).breached).toBe(true);
    expect(computeSlaCompliancePercent([freshCritical, breachedCritical], now)).toBe(50);
  });
});
