import { describe, expect, it } from "vitest";
import { analyzeThreatHeuristic } from "./heuristic";
import { isValidIpOrCidr, optionalIpSchema, optionalPortSchema } from "@contracts/validation";

describe("IP and Port Validation", () => {
  it("accepts valid IPv4, IPv6, and CIDR ranges", () => {
    expect(isValidIpOrCidr("192.168.1.1")).toBe(true);
    expect(isValidIpOrCidr("10.0.0.0/24")).toBe(true);
    expect(isValidIpOrCidr("2001:db8::1")).toBe(true);
    expect(isValidIpOrCidr("::1")).toBe(true);
  });

  it("rejects malformed IP strings", () => {
    expect(isValidIpOrCidr("999.168.1.1")).toBe(false);
    expect(isValidIpOrCidr("not-an-ip")).toBe(false);
    expect(isValidIpOrCidr("10.0.0.1/99")).toBe(false);
    expect(isValidIpOrCidr("")).toBe(false);
  });

  it("validates optional IP and port schemas", () => {
    expect(optionalIpSchema.safeParse("185.220.101.42").success).toBe(true);
    expect(optionalIpSchema.safeParse("invalid-host").success).toBe(false);
    expect(optionalPortSchema.safeParse(443).success).toBe(true);
    expect(optionalPortSchema.safeParse(0).success).toBe(false);
    expect(optionalPortSchema.safeParse(70000).success).toBe(false);
  });
});

describe("Heuristic Threat Analyzer", () => {
  it("scores high-risk ransomware SMB activity as malicious with MITRE mapping", () => {
    const res = analyzeThreatHeuristic({
      title: "Ransomware SMB burst",
      description: "Rapid encryption sweep on file server",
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
    expect(res.signals.length).toBeGreaterThan(2);
  });

  it("downgrades benign authorized backup activity", () => {
    const res = analyzeThreatHeuristic({
      title: "Scheduled backup transfer",
      description: "Authorized nightly scheduled backup false positive check",
      sourceIp: "10.0.1.5",
      targetIp: "10.0.1.10",
      port: 443,
    });

    expect(res.classification).toBe("benign");
    expect(res.score).toBeLessThan(40);
  });
});
