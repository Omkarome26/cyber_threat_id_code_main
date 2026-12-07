import { getDb } from "./connection";
import { threats, type InsertThreat } from "@db/schema";
import { eq, desc, and, gte, lte } from "drizzle-orm";

export async function findAllThreats(filters?: {
  severity?: string;
  status?: string;
  threatType?: string;
  mlPrediction?: string;
  startDate?: Date;
  endDate?: Date;
}) {
  const db = getDb();
  const conditions = [];

  if (filters?.severity) {
    conditions.push(eq(threats.severity, filters.severity as "critical" | "high" | "medium" | "low"));
  }
  if (filters?.status) {
    conditions.push(eq(threats.status, filters.status as "active" | "mitigated" | "investigating" | "resolved"));
  }
  if (filters?.threatType) {
    conditions.push(eq(threats.threatType, filters.threatType as any));
  }
  if (filters?.mlPrediction) {
    conditions.push(eq(threats.mlPrediction, filters.mlPrediction as "malicious" | "suspicious" | "benign"));
  }
  if (filters?.startDate) {
    conditions.push(gte(threats.createdAt, filters.startDate));
  }
  if (filters?.endDate) {
    conditions.push(lte(threats.createdAt, filters.endDate));
  }

  if (conditions.length > 0) {
    return db.select().from(threats)
      .where(and(...conditions))
      .orderBy(desc(threats.createdAt));
  }

  return db.select().from(threats).orderBy(desc(threats.createdAt));
}

export async function findThreatById(id: number) {
  const db = getDb();
  const results = await db.select().from(threats).where(eq(threats.id, id)).limit(1);
  return results[0] || null;
}

export async function createThreat(data: InsertThreat) {
  const db = getDb();
  const [result] = await db.insert(threats).values(data).$returningId();
  return findThreatById(result.id);
}

export async function updateThreat(id: number, data: Partial<InsertThreat>) {
  const db = getDb();
  await db.update(threats).set(data).where(eq(threats.id, id));
  return findThreatById(id);
}

export async function deleteThreat(id: number) {
  const db = getDb();
  await db.delete(threats).where(eq(threats.id, id));
  return { success: true };
}

export async function getThreatStats() {
  const db = getDb();
  const allThreats = await db.select().from(threats);

  const total = allThreats.length;
  const critical = allThreats.filter(t => t.severity === "critical").length;
  const high = allThreats.filter(t => t.severity === "high").length;
  const active = allThreats.filter(t => t.status === "active").length;
  const mitigated = allThreats.filter(t => t.status === "mitigated").length;
  const malicious = allThreats.filter(t => t.mlPrediction === "malicious").length;
  const suspicious = allThreats.filter(t => t.mlPrediction === "suspicious").length;

  // Threat type distribution
  const typeDistribution: Record<string, number> = {};
  allThreats.forEach(t => {
    typeDistribution[t.threatType] = (typeDistribution[t.threatType] || 0) + 1;
  });

  // Severity distribution
  const severityDistribution = {
    critical: allThreats.filter(t => t.severity === "critical").length,
    high: allThreats.filter(t => t.severity === "high").length,
    medium: allThreats.filter(t => t.severity === "medium").length,
    low: allThreats.filter(t => t.severity === "low").length,
  };

  // Timeline data (last 7 days)
  const now = new Date();
  const timeline = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split("T")[0];
    const count = allThreats.filter(t => {
      const tDate = new Date(t.createdAt).toISOString().split("T")[0];
      return tDate === dateStr;
    }).length;
    timeline.push({ date: dateStr, count });
  }

  return {
    total,
    critical,
    high,
    active,
    mitigated,
    malicious,
    suspicious,
    typeDistribution,
    severityDistribution,
    timeline,
  };
}
