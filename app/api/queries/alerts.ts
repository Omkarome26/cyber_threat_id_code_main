import { getDb } from "./connection";
import { alerts, type InsertAlert } from "@db/schema";
import { eq, desc, and } from "drizzle-orm";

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
  if (filters?.userId) {
    conditions.push(eq(alerts.userId, filters.userId));
  }

  if (conditions.length > 0) {
    return db.select().from(alerts)
      .where(and(...conditions))
      .orderBy(desc(alerts.createdAt));
  }

  return db.select().from(alerts).orderBy(desc(alerts.createdAt));
}

export async function findUnreadAlerts(userId?: number) {
  const db = getDb();
  if (userId) {
    return db.select().from(alerts)
      .where(and(eq(alerts.isRead, false), eq(alerts.userId, userId)))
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
  if (userId) {
    await db.update(alerts).set({ isRead: true })
      .where(and(eq(alerts.isRead, false), eq(alerts.userId, userId)));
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

export async function getAlertStats() {
  const db = getDb();
  const allAlerts = await db.select().from(alerts);

  const total = allAlerts.length;
  const unread = allAlerts.filter(a => !a.isRead).length;
  const critical = allAlerts.filter(a => a.severity === "critical").length;
  const high = allAlerts.filter(a => a.severity === "high").length;

  return { total, unread, critical, high };
}
