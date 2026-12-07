import { getDb } from "./connection";
import { alerts, type InsertAlert } from "@db/schema";
import { eq, desc, and, or, isNull, sql } from "drizzle-orm";

function userAlertScope(userId: number) {
  return or(isNull(alerts.userId), eq(alerts.userId, userId));
}

export async function findAllAlerts(filters?: {
  severity?: string;
  isRead?: boolean;
  userId?: number;
}) {
  const db = getDb();
  const conditions = [];

  if (filters?.severity) {
    conditions.push(eq(alerts.severity, filters.severity as "critical" | "high" | "medium" | "low"));
  }
  if (filters?.isRead !== undefined) {
    conditions.push(eq(alerts.isRead, filters.isRead));
  }
  if (filters?.userId !== undefined) {
    conditions.push(userAlertScope(filters.userId));
  }

  if (conditions.length > 0) {
    return db.select().from(alerts)
      .where(and(...conditions))
      .orderBy(desc(alerts.createdAt));
  }

  return db.select().from(alerts).orderBy(desc(alerts.createdAt));
}

export async function findAlertById(id: number) {
  const db = getDb();
  const rows = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
  return rows[0] || null;
}

export async function findUnreadAlerts(userId?: number) {
  const db = getDb();
  if (userId !== undefined) {
    return db.select().from(alerts)
      .where(and(eq(alerts.isRead, false), userAlertScope(userId)))
      .orderBy(desc(alerts.createdAt));
  }
  return db.select().from(alerts)
    .where(eq(alerts.isRead, false))
    .orderBy(desc(alerts.createdAt));
}

export async function markAlertAsRead(id: number) {
  const db = getDb();
  await db.update(alerts).set({ isRead: true }).where(eq(alerts.id, id));
  return { success: true };
}

export async function markAllAlertsAsRead(userId?: number) {
  const db = getDb();
  if (userId !== undefined) {
    await db.update(alerts).set({ isRead: true })
      .where(and(eq(alerts.isRead, false), userAlertScope(userId)));
  } else {
    await db.update(alerts).set({ isRead: true })
      .where(eq(alerts.isRead, false));
  }
  return { success: true };
}

export async function createAlert(data: InsertAlert) {
  const db = getDb();
  const [result] = await db.insert(alerts).values(data).$returningId();
  const all = await db.select().from(alerts).where(eq(alerts.id, result.id)).limit(1);
  return all[0];
}

export async function deleteAlert(id: number) {
  const db = getDb();
  await db.delete(alerts).where(eq(alerts.id, id));
  return { success: true };
}

export async function getAlertStats(userId?: number) {
  const db = getDb();
  const baseQuery = db
    .select({
      total: sql<number>`COUNT(*)`,
      unread: sql<number>`COALESCE(SUM(CASE WHEN ${alerts.isRead} = false THEN 1 ELSE 0 END), 0)`,
      critical: sql<number>`COALESCE(SUM(CASE WHEN ${alerts.severity} = 'critical' THEN 1 ELSE 0 END), 0)`,
      high: sql<number>`COALESCE(SUM(CASE WHEN ${alerts.severity} = 'high' THEN 1 ELSE 0 END), 0)`,
    })
    .from(alerts);

  const [agg] = userId !== undefined
    ? await baseQuery.where(userAlertScope(userId))
    : await baseQuery;

  return {
    total: Number(agg?.total ?? 0),
    unread: Number(agg?.unread ?? 0),
    critical: Number(agg?.critical ?? 0),
    high: Number(agg?.high ?? 0),
  };
}
