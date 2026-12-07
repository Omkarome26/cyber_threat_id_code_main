import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { hashScans } from "@db/schema";
import { and, desc, eq, gte } from "drizzle-orm";
import { detectHashType, runHashCheck, type HashScanReport } from "./lib/hash-checker";
import { createThreat } from "./queries/threats";
import { createAlert } from "./queries/alerts";
import { emitSocEvent } from "./lib/events";
import { dispatchWebhookNotification } from "./lib/webhook";
import { recordAuditLog } from "./queries/audit";

export const hashRouter = createRouter({
  check: authedQuery
    .input(
      z.object({
        hash: z.string().trim().min(32).max(128),
        fileName: z.string().trim().max(255).optional(),
        fileSize: z.number().int().nonnegative().optional(),
        forceRefresh: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const cleanHash = input.hash.trim().toLowerCase();
      const hashType = detectHashType(cleanHash);
      if (!hashType) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid hash format. Expected MD5 (32), SHA-1 (40), or SHA-256 (64) hex characters.",
        });
      }

      const db = getDb();
      if (!input.forceRefresh) {
        const cutoff = new Date(Date.now() - 12 * 60 * 60 * 1000);
        const cached = await db
          .select()
          .from(hashScans)
          .where(and(eq(hashScans.hash, cleanHash), gte(hashScans.createdAt, cutoff)))
          .orderBy(desc(hashScans.createdAt))
          .limit(1);

        if (cached[0]) {
          const parsed = JSON.parse(cached[0].reportJson) as HashScanReport;
          return { scanId: cached[0].id, report: { ...parsed, cached: true } };
        }
      }

      const report = await runHashCheck({
        hash: cleanHash,
        fileName: input.fileName,
        fileSize: input.fileSize,
      });

      const [inserted] = await db
        .insert(hashScans)
        .values({
          hash: report.hash,
          hashType: report.hashType,
          fileName: report.fileName ?? null,
          fileSize: report.fileSize ?? null,
          verdict: report.verdict,
          riskScore: report.riskScore,
          family: report.family,
          reportJson: JSON.stringify(report),
          scannedBy: ctx.user.id,
        })
        .$returningId();

      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "hash.checked",
        targetType: "hash_scan",
        targetId: inserted.id,
        details: `${report.hashType.toUpperCase()} ${report.hash.slice(0, 16)}... -> ${report.verdict}`,
      });

      return { scanId: inserted.id, report };
    }),

  history: authedQuery.query(async () => {
    const db = getDb();
    return db
      .select({
        id: hashScans.id,
        hash: hashScans.hash,
        hashType: hashScans.hashType,
        fileName: hashScans.fileName,
        fileSize: hashScans.fileSize,
        verdict: hashScans.verdict,
        riskScore: hashScans.riskScore,
        family: hashScans.family,
        createdAt: hashScans.createdAt,
      })
      .from(hashScans)
      .orderBy(desc(hashScans.createdAt))
      .limit(25);
  }),

  logAsThreat: authedQuery
    .input(z.object({ scanId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(hashScans)
        .where(eq(hashScans.id, input.scanId))
        .limit(1);
      const scan = rows[0];
      if (!scan) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Hash scan not found" });
      }

      const severity =
        scan.riskScore >= 80
          ? "critical"
          : scan.riskScore >= 45
          ? "high"
          : scan.riskScore >= 20
          ? "medium"
          : "low";

      const created = await createThreat({
        title: `Malware Hash: ${scan.family || scan.fileName || scan.hash.slice(0, 16)}`,
        description: `${scan.hashType.toUpperCase()} digest: ${scan.hash}${
          scan.fileName ? ` | File: ${scan.fileName}` : ""
        }${scan.family ? ` | Family: ${scan.family}` : ""}`,
        threatType: "malware",
        severity,
        status: "active",
        confidence: Number((scan.riskScore / 100).toFixed(2)),
        mlPrediction:
          scan.verdict === "malicious"
            ? "malicious"
            : scan.verdict === "suspicious"
            ? "suspicious"
            : "benign",
        mitreTactic: "Execution",
        mitreTechnique: "T1204.002",
        reportedBy: ctx.user.id,
      });

      if (created) {
        const alert = await createAlert({
          threatId: created.id,
          title: `${severity.toUpperCase()}: ${created.title}`,
          message: `Zero-upload Hash Checker escalated ${scan.hashType.toUpperCase()} (${scan.hash.slice(0, 16)}...) with verdict "${scan.verdict}".`,
          severity,
          alertType: "new_threat",
          userId: null,
        });

        emitSocEvent(severity === "critical" ? "critical_alert" : "threat_ingested", {
          threatId: created.id,
          alertId: alert?.id,
          title: created.title,
          severity,
        });

        if (severity === "critical") {
          void dispatchWebhookNotification({
            title: created.title,
            severity,
            message: created.description || scan.hash,
            mitreTechnique: created.mitreTechnique,
          });
        }
      }

      return created;
    }),
});
