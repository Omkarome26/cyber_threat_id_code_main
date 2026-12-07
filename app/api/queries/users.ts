import { getDb } from "./connection";
import { users } from "@db/schema";
import { eq, desc } from "drizzle-orm";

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
    role: "user",
  }).$returningId();

  return findUserById(result.id);
}

export async function updateUserRole(id: number, role: "user" | "admin") {
  const db = getDb();
  await db.update(users).set({ role }).where(eq(users.id, id));
  return findUserById(id);
}

export async function getUserStats() {
  const db = getDb();
  const allUsers = await db.select().from(users);

  const total = allUsers.length;
  const admins = allUsers.filter(u => u.role === "admin").length;
  const regularUsers = allUsers.filter(u => u.role === "user").length;

  return { total, admins, regularUsers };
}
