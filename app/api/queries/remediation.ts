import { getDb } from "./connection";
import { threatRemediationProgress } from "@db/schema";
import { and, eq } from "drizzle-orm";

export async function getRemediationProgress(threatId: number) {
  const db = getDb();
  return db
    .select()
    .from(threatRemediationProgress)
    .where(eq(threatRemediationProgress.threatId, threatId));
}

export async function setRemediationStep(params: {
  threatId: number;
  stepNumber: number;
  completed: boolean;
  userId: number;
}) {
  const db = getDb();
  const existing = await db
    .select()
    .from(threatRemediationProgress)
    .where(
      and(
        eq(threatRemediationProgress.threatId, params.threatId),
        eq(threatRemediationProgress.stepNumber, params.stepNumber)
      )
    )
    .limit(1);

  if (existing[0]) {
    await db
      .update(threatRemediationProgress)
      .set({
        completed: params.completed,
        completedBy: params.userId,
        updatedAt: new Date(),
      })
      .where(eq(threatRemediationProgress.id, existing[0].id));
  } else {
    await db.insert(threatRemediationProgress).values({
      threatId: params.threatId,
      stepNumber: params.stepNumber,
      completed: params.completed,
      completedBy: params.userId,
    });
  }

  return getRemediationProgress(params.threatId);
}
