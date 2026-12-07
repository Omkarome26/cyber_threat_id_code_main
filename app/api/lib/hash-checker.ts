import { env } from "./env";

export type HashType = "md5" | "sha1" | "sha256";
export type HashVerdict = "clean" | "suspicious" | "malicious" | "unknown";

export interface HashVendorResult {
  provider: "Local Signature Cache" | "MalwareBazaar" | "VirusTotal";
  status: "queried" | "not_configured" | "error";
  verdict: HashVerdict;
  details: string;
}

export interface HashScanReport {
  hash: string;
  hashType: HashType;
  fileName?: string | null;
  fileSize?: number | null;
  verdict: HashVerdict;
  riskScore: number;
  family: string | null;
  vendors: HashVendorResult[];
  remediation: string[];
  cached: boolean;
  scannedAt: string;
}

// Well-known local test & threat signatures (zero upload, instant local match)
const KNOWN_SIGNATURES: Record<
  string,
  { verdict: HashVerdict; riskScore: number; family: string; details: string }
> = {
  // EICAR Standard Anti-Virus Test File (SHA-256, SHA-1, MD5)
  "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f": {
    verdict: "malicious",
    riskScore: 95,
    family: "EICAR-Test-File",
    details: "Matches standard EICAR anti-malware test signature (SHA-256).",
  },
  "3395856ce81f2b7382dee72602f798b642f14140": {
    verdict: "malicious",
    riskScore: 95,
    family: "EICAR-Test-File",
    details: "Matches standard EICAR anti-malware test signature (SHA-1).",
  },
  "44d88612fea8a8f36de82e1278abb02f": {
    verdict: "malicious",
    riskScore: 95,
    family: "EICAR-Test-File",
    details: "Matches standard EICAR anti-malware test signature (MD5).",
  },
  // WannaCry sample hash (publicly documented IOC)
  "ed01ebfbc9eb5bbea545af4d01bf5f1071661840480439c6e5babe8e080e41aa": {
    verdict: "malicious",
    riskScore: 99,
    family: "WannaCry Ransomware",
    details: "Matches documented WannaCry ransomware binary SHA-256.",
  },
};

export function detectHashType(rawHash: string): HashType | null {
  const clean = rawHash.trim().toLowerCase();
  if (/^[a-f0-9]{64}$/.test(clean)) return "sha256";
  if (/^[a-f0-9]{40}$/.test(clean)) return "sha1";
  if (/^[a-f0-9]{32}$/.test(clean)) return "md5";
  return null;
}

export async function runHashCheck(params: {
  hash: string;
  fileName?: string;
  fileSize?: number;
}): Promise<HashScanReport> {
  const hash = params.hash.trim().toLowerCase();
  const hashType = detectHashType(hash);
  if (!hashType) {
    throw new Error("Invalid hash format. Provide a valid MD5 (32), SHA-1 (40), or SHA-256 (64) hex digest.");
  }

  const vendors: HashVendorResult[] = [];
  let verdict: HashVerdict = "unknown";
  let riskScore = 10;
  let family: string | null = null;

  const localHit = KNOWN_SIGNATURES[hash];
  if (localHit) {
    verdict = localHit.verdict;
    riskScore = localHit.riskScore;
    family = localHit.family;
    vendors.push({
      provider: "Local Signature Cache",
      status: "queried",
      verdict: localHit.verdict,
      details: localHit.details,
    });
  } else {
    vendors.push({
      provider: "Local Signature Cache",
      status: "queried",
      verdict: "clean",
      details: "No local known-malware signature matched.",
    });
  }

  // MalwareBazaar lookup (optional MALWAREBAZAAR_API_KEY)
  if (!env.malwareBazaarApiKey) {
    vendors.push({
      provider: "MalwareBazaar",
      status: "not_configured",
      verdict: "unknown",
      details: "Set MALWAREBAZAAR_API_KEY in .env to enable live MalwareBazaar hash lookups.",
    });
  } else {
    try {
      const body = new URLSearchParams({ query: "get_info", hash });
      const resp = await fetch("https://mb-api.abuse.ch/api/v1/", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Auth-Key": env.malwareBazaarApiKey,
        },
        body: body.toString(),
        signal: AbortSignal.timeout(4500),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          query_status?: string;
          data?: Array<{ signature?: string; file_type?: string }>;
        };
        if (json.query_status === "ok" && json.data && json.data.length > 0) {
          const hit = json.data[0];
          family = hit.signature || family || "MalwareBazaar Sample";
          verdict = "malicious";
          riskScore = Math.max(riskScore, 92);
          vendors.push({
            provider: "MalwareBazaar",
            status: "queried",
            verdict: "malicious",
            details: `Matched family: ${family} (${hit.file_type || "unknown type"})`,
          });
        } else {
          vendors.push({
            provider: "MalwareBazaar",
            status: "queried",
            verdict: "clean",
            details: "Hash not present in MalwareBazaar sample database.",
          });
        }
      } else {
        vendors.push({
          provider: "MalwareBazaar",
          status: "error",
          verdict: "unknown",
          details: `HTTP ${resp.status} from MalwareBazaar API`,
        });
      }
    } catch (err) {
      vendors.push({
        provider: "MalwareBazaar",
        status: "error",
        verdict: "unknown",
        details: err instanceof Error ? err.message : "MalwareBazaar lookup failed",
      });
    }
  }

  // VirusTotal lookup (optional VIRUSTOTAL_API_KEY)
  if (!env.virusTotalApiKey) {
    vendors.push({
      provider: "VirusTotal",
      status: "not_configured",
      verdict: "unknown",
      details: "Set VIRUSTOTAL_API_KEY in .env to enable live VirusTotal file hash lookups.",
    });
  } else {
    try {
      const resp = await fetch(`https://www.virustotal.com/api/v3/files/${hash}`, {
        headers: { "x-apikey": env.virusTotalApiKey },
        signal: AbortSignal.timeout(4500),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          data?: {
            attributes?: {
              popular_threat_classification?: { suggested_threat_label?: string };
              last_analysis_stats?: { malicious?: number; suspicious?: number; harmless?: number };
            };
          };
        };
        const stats = json.data?.attributes?.last_analysis_stats;
        const mal = stats?.malicious ?? 0;
        const susp = stats?.suspicious ?? 0;
        const label =
          json.data?.attributes?.popular_threat_classification?.suggested_threat_label || null;

        if (mal > 0) {
          verdict = "malicious";
          riskScore = Math.max(riskScore, Math.min(99, 65 + mal));
          family = family || label;
          vendors.push({
            provider: "VirusTotal",
            status: "queried",
            verdict: "malicious",
            details: `${mal} malicious, ${susp} suspicious engine detections${label ? ` (${label})` : ""}`,
          });
        } else if (susp > 0) {
          if (verdict !== "malicious") verdict = "suspicious";
          riskScore = Math.max(riskScore, 45);
          vendors.push({
            provider: "VirusTotal",
            status: "queried",
            verdict: "suspicious",
            details: `0 malicious, ${susp} suspicious detections`,
          });
        } else {
          if (verdict === "unknown") {
            verdict = "clean";
            riskScore = 5;
          }
          vendors.push({
            provider: "VirusTotal",
            status: "queried",
            verdict: "clean",
            details: "0 malicious or suspicious detections on VirusTotal.",
          });
        }
      } else if (resp.status === 404) {
        vendors.push({
          provider: "VirusTotal",
          status: "queried",
          verdict: "unknown",
          details: "Hash not previously submitted to VirusTotal.",
        });
      } else {
        vendors.push({
          provider: "VirusTotal",
          status: "error",
          verdict: "unknown",
          details: `HTTP ${resp.status} from VirusTotal API`,
        });
      }
    } catch (err) {
      vendors.push({
        provider: "VirusTotal",
        status: "error",
        verdict: "unknown",
        details: err instanceof Error ? err.message : "VirusTotal lookup failed",
      });
    }
  }

  const remediation =
    verdict === "malicious"
      ? [
          "Isolate any endpoint containing this file via EDR/network quarantine immediately.",
          `Add ${hashType.toUpperCase()} (${hash}) to your EDR/AV blocklist across all endpoints.`,
          "Hunt for parent processes, persistence keys, and outbound C2 connections created around file drop time.",
        ]
      : verdict === "suspicious"
      ? [
          "Detonate sample in an isolated sandbox before permitting execution.",
          "Inspect digital signature and origin email/download URL.",
        ]
      : [
          "No malware hits detected across queried sources. If file origin is untrusted, keep monitoring with EDR.",
        ];

  return {
    hash,
    hashType,
    fileName: params.fileName ?? null,
    fileSize: params.fileSize ?? null,
    verdict,
    riskScore,
    family,
    vendors,
    remediation,
    cached: false,
    scannedAt: new Date().toISOString(),
  };
}
