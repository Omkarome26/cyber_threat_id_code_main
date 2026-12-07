import { getDb } from "./connection";
import { threats, networkLogs, type InsertThreat, type InsertNetworkLog } from "@db/schema";
import { eq, desc, and, gte, lte, sql } from "drizzle-orm";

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

export async function createNetworkLog(data: InsertNetworkLog) {
  const db = getDb();
  const [result] = await db.insert(networkLogs).values(data).$returningId();
  return result.id;
}

export async function findRecentDetectionFeed(limit = 15) {
  const db = getDb();
  const rows = await db
    .select()
    .from(threats)
    .orderBy(desc(threats.createdAt))
    .limit(limit);
  return rows;
}

export async function getThreatStats() {
  const db = getDb();

  const [agg] = await db
    .select({
      total: sql<number>`COUNT(*)`,
      critical: sql<number>`COALESCE(SUM(CASE WHEN ${threats.severity} = 'critical' THEN 1 ELSE 0 END), 0)`,
      high: sql<number>`COALESCE(SUM(CASE WHEN ${threats.severity} = 'high' THEN 1 ELSE 0 END), 0)`,
      medium: sql<number>`COALESCE(SUM(CASE WHEN ${threats.severity} = 'medium' THEN 1 ELSE 0 END), 0)`,
      low: sql<number>`COALESCE(SUM(CASE WHEN ${threats.severity} = 'low' THEN 1 ELSE 0 END), 0)`,
      active: sql<number>`COALESCE(SUM(CASE WHEN ${threats.status} = 'active' THEN 1 ELSE 0 END), 0)`,
      mitigated: sql<number>`COALESCE(SUM(CASE WHEN ${threats.status} = 'mitigated' THEN 1 ELSE 0 END), 0)`,
      investigating: sql<number>`COALESCE(SUM(CASE WHEN ${threats.status} = 'investigating' THEN 1 ELSE 0 END), 0)`,
      resolved: sql<number>`COALESCE(SUM(CASE WHEN ${threats.status} = 'resolved' THEN 1 ELSE 0 END), 0)`,
      malicious: sql<number>`COALESCE(SUM(CASE WHEN ${threats.mlPrediction} = 'malicious' THEN 1 ELSE 0 END), 0)`,
      suspicious: sql<number>`COALESCE(SUM(CASE WHEN ${threats.mlPrediction} = 'suspicious' THEN 1 ELSE 0 END), 0)`,
      avgConfidence: sql<number>`COALESCE(AVG(${threats.confidence}), 0)`,
    })
    .from(threats);

  const typeRows = await db
    .select({
      threatType: threats.threatType,
      count: sql<number>`COUNT(*)`,
    })
    .from(threats)
    .groupBy(threats.threatType);

  const typeDistribution: Record<string, number> = {};
  for (const row of typeRows) {
    typeDistribution[row.threatType] = Number(row.count);
  }

  const tacticRows = await db
    .select({
      tactic: threats.mitreTactic,
      count: sql<number>`COUNT(*)`,
    })
    .from(threats)
    .groupBy(threats.mitreTactic);

  const mitreTacticDistribution: Record<string, number> = {};
  for (const row of tacticRows) {
    if (row.tactic) {
      mitreTacticDistribution[row.tactic] = Number(row.count);
    }
  }

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const timelineRows = await db
    .select({
      day: sql<string>`DATE_FORMAT(${threats.createdAt}, '%Y-%m-%d')`,
      count: sql<number>`COUNT(*)`,
    })
    .from(threats)
    .where(gte(threats.createdAt, sevenDaysAgo))
    .groupBy(sql`DATE_FORMAT(${threats.createdAt}, '%Y-%m-%d')`);

  const dayMap = new Map<string, number>();
  for (const r of timelineRows) {
    dayMap.set(r.day, Number(r.count));
  }

  const now = new Date();
  const timeline: Array<{ date: string; count: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split("T")[0];
    timeline.push({ date: dateStr, count: dayMap.get(dateStr) ?? 0 });
  }

  return {
    total: Number(agg?.total ?? 0),
    critical: Number(agg?.critical ?? 0),
    high: Number(agg?.high ?? 0),
    active: Number(agg?.active ?? 0),
    mitigated: Number(agg?.mitigated ?? 0),
    investigating: Number(agg?.investigating ?? 0),
    resolved: Number(agg?.resolved ?? 0),
    malicious: Number(agg?.malicious ?? 0),
    suspicious: Number(agg?.suspicious ?? 0),
    avgConfidence: Number(Number(agg?.avgConfidence ?? 0).toFixed(2)),
    typeDistribution,
    mitreTacticDistribution,
    severityDistribution: {
      critical: Number(agg?.critical ?? 0),
      high: Number(agg?.high ?? 0),
      medium: Number(agg?.medium ?? 0),
      low: Number(agg?.low ?? 0),
    },
    timeline,
  };
}
