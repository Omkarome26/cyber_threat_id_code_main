import { getDb } from "./connection";
import { urlScans } from "@db/schema";
import { and, desc, eq, gte, sql } from "drizzle-orm";

export async function findRecentCachedUrlScan(normalizedUrl: string, maxAgeMinutes = 10) {
  const db = getDb();
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60 * 1000);
  const rows = await db
    .select()
    .from(urlScans)
    .where(and(eq(urlScans.normalizedUrl, normalizedUrl), gte(urlScans.createdAt, cutoff)))
    .orderBy(desc(urlScans.createdAt))
    .limit(1);
  return rows[0] || null;
}

export async function saveUrlScan(data: {
  url: string;
  normalizedUrl: string;
  domain: string;
  verdict: "safe" | "suspicious" | "malicious";
  riskScore: number;
  headersGrade: string;
  sslValid: boolean;
  mitreTactic: string | null;
  mitreTechnique: string | null;
  reportJson: string;
  scannedBy: number;
}) {
  const db = getDb();
  const [inserted] = await db.insert(urlScans).values(data).$returningId();
  return findUrlScanById(inserted.id);
}

export async function findUrlScanById(id: number) {
  const db = getDb();
  const rows = await db.select().from(urlScans).where(eq(urlScans.id, id)).limit(1);
  return rows[0] || null;
}

export async function findUrlScansPaginated(page = 1, pageSize = 10) {
  const db = getDb();
  const offset = (page - 1) * pageSize;

  const [countRow] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(urlScans);

  const items = await db
    .select({
      id: urlScans.id,
      url: urlScans.url,
      normalizedUrl: urlScans.normalizedUrl,
      domain: urlScans.domain,
      verdict: urlScans.verdict,
      riskScore: urlScans.riskScore,
      headersGrade: urlScans.headersGrade,
      sslValid: urlScans.sslValid,
      mitreTactic: urlScans.mitreTactic,
      mitreTechnique: urlScans.mitreTechnique,
      createdAt: urlScans.createdAt,
    })
    .from(urlScans)
    .orderBy(desc(urlScans.createdAt))
    .limit(pageSize)
    .offset(offset);

  return {
    items,
    total: Number(countRow?.count ?? 0),
    page,
    pageSize,
  };
}
