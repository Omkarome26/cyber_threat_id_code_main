import { describe, expect, it } from "vitest";
import {
  analyzeUrlHeuristics,
  isSsrfBlockedIp,
  validateAndNormalizeUrl,
} from "./url-scanner";

describe("URL Scanner SSRF & Validation", () => {
  it("allows valid http/https external URLs", () => {
    const parsed = validateAndNormalizeUrl("https://example.com/login");
    expect(parsed.hostname).toBe("example.com");
  });

  it("blocks non-HTTP protocols and SSRF hostnames/IPs", () => {
    expect(() => validateAndNormalizeUrl("file:///etc/passwd")).toThrow();
    expect(() => validateAndNormalizeUrl("http://localhost:3000")).toThrow();
    expect(() => validateAndNormalizeUrl("http://127.0.0.1/admin")).toThrow();
    expect(() => validateAndNormalizeUrl("http://169.254.169.254/latest/meta-data")).toThrow();
    expect(() => validateAndNormalizeUrl("http://10.0.0.5")).toThrow();
    expect(() => validateAndNormalizeUrl("http://192.168.1.1")).toThrow();
    expect(() => validateAndNormalizeUrl("http://172.16.5.10")).toThrow();
    expect(isSsrfBlockedIp("::1")).toBe(true);
    expect(isSsrfBlockedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isSsrfBlockedIp("93.184.216.34")).toBe(false);
  });

  it("flags punycode homograph and phishing keyword patterns", () => {
    const url = validateAndNormalizeUrl(
      "http://xn--pple-43d.secure-login-verify.example.xyz/account-update"
    );
    const findings = analyzeUrlHeuristics(
      url,
      {
        enabled: false,
        valid: false,
        issuer: null,
        subject: null,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        selfSigned: false,
        expired: false,
      },
      { grade: "F", score: 0, statusCode: 200, items: [] },
      []
    );

    const codes = findings.map((f) => f.code);
    expect(codes).toContain("NO_HTTPS");
    expect(codes).toContain("PUNYCODE_HOMOGRAPH");
    expect(codes).toContain("SUSPICIOUS_TLD");
    expect(codes).toContain("BRAND_IMPERSONATION_KEYWORDS");
  });
});
