import dns from "node:dns/promises";
import net from "node:net";
import tls from "node:tls";
import { env } from "./env";

export type UrlVerdict = "safe" | "suspicious" | "malicious";

export interface DnsInfo {
  a: string[];
  aaaa: string[];
  mx: string[];
  txt: string[];
  error?: string;
}

export interface SslInfo {
  enabled: boolean;
  valid: boolean;
  issuer: string | null;
  subject: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysRemaining: number | null;
  selfSigned: boolean;
  expired: boolean;
  error?: string;
}

export interface HeaderAuditItem {
  header: string;
  present: boolean;
  value: string | null;
  importance: "critical" | "high" | "medium";
}

export interface HeadersAudit {
  grade: "A" | "B" | "C" | "D" | "F";
  score: number;
  statusCode: number | null;
  items: HeaderAuditItem[];
  error?: string;
}

export interface RedirectHop {
  url: string;
  status: number;
}

export interface HeuristicFinding {
  code: string;
  severity: "critical" | "high" | "medium" | "low";
  message: string;
  points: number;
}

export interface VendorDetection {
  provider: "Google Safe Browsing" | "VirusTotal" | "abuse.ch URLhaus";
  status: "queried" | "not_configured" | "error";
  verdict: "clean" | "flagged" | "unknown";
  details: string;
}

export interface RemediationItem {
  title: string;
  severity: "critical" | "high" | "medium" | "low";
  fix: string;
  snippet?: string;
}

export interface UrlScanReport {
  url: string;
  normalizedUrl: string;
  domain: string;
  verdict: UrlVerdict;
  riskScore: number;
  mitreTactic: string | null;
  mitreTechnique: string | null;
  dns: DnsInfo;
  ssl: SslInfo;
  headers: HeadersAudit;
  redirectChain: RedirectHop[];
  heuristicFindings: HeuristicFinding[];
  vendorDetections: VendorDetection[];
  remediation: RemediationItem[];
  cached: boolean;
  scannedAt: string;
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "0.0.0.0",
  "127.0.0.1",
  "::1",
  "[::1]",
  "metadata.google.internal",
  "169.254.169.254",
]);

const SUSPICIOUS_TLDS = new Set([
  "tk", "ml", "ga", "cf", "gq", "xyz", "top", "click", "zip", "mov", "work", "pw", "buzz",
]);

const URL_SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "rb.gy", "cutt.ly", "buff.ly",
]);

const PHISHING_KEYWORDS = [
  "login", "signin", "verify", "verification", "secure", "account", "update",
  "banking", "bank", "wallet", "paypal", "microsoft", "apple", "office365",
  "okta", "password", "credential", "suspended", "unlock",
];

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map(Number);
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

export function isSsrfBlockedIp(rawIp: string): boolean {
  let ip = rawIp.trim().toLowerCase();
  if (ip.startsWith("[") && ip.endsWith("]")) {
    ip = ip.slice(1, -1);
  }
  // Strip IPv4-mapped IPv6 prefix ::ffff:
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }

  const version = net.isIP(ip);
  if (version === 4) {
    const n = ipv4ToInt(ip);
    const inRange = (cidrBase: string, maskBits: number) => {
      const base = ipv4ToInt(cidrBase);
      const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
      return (n & mask) === (base & mask);
    };

    return (
      inRange("0.0.0.0", 8) ||       // Current network
      inRange("10.0.0.0", 8) ||      // RFC1918
      inRange("100.64.0.0", 10) ||   // CGNAT
      inRange("127.0.0.0", 8) ||     // Loopback
      inRange("169.254.0.0", 16) ||  // Link-local / cloud metadata
      inRange("172.16.0.0", 12) ||   // RFC1918
      inRange("192.168.0.0", 16) ||  // RFC1918
      inRange("224.0.0.0", 4) ||     // Multicast
      inRange("240.0.0.0", 4)        // Reserved
    );
  }

  if (version === 6) {
    if (ip === "::" || ip === "::1") return true;
    if (ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) {
      return true;
    }
  }

  return false;
}

export function validateAndNormalizeUrl(rawInput: string): URL {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("URL is required.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Invalid URL format. Include http:// or https://");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are permitted.");
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) {
    throw new Error("URL must include a valid hostname.");
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error(`Blocked SSRF target hostname: ${host}`);
  }

  if (net.isIP(host) !== 0 && isSsrfBlockedIp(host)) {
    throw new Error(`Blocked private or loopback IP target: ${host}`);
  }

  return parsed;
}

async function resolveDnsRecords(hostname: string): Promise<DnsInfo> {
  if (net.isIP(hostname) === 4) {
    return { a: [hostname], aaaa: [], mx: [], txt: [] };
  }
  if (net.isIP(hostname) === 6) {
    return { a: [], aaaa: [hostname], mx: [], txt: [] };
  }

  const [aRes, aaaaRes, mxRes, txtRes] = await Promise.allSettled([
    dns.resolve4(hostname),
    dns.resolve6(hostname),
    dns.resolveMx(hostname),
    dns.resolveTxt(hostname),
  ]);

  const a = aRes.status === "fulfilled" ? aRes.value : [];
  const aaaa = aaaaRes.status === "fulfilled" ? aaaaRes.value : [];
  const mx =
    mxRes.status === "fulfilled"
      ? mxRes.value.map((m) => `${m.exchange} (prio ${m.priority})`)
      : [];
  const txt =
    txtRes.status === "fulfilled"
      ? txtRes.value.map((parts) => parts.join("")).slice(0, 6)
      : [];

  for (const ip of [...a, ...aaaa]) {
    if (isSsrfBlockedIp(ip)) {
      throw new Error(`DNS resolution resolved to blocked internal/loopback IP (${ip}).`);
    }
  }

  if (a.length === 0 && aaaa.length === 0) {
    return { a, aaaa, mx, txt, error: "No A or AAAA records resolved" };
  }

  return { a, aaaa, mx, txt };
}

async function inspectSslCertificate(url: URL): Promise<SslInfo> {
  if (url.protocol !== "https:") {
    return {
      enabled: false,
      valid: false,
      issuer: null,
      subject: null,
      validFrom: null,
      validTo: null,
      daysRemaining: null,
      selfSigned: false,
      expired: false,
      error: "Plaintext HTTP — no TLS/SSL encryption",
    };
  }

  const port = url.port ? Number(url.port) : 443;
  const host = url.hostname;

  return new Promise((resolve) => {
    let settled = false;
    const done = (info: SslInfo) => {
      if (!settled) {
        settled = true;
        resolve(info);
      }
    };

    const socket = tls.connect(
      {
        host,
        port,
        servername: net.isIP(host) ? undefined : host,
        rejectUnauthorized: false,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          const authorized = socket.authorized;
          const authErr = socket.authorizationError
            ? String(socket.authorizationError)
            : undefined;

          const rawIssuer = cert?.issuer?.O ?? cert?.issuer?.CN ?? "Unknown Issuer";
          const issuerName = Array.isArray(rawIssuer) ? rawIssuer.join(", ") : rawIssuer;
          const rawSubject = cert?.subject?.CN ?? host;
          const subjectName = Array.isArray(rawSubject) ? rawSubject.join(", ") : rawSubject;
          const validFrom = cert?.valid_from || null;
          const validTo = cert?.valid_to || null;

          let daysRemaining: number | null = null;
          let expired = false;
          if (validTo) {
            const ms = new Date(validTo).getTime() - Date.now();
            daysRemaining = Math.floor(ms / (1000 * 60 * 60 * 24));
            expired = daysRemaining < 0;
          }

          const selfSigned =
            Boolean(cert?.issuer && cert?.subject && JSON.stringify(cert.issuer) === JSON.stringify(cert.subject)) ||
            Boolean(authErr && /SELF_SIGNED|DEPTH_ZERO_SELF_SIGNED_CERT/i.test(authErr));

          socket.destroy();
          done({
            enabled: true,
            valid: authorized && !expired && !selfSigned,
            issuer: issuerName,
            subject: subjectName,
            validFrom,
            validTo,
            daysRemaining,
            selfSigned,
            expired,
            error: authorized ? undefined : authErr,
          });
        } catch (err) {
          socket.destroy();
          done({
            enabled: true,
            valid: false,
            issuer: null,
            subject: null,
            validFrom: null,
            validTo: null,
            daysRemaining: null,
            selfSigned: false,
            expired: false,
            error: err instanceof Error ? err.message : "Failed to read TLS certificate",
          });
        }
      }
    );

    socket.setTimeout(4000, () => {
      socket.destroy();
      done({
        enabled: true,
        valid: false,
        issuer: null,
        subject: null,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        selfSigned: false,
        expired: false,
        error: "TLS handshake timed out after 4s",
      });
    });

    socket.on("error", (err) => {
      socket.destroy();
      done({
        enabled: true,
        valid: false,
        issuer: null,
        subject: null,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        selfSigned: false,
        expired: false,
        error: err.message,
      });
    });
  });
}

async function fetchWithRedirectAudit(initialUrl: URL): Promise<{
  redirectChain: RedirectHop[];
  headers: HeadersAudit;
}> {
  const redirectChain: RedirectHop[] = [];
  let currentUrl = initialUrl;
  let lastResponse: Response | null = null;
  let fetchError: string | undefined;

  for (let hop = 0; hop < 5; hop++) {
    try {
      const resp = await fetch(currentUrl.toString(), {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": "CTI-SOC-URL-Scanner/1.0",
        },
        signal: AbortSignal.timeout(5000),
      });

      redirectChain.push({ url: currentUrl.toString(), status: resp.status });
      lastResponse = resp;

      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get("location");
        if (!loc) break;
        const nextResolved = new URL(loc, currentUrl);
        currentUrl = validateAndNormalizeUrl(nextResolved.toString());
        continue;
      }
      break;
    } catch (err) {
      fetchError = err instanceof Error ? err.message : "HTTP request failed";
      break;
    }
  }

  const requiredHeaders: Array<{
    name: string;
    key: string;
    importance: "critical" | "high" | "medium";
    weight: number;
  }> = [
    { name: "Strict-Transport-Security", key: "strict-transport-security", importance: "critical", weight: 25 },
    { name: "Content-Security-Policy", key: "content-security-policy", importance: "critical", weight: 25 },
    { name: "X-Frame-Options", key: "x-frame-options", importance: "high", weight: 20 },
    { name: "X-Content-Type-Options", key: "x-content-type-options", importance: "high", weight: 15 },
    { name: "Referrer-Policy", key: "referrer-policy", importance: "medium", weight: 10 },
    { name: "Permissions-Policy", key: "permissions-policy", importance: "medium", weight: 5 },
  ];

  if (!lastResponse) {
    return {
      redirectChain,
      headers: {
        grade: "F",
        score: 0,
        statusCode: null,
        items: requiredHeaders.map((h) => ({
          header: h.name,
          present: false,
          value: null,
          importance: h.importance,
        })),
        error: fetchError || "No HTTP response received",
      },
    };
  }

  let score = 0;
  const items: HeaderAuditItem[] = requiredHeaders.map((h) => {
    const val = lastResponse!.headers.get(h.key);
    const present = Boolean(val);
    if (present) score += h.weight;
    return {
      header: h.name,
      present,
      value: val,
      importance: h.importance,
    };
  });

  let grade: HeadersAudit["grade"] = "F";
  if (score >= 90) grade = "A";
  else if (score >= 75) grade = "B";
  else if (score >= 55) grade = "C";
  else if (score >= 35) grade = "D";

  return {
    redirectChain,
    headers: {
      grade,
      score,
      statusCode: lastResponse.status,
      items,
      error: fetchError,
    },
  };
}

export function analyzeUrlHeuristics(
  url: URL,
  ssl: SslInfo,
  headers: HeadersAudit,
  redirectChain: RedirectHop[]
): HeuristicFinding[] {
  const findings: HeuristicFinding[] = [];
  const host = url.hostname.toLowerCase();
  const labels = host.split(".");
  const tld = labels[labels.length - 1] || "";

  if (url.protocol === "http:") {
    findings.push({
      code: "NO_HTTPS",
      severity: "high",
      message: "Site uses unencrypted HTTP instead of HTTPS",
      points: 20,
    });
  } else if (!ssl.valid) {
    if (ssl.selfSigned) {
      findings.push({
        code: "SSL_SELF_SIGNED",
        severity: "high",
        message: "HTTPS certificate is self-signed / untrusted",
        points: 25,
      });
    } else if (ssl.expired) {
      findings.push({
        code: "SSL_EXPIRED",
        severity: "high",
        message: "HTTPS certificate has expired",
        points: 25,
      });
    } else if (ssl.error) {
      findings.push({
        code: "SSL_INVALID",
        severity: "medium",
        message: `TLS validation warning: ${ssl.error}`,
        points: 15,
      });
    }
  }

  if (host.includes("xn--")) {
    findings.push({
      code: "PUNYCODE_HOMOGRAPH",
      severity: "critical",
      message: "Punycode (xn--) domain detected — potential IDN homograph phishing attack",
      points: 35,
    });
  }

  if (net.isIP(host) !== 0) {
    findings.push({
      code: "IP_LITERAL_URL",
      severity: "high",
      message: "URL uses a raw IP address instead of a registered domain name",
      points: 25,
    });
  }

  if (SUSPICIOUS_TLDS.has(tld)) {
    findings.push({
      code: "SUSPICIOUS_TLD",
      severity: "medium",
      message: `High-abuse top-level domain (.${tld}) observed`,
      points: 15,
    });
  }

  if (labels.length >= 4) {
    findings.push({
      code: "EXCESSIVE_SUBDOMAINS",
      severity: "medium",
      message: `Excessive subdomain depth (${labels.length} labels) often used to spoof trusted brands`,
      points: 12,
    });
  }

  if (URL_SHORTENERS.has(host)) {
    findings.push({
      code: "URL_SHORTENER",
      severity: "medium",
      message: "URL shortener obfuscates the final destination host",
      points: 15,
    });
  }

  const fullLower = url.toString().toLowerCase();
  const matchedKeywords = PHISHING_KEYWORDS.filter((kw) => fullLower.includes(kw));
  if (matchedKeywords.length >= 2) {
    findings.push({
      code: "BRAND_IMPERSONATION_KEYWORDS",
      severity: "high",
      message: `Multiple credential/phishing lure keywords in URL (${matchedKeywords.slice(0, 4).join(", ")})`,
      points: 25,
    });
  } else if (matchedKeywords.length === 1 && (SUSPICIOUS_TLDS.has(tld) || labels.length >= 4)) {
    findings.push({
      code: "LURE_KEYWORD_COMBO",
      severity: "medium",
      message: `Credential keyword "${matchedKeywords[0]}" combined with suspicious domain structure`,
      points: 15,
    });
  }

  if (url.username || url.password || url.href.includes("@")) {
    findings.push({
      code: "AT_SYMBOL_OBFUSCATION",
      severity: "high",
      message: "URL contains embedded credentials or '@' userinfo obfuscation",
      points: 25,
    });
  }

  if (redirectChain.length > 2) {
    const distinctHosts = new Set(
      redirectChain.map((h) => {
        try {
          return new URL(h.url).hostname;
        } catch {
          return "";
        }
      })
    );
    if (distinctHosts.size > 1) {
      findings.push({
        code: "CROSS_ORIGIN_REDIRECT_CHAIN",
        severity: "medium",
        message: `Multi-hop cross-origin redirect chain (${redirectChain.length} hops across ${distinctHosts.size} domains)`,
        points: 14,
      });
    }
  }

  if (headers.grade === "F" && !headers.error) {
    findings.push({
      code: "MISSING_SECURITY_HEADERS",
      severity: "medium",
      message: "Critical HTTP security headers (HSTS, CSP, X-Frame-Options) are missing",
      points: 12,
    });
  }

  return findings;
}

async function queryExternalVendors(targetUrl: string): Promise<VendorDetection[]> {
  const results: VendorDetection[] = [];

  // 1. Google Safe Browsing v4
  if (!env.googleSafeBrowsingKey) {
    results.push({
      provider: "Google Safe Browsing",
      status: "not_configured",
      verdict: "unknown",
      details: "Set GOOGLE_SAFE_BROWSING_KEY in .env to enable live Safe Browsing lookups",
    });
  } else {
    try {
      const resp = await fetch(
        `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(
          env.googleSafeBrowsingKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client: { clientId: "cti-soc-scanner", clientVersion: "1.0.0" },
            threatInfo: {
              threatTypes: [
                "MALWARE",
                "SOCIAL_ENGINEERING",
                "UNWANTED_SOFTWARE",
                "POTENTIALLY_HARMFUL_APPLICATION",
              ],
              platformTypes: ["ANY_PLATFORM"],
              threatEntryTypes: ["URL"],
              threatEntries: [{ url: targetUrl }],
            },
          }),
          signal: AbortSignal.timeout(4000),
        }
      );
      if (resp.ok) {
        const json = (await resp.json()) as { matches?: Array<{ threatType?: string }> };
        if (json.matches && json.matches.length > 0) {
          results.push({
            provider: "Google Safe Browsing",
            status: "queried",
            verdict: "flagged",
            details: `Matched threats: ${json.matches.map((m) => m.threatType).join(", ")}`,
          });
        } else {
          results.push({
            provider: "Google Safe Browsing",
            status: "queried",
            verdict: "clean",
            details: "No Safe Browsing threat matches found",
          });
        }
      } else {
        results.push({
          provider: "Google Safe Browsing",
          status: "error",
          verdict: "unknown",
          details: `HTTP ${resp.status} from Safe Browsing API`,
        });
      }
    } catch (err) {
      results.push({
        provider: "Google Safe Browsing",
        status: "error",
        verdict: "unknown",
        details: err instanceof Error ? err.message : "Request failed",
      });
    }
  }

  // 2. VirusTotal Public API v3
  if (!env.virusTotalApiKey) {
    results.push({
      provider: "VirusTotal",
      status: "not_configured",
      verdict: "unknown",
      details: "Set VIRUSTOTAL_API_KEY in .env to enable VirusTotal URL reputation checks",
    });
  } else {
    try {
      const urlId = Buffer.from(targetUrl)
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      const resp = await fetch(`https://www.virustotal.com/api/v3/urls/${urlId}`, {
        headers: { "x-apikey": env.virusTotalApiKey },
        signal: AbortSignal.timeout(4000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          data?: { attributes?: { last_analysis_stats?: { malicious?: number; suspicious?: number } } };
        };
        const stats = json.data?.attributes?.last_analysis_stats;
        const malicious = stats?.malicious ?? 0;
        const suspicious = stats?.suspicious ?? 0;
        results.push({
          provider: "VirusTotal",
          status: "queried",
          verdict: malicious > 0 || suspicious > 1 ? "flagged" : "clean",
          details: `${malicious} malicious, ${suspicious} suspicious engine detections`,
        });
      } else if (resp.status === 404) {
        results.push({
          provider: "VirusTotal",
          status: "queried",
          verdict: "clean",
          details: "URL not previously flagged in VirusTotal dataset",
        });
      } else {
        results.push({
          provider: "VirusTotal",
          status: "error",
          verdict: "unknown",
          details: `HTTP ${resp.status} from VirusTotal API`,
        });
      }
    } catch (err) {
      results.push({
        provider: "VirusTotal",
        status: "error",
        verdict: "unknown",
        details: err instanceof Error ? err.message : "Request failed",
      });
    }
  }

  // 3. abuse.ch URLhaus
  if (!env.urlhausAuthKey) {
    results.push({
      provider: "abuse.ch URLhaus",
      status: "not_configured",
      verdict: "unknown",
      details: "Set URLHAUS_AUTH_KEY in .env to enable URLhaus malware feed lookups",
    });
  } else {
    try {
      const body = new URLSearchParams({ url: targetUrl });
      const resp = await fetch("https://urlhaus-api.abuse.ch/v1/url/", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Auth-Key": env.urlhausAuthKey,
        },
        body: body.toString(),
        signal: AbortSignal.timeout(4000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          query_status?: string;
          threat?: string;
          url_status?: string;
        };
        if (json.query_status === "ok") {
          results.push({
            provider: "abuse.ch URLhaus",
            status: "queried",
            verdict: "flagged",
            details: `Listed on URLhaus (${json.threat || "malware"}, status: ${json.url_status || "unknown"})`,
          });
        } else {
          results.push({
            provider: "abuse.ch URLhaus",
            status: "queried",
            verdict: "clean",
            details: "URL not listed in URLhaus malware database",
          });
        }
      } else {
        results.push({
          provider: "abuse.ch URLhaus",
          status: "error",
          verdict: "unknown",
          details: `HTTP ${resp.status} from URLhaus API`,
        });
      }
    } catch (err) {
      results.push({
        provider: "abuse.ch URLhaus",
        status: "error",
        verdict: "unknown",
        details: err instanceof Error ? err.message : "Request failed",
      });
    }
  }

  return results;
}

function buildRemediationChecklist(
  ssl: SslInfo,
  headers: HeadersAudit,
  findings: HeuristicFinding[],
  vendors: VendorDetection[],
  domain: string
): RemediationItem[] {
  const items: RemediationItem[] = [];

  if (!ssl.enabled) {
    items.push({
      title: "Enforce HTTPS with TLS 1.2/1.3 & HTTP->HTTPS Redirect",
      severity: "high",
      fix: "Provision a valid CA-signed TLS certificate (e.g., Let's Encrypt) and redirect all port 80 HTTP traffic to 443.",
      snippet: `server {\n  listen 80;\n  server_name ${domain};\n  return 301 https://$host$request_uri;\n}`,
    });
  } else if (!ssl.valid) {
    items.push({
      title: ssl.expired ? "Renew Expired TLS Certificate" : "Replace Untrusted / Self-Signed Certificate",
      severity: "high",
      fix: "Issue a valid CA-signed certificate chain matching the target domain and enable automated renewal.",
      snippet: `sudo certbot certonly --nginx -d ${domain}`,
    });
  }

  const missingHeaders = headers.items.filter((i) => !i.present).map((i) => i.header);
  if (missingHeaders.length > 0 && !headers.error) {
    items.push({
      title: `Configure Missing HTTP Security Headers (${missingHeaders.length})`,
      severity: missingHeaders.includes("Content-Security-Policy") ? "high" : "medium",
      fix: `Add ${missingHeaders.join(", ")} on your reverse proxy or web application middleware.`,
      snippet: [
        `add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;`,
        `add_header Content-Security-Policy "default-src 'self'; object-src 'none';" always;`,
        `add_header X-Frame-Options "DENY" always;`,
        `add_header X-Content-Type-Options "nosniff" always;`,
      ].join("\n"),
    });
  }

  const hasPhishingOrVendorHit =
    vendors.some((v) => v.verdict === "flagged") ||
    findings.some((f) =>
      ["PUNYCODE_HOMOGRAPH", "BRAND_IMPERSONATION_KEYWORDS", "IP_LITERAL_URL"].includes(f.code)
    );

  if (hasPhishingOrVendorHit) {
    items.push({
      title: "Block Malicious / Phishing Domain at DNS & Secure Web Gateway",
      severity: "critical",
      fix: "Sinkhole the domain on internal DNS resolvers, block outbound proxy access, and revoke sessions for any users who visited the URL.",
      snippet: `# Pi-hole / unbound DNS sinkhole\nlocal-zone: "${domain}" always_nxdomain`,
    });
  }

  if (items.length === 0) {
    items.push({
      title: "Maintain Continuous Monitoring & Header Hygiene",
      severity: "low",
      fix: "No critical misconfigurations or threat signals detected. Schedule periodic certificate and header audits.",
    });
  }

  return items;
}

export async function runUrlThreatScan(rawUrl: string): Promise<UrlScanReport> {
  const parsed = validateAndNormalizeUrl(rawUrl);
  const normalizedUrl = parsed.toString();
  const domain = parsed.hostname.toLowerCase();

  // 1. DNS & SSRF check on resolved IPs
  const dnsInfo = await resolveDnsRecords(domain);

  // 2. Live TLS/SSL, HTTP Headers & External Threat Intel in parallel
  const [sslInfo, httpAudit, vendorDetections] = await Promise.all([
    inspectSslCertificate(parsed),
    fetchWithRedirectAudit(parsed),
    queryExternalVendors(normalizedUrl),
  ]);

  // 3. Heuristic Phishing & Misconfiguration Analysis
  const heuristicFindings = analyzeUrlHeuristics(
    parsed,
    sslInfo,
    httpAudit.headers,
    httpAudit.redirectChain
  );

  // 4. Compute composite 0-100 risk score
  let riskScore = heuristicFindings.reduce((sum, f) => sum + f.points, 0);
  const flaggedVendors = vendorDetections.filter((v) => v.verdict === "flagged");
  riskScore += flaggedVendors.length * 45;
  riskScore = Math.max(0, Math.min(100, riskScore));

  let verdict: UrlVerdict = "safe";
  if (riskScore >= 65 || flaggedVendors.length > 0) {
    verdict = "malicious";
  } else if (riskScore >= 25) {
    verdict = "suspicious";
  }

  // 5. MITRE ATT&CK mapping when risk is elevated
  let mitreTactic: string | null = null;
  let mitreTechnique: string | null = null;
  if (verdict !== "safe") {
    const isPhishing = heuristicFindings.some((f) =>
      ["PUNYCODE_HOMOGRAPH", "BRAND_IMPERSONATION_KEYWORDS", "LURE_KEYWORD_COMBO", "URL_SHORTENER"].includes(
        f.code
      )
    );
    if (isPhishing) {
      mitreTactic = "Initial Access";
      mitreTechnique = "T1566.002";
    } else if (flaggedVendors.length > 0) {
      mitreTactic = "Initial Access";
      mitreTechnique = "T1189";
    } else {
      mitreTactic = "Defense Evasion";
      mitreTechnique = "T1573";
    }
  }

  const remediation = buildRemediationChecklist(
    sslInfo,
    httpAudit.headers,
    heuristicFindings,
    vendorDetections,
    domain
  );

  return {
    url: rawUrl.trim(),
    normalizedUrl,
    domain,
    verdict,
    riskScore,
    mitreTactic,
    mitreTechnique,
    dns: dnsInfo,
    ssl: sslInfo,
    headers: httpAudit.headers,
    redirectChain: httpAudit.redirectChain,
    heuristicFindings,
    vendorDetections,
    remediation,
    cached: false,
    scannedAt: new Date().toISOString(),
  };
}
