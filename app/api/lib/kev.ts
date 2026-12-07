import { getDb } from "../queries/connection";
import { cisaKevCache } from "@db/schema";
import { desc, sql } from "drizzle-orm";

const KEV_FEED_URL =
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
const KEV_TTL_MS = 12 * 60 * 60 * 1000;

const OFFLINE_FALLBACK_KEV = [
  {
    cveId: "CVE-2024-3400",
    vendorProject: "Palo Alto Networks",
    product: "PAN-OS",
    vulnerabilityName: "Palo Alto Networks PAN-OS GlobalProtect Command Injection Vulnerability",
    dateAdded: "2024-04-12",
    dueDate: "2024-04-19",
    knownRansomwareCampaignUse: "Unknown",
    shortDescription: "OS command injection vulnerability in GlobalProtect feature allowing unauthenticated root execution.",
    requiredAction: "Apply vendor hotfix and enable Threat Prevention signatures.",
  },
  {
    cveId: "CVE-2024-21887",
    vendorProject: "Ivanti",
    product: "Connect Secure and Policy Secure",
    vulnerabilityName: "Ivanti Connect Secure and Policy Secure Command Injection Vulnerability",
    dateAdded: "2024-01-10",
    dueDate: "2024-01-31",
    knownRansomwareCampaignUse: "Known",
    shortDescription: "Command injection in web components enabling arbitrary command execution.",
    requiredAction: "Apply mitigations and patches per Ivanti advisory.",
  },
  {
    cveId: "CVE-2023-4966",
    vendorProject: "Citrix",
    product: "NetScaler ADC and NetScaler Gateway",
    vulnerabilityName: "Citrix Bleed Buffer Overflow Vulnerability",
    dateAdded: "2023-10-18",
    dueDate: "2023-11-08",
    knownRansomwareCampaignUse: "Known",
    shortDescription: "Sensitive information disclosure allowing session token hijacking.",
    requiredAction: "Upgrade NetScaler firmware and terminate all active ICA/PCoIP sessions.",
  },
  {
    cveId: "CVE-2023-34362",
    vendorProject: "Progress",
    product: "MOVEit Transfer",
    vulnerabilityName: "Progress MOVEit Transfer SQL Injection Vulnerability",
    dateAdded: "2023-06-02",
    dueDate: "2023-06-23",
    knownRansomwareCampaignUse: "Known",
    shortDescription: "SQL injection in MOVEit Transfer web application exploited by Cl0p ransomware.",
    requiredAction: "Apply patched release and audit instance for unauthorized webshells.",
  },
  {
    cveId: "CVE-2021-44228",
    vendorProject: "Apache",
    product: "Log4j2",
    vulnerabilityName: "Apache Log4j2 Remote Code Execution Vulnerability (Log4Shell)",
    dateAdded: "2021-12-10",
    dueDate: "2021-12-24",
    knownRansomwareCampaignUse: "Known",
    shortDescription: "JNDI lookup RCE in Log4j2 affecting Java applications.",
    requiredAction: "Upgrade Log4j2 to 2.17.1+ and block outbound LDAP/RMI egress.",
  },
];

interface CisaFeedPayload {
  vulnerabilities?: Array<{
    cveID: string;
    vendorProject: string;
    product: string;
    vulnerabilityName: string;
    dateAdded: string;
    dueDate: string;
    knownRansomwareCampaignUse: string;
    shortDescription: string;
    requiredAction: string;
  }>;
}

export async function refreshKevCache(force = false): Promise<{
  source: "cisa_live" | "cache" | "offline_fallback";
  count: number;
}> {
  const db = getDb();

  if (!force) {
    const [latest] = await db
      .select({
        count: sql<number>`COUNT(*)`,
        newest: sql<Date | null>`MAX(${cisaKevCache.fetchedAt})`,
      })
      .from(cisaKevCache);

    const count = Number(latest?.count ?? 0);
    const newestMs = latest?.newest ? new Date(latest.newest).getTime() : 0;
    if (count > 0 && Date.now() - newestMs < KEV_TTL_MS) {
      return { source: "cache", count };
    }
  }

  try {
    const resp = await fetch(KEV_FEED_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });

    if (resp.ok) {
      const json = (await resp.json()) as CisaFeedPayload;
      const vulns = (json.vulnerabilities ?? [])
        .sort((a, b) => (b.dateAdded || "").localeCompare(a.dateAdded || ""))
        .slice(0, 100);

      if (vulns.length > 0) {
        const now = new Date();
        for (const v of vulns) {
          await db
            .insert(cisaKevCache)
            .values({
              cveId: v.cveID,
              vendorProject: v.vendorProject || "Unknown",
              product: v.product || "Unknown",
              vulnerabilityName: v.vulnerabilityName || v.cveID,
              dateAdded: v.dateAdded || null,
              dueDate: v.dueDate || null,
              knownRansomwareCampaignUse: v.knownRansomwareCampaignUse || "Unknown",
              shortDescription: v.shortDescription || null,
              requiredAction: v.requiredAction || null,
              fetchedAt: now,
            })
            .onDuplicateKeyUpdate({
              set: {
                vendorProject: v.vendorProject || "Unknown",
                product: v.product || "Unknown",
                vulnerabilityName: v.vulnerabilityName || v.cveID,
                dateAdded: v.dateAdded || null,
                dueDate: v.dueDate || null,
                knownRansomwareCampaignUse: v.knownRansomwareCampaignUse || "Unknown",
                shortDescription: v.shortDescription || null,
                requiredAction: v.requiredAction || null,
                fetchedAt: now,
              },
            });
        }
        return { source: "cisa_live", count: vulns.length };
      }
    }
  } catch {
    // Graceful fallback if offline
  }

  const [existing] = await db.select({ count: sql<number>`COUNT(*)` }).from(cisaKevCache);
  if (Number(existing?.count ?? 0) === 0) {
    const now = new Date();
    for (const item of OFFLINE_FALLBACK_KEV) {
      await db
        .insert(cisaKevCache)
        .values({ ...item, fetchedAt: now })
        .onDuplicateKeyUpdate({ set: { fetchedAt: now } });
    }
  }

  return { source: "offline_fallback", count: OFFLINE_FALLBACK_KEV.length };
}

export async function listCachedKevs(limit = 50) {
  const db = getDb();
  return db
    .select()
    .from(cisaKevCache)
    .orderBy(desc(cisaKevCache.dateAdded), desc(cisaKevCache.id))
    .limit(limit);
}
