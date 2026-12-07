import { getDb } from "./connection";
import { auditLogs } from "@db/schema";
import { desc } from "drizzle-orm";

export async function recordAuditLog(params: {
  actorId?: number | null;
  actorName?: string | null;
  action: string;
  targetType: string;
  targetId?: string | number | null;
  details?: string;
}) {
  try {
    const db = getDb();
    await db.insert(auditLogs).values({
      actorId: params.actorId ?? null,
      actorName: params.actorName ?? "System",
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId !== undefined && params.targetId !== null ? String(params.targetId) : null,
      details: params.details ?? null,
    });
  } catch (err) {
    console.warn("[audit] Failed to record audit log", err);
  }
}

export async function findRecentAuditLogs(limit = 50) {
  const db = getDb();
  return db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
}
