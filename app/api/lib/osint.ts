import { getDb } from "../queries/connection";
import { ipReputationCache, type IpReputation } from "@db/schema";
import { eq } from "drizzle-orm";
import { isPrivateIp, isValidIpOrCidr } from "@contracts/validation";
import { env } from "./env";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const HIGH_RISK_PREFIXES = ["185.220.", "45.142.", "91.203.", "198.51.100."];

function stripCidr(ip: string): string {
  return ip.split("/")[0]?.trim() || ip.trim();
}

function heuristicAbuseScore(ip: string): number {
  if (isPrivateIp(ip)) return 0;
  if (HIGH_RISK_PREFIXES.some((prefix) => ip.startsWith(prefix))) {
    return 82;
  }
  // Deterministic fallback score based on octet hash for demo consistency
  const sum = ip.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return 15 + (sum % 45);
}

export async function getCachedIpReputation(ipInput: string): Promise<IpReputation | null> {
  const ip = stripCidr(ipInput);
  if (!isValidIpOrCidr(ip)) return null;
  const db = getDb();
  const rows = await db
    .select()
    .from(ipReputationCache)
    .where(eq(ipReputationCache.ip, ip))
    .limit(1);
  return rows[0] || null;
}

export async function enrichIpAddress(
  ipInput: string,
  forceRefresh = false
): Promise<IpReputation | null> {
  const ip = stripCidr(ipInput);
  if (!isValidIpOrCidr(ip)) return null;

  const db = getDb();

  if (!forceRefresh) {
    const cached = await getCachedIpReputation(ip);
    if (cached && Date.now() - new Date(cached.updatedAt).getTime() < CACHE_TTL_MS) {
      return cached;
    }
  }

  let country = "Unknown";
  let countryCode = "--";
  let asn = "Unknown";
  let isp = "Unknown";
  let abuseScore = heuristicAbuseScore(ip);
  let latitude: number | null = null;
  let longitude: number | null = null;
  let source = "heuristic";

  if (isPrivateIp(ip)) {
    country = "Private Network";
    countryCode = "LAN";
    asn = "RFC1918";
    isp = "Internal Corporate / Local Subnet";
    abuseScore = 0;
    source = "heuristic";
  } else {
    // 1. Free Geo/ASN enrichment via ip-api.com
    try {
      const resp = await fetch(
        `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,countryCode,isp,as,lat,lon`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          status?: string;
          country?: string;
          countryCode?: string;
          isp?: string;
          as?: string;
          lat?: number;
          lon?: number;
        };
        if (data.status === "success") {
          country = data.country || country;
          countryCode = data.countryCode || countryCode;
          isp = data.isp || isp;
          asn = data.as || asn;
          latitude = typeof data.lat === "number" ? data.lat : null;
          longitude = typeof data.lon === "number" ? data.lon : null;
          source = "ip-api";
        }
      }
    } catch {
      // Graceful fallback if offline or rate-limited
    }

    // 2. Optional AbuseIPDB enrichment
    if (env.abuseIpDbKey) {
      try {
        const resp = await fetch(
          `https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(ip)}&maxAgeInDays=90`,
          {
            headers: {
              Accept: "application/json",
              Key: env.abuseIpDbKey,
            },
            signal: AbortSignal.timeout(3500),
          }
        );
        if (resp.ok) {
          const json = (await resp.json()) as {
            data?: {
              abuseConfidenceScore?: number;
              isp?: string;
              countryCode?: string;
            };
          };
          if (json.data) {
            if (typeof json.data.abuseConfidenceScore === "number") {
              abuseScore = json.data.abuseConfidenceScore;
            }
            if (json.data.isp && isp === "Unknown") isp = json.data.isp;
            if (json.data.countryCode && countryCode === "--") {
              countryCode = json.data.countryCode;
            }
            source = source === "ip-api" ? "ip-api+abuseipdb" : "abuseipdb";
          }
        }
      } catch {
        // Fallback to heuristic abuseScore
      }
    }
  }

  const existing = await getCachedIpReputation(ip);
  if (existing) {
    await db
      .update(ipReputationCache)
      .set({
        country,
        countryCode,
        asn,
        isp,
        abuseScore,
        latitude,
        longitude,
        source,
        updatedAt: new Date(),
      })
      .where(eq(ipReputationCache.id, existing.id));
  } else {
    await db.insert(ipReputationCache).values({
      ip,
      country,
      countryCode,
      asn,
      isp,
      abuseScore,
      latitude,
      longitude,
      source,
    });
  }

  return getCachedIpReputation(ip);
}
