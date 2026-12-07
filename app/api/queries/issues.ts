import { getDb } from "./connection";
import { reportedIssues, type InsertReportedIssue } from "@db/schema";
import { eq, desc, and, sql } from "drizzle-orm";

export async function findAllIssues(filters?: {
  status?: string;
  priority?: string;
  issueType?: string;
  reportedBy?: number;
}) {
  const db = getDb();
  const conditions = [];

  if (filters?.status) {
    conditions.push(eq(reportedIssues.status, filters.status as any));
  }
  if (filters?.priority) {
    conditions.push(eq(reportedIssues.priority, filters.priority as any));
  }
  if (filters?.issueType) {
    conditions.push(eq(reportedIssues.issueType, filters.issueType as any));
  }
  if (filters?.reportedBy) {
    conditions.push(eq(reportedIssues.reportedBy, filters.reportedBy));
  }

  if (conditions.length > 0) {
    return db.select().from(reportedIssues)
      .where(and(...conditions))
      .orderBy(desc(reportedIssues.createdAt));
  }

  return db.select().from(reportedIssues).orderBy(desc(reportedIssues.createdAt));
}

export async function findIssueById(id: number) {
  const db = getDb();
  const results = await db.select().from(reportedIssues).where(eq(reportedIssues.id, id)).limit(1);
  return results[0] || null;
}

export async function findIssuesByUser(userId: number) {
  const db = getDb();
  return db.select().from(reportedIssues)
    .where(eq(reportedIssues.reportedBy, userId))
    .orderBy(desc(reportedIssues.createdAt));
}

export async function createIssue(data: InsertReportedIssue) {
  const db = getDb();
  const [result] = await db.insert(reportedIssues).values(data).$returningId();
  return findIssueById(result.id);
}

export async function updateIssue(id: number, data: Partial<InsertReportedIssue>) {
  const db = getDb();
  await db.update(reportedIssues).set(data).where(eq(reportedIssues.id, id));
  return findIssueById(id);
}

export async function deleteIssue(id: number) {
  const db = getDb();
  await db.delete(reportedIssues).where(eq(reportedIssues.id, id));
  return { success: true };
}

export async function getIssueStats() {
  const db = getDb();
  const [agg] = await db
    .select({
      total: sql<number>`COUNT(*)`,
      open: sql<number>`COALESCE(SUM(CASE WHEN ${reportedIssues.status} = 'open' THEN 1 ELSE 0 END), 0)`,
      inProgress: sql<number>`COALESCE(SUM(CASE WHEN ${reportedIssues.status} = 'in_progress' THEN 1 ELSE 0 END), 0)`,
      resolved: sql<number>`COALESCE(SUM(CASE WHEN ${reportedIssues.status} = 'resolved' THEN 1 ELSE 0 END), 0)`,
    })
    .from(reportedIssues);

  return {
    total: Number(agg?.total ?? 0),
    open: Number(agg?.open ?? 0),
    inProgress: Number(agg?.inProgress ?? 0),
    resolved: Number(agg?.resolved ?? 0),
  };
}
