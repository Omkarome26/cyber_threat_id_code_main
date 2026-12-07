import { getDb } from "./connection";
import { users } from "@db/schema";
import { eq, desc, sql } from "drizzle-orm";

export async function findAllUsers() {
  const db = getDb();
  return db.select().from(users).orderBy(desc(users.createdAt));
}

export async function findUserById(id: number) {
  const db = getDb();
  const results = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return results[0] || null;
}

export async function findUserByUnionId(unionId: string) {
  const db = getDb();
  const results = await db.select().from(users).where(eq(users.unionId, unionId)).limit(1);
  return results[0] || null;
}

export async function upsertUser(data: {
  unionId: string;
  name?: string;
  email?: string;
  avatar?: string;
  lastSignInAt?: Date;
}) {
  const db = getDb();

  const existing = await findUserByUnionId(data.unionId);

  if (existing) {
    await db.update(users)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id));
    return findUserByUnionId(data.unionId);
  }

  const [result] = await db.insert(users).values({
    unionId: data.unionId,
    name: data.name,
    email: data.email,
    avatar: data.avatar,
    lastSignInAt: data.lastSignInAt || new Date(),
    role: "analyst",
  }).$returningId();

  return findUserById(result.id);
}

export async function updateUserRole(id: number, role: "analyst" | "responder" | "admin") {
  const db = getDb();
  await db.update(users).set({ role }).where(eq(users.id, id));
  return findUserById(id);
}

export async function updateUserTotp(
  id: number,
  data: { totpSecret?: string | null; totpEnabled?: boolean }
) {
  const db = getDb();
  await db.update(users).set(data).where(eq(users.id, id));
  return findUserById(id);
}

export async function countAdmins(): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(users)
    .where(eq(users.role, "admin"));
  return Number(row?.count ?? 0);
}

export async function getUserStats() {
  const db = getDb();
  const [agg] = await db
    .select({
      total: sql<number>`COUNT(*)`,
      admins: sql<number>`COALESCE(SUM(CASE WHEN ${users.role} = 'admin' THEN 1 ELSE 0 END), 0)`,
      responders: sql<number>`COALESCE(SUM(CASE WHEN ${users.role} = 'responder' THEN 1 ELSE 0 END), 0)`,
      analysts: sql<number>`COALESCE(SUM(CASE WHEN ${users.role} = 'analyst' THEN 1 ELSE 0 END), 0)`,
    })
    .from(users);

  return {
    total: Number(agg?.total ?? 0),
    admins: Number(agg?.admins ?? 0),
    responders: Number(agg?.responders ?? 0),
    analysts: Number(agg?.analysts ?? 0),
    regularUsers: Number(agg?.analysts ?? 0) + Number(agg?.responders ?? 0),
  };
}
