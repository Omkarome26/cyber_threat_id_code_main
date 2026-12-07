import crypto from "node:crypto";
import { getDb } from "./connection";
import { apiKeys } from "@db/schema";
import { desc, eq } from "drizzle-orm";

function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export async function listApiKeys() {
  const db = getDb();
  return db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      createdBy: apiKeys.createdBy,
      isActive: apiKeys.isActive,
      lastUsedAt: apiKeys.lastUsedAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .orderBy(desc(apiKeys.createdAt));
}

export async function createApiKey(name: string, createdBy: number) {
  const db = getDb();
  const rawKey = `cti_live_${crypto.randomBytes(24).toString("hex")}`;
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = `${rawKey.slice(0, 16)}...`;

  const [inserted] = await db
    .insert(apiKeys)
    .values({
      name,
      keyHash,
      keyPrefix,
      createdBy,
      isActive: true,
    })
    .$returningId();

  return {
    id: inserted.id,
    name,
    keyPrefix,
    rawKey,
  };
}

export async function revokeApiKey(id: number) {
  const db = getDb();
  await db.update(apiKeys).set({ isActive: false }).where(eq(apiKeys.id, id));
  return { success: true };
}

export async function verifyAndTouchApiKey(rawKey: string) {
  const db = getDb();
  const keyHash = hashApiKey(rawKey.trim());
  const rows = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.keyHash, keyHash))
    .limit(1);

  const key = rows[0];
  if (!key || !key.isActive) return null;

  await db
    .update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, key.id));

  return key;
}
