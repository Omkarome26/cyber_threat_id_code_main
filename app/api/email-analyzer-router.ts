import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { emailScans } from "@db/schema";
import { desc, eq } from "drizzle-orm";
import { analyzeEmailHeaders, type EmailAnalysisReport } from "./lib/email-analyzer";
import { createThreat } from "./queries/threats";
import { createAlert } from "./queries/alerts";
import { emitSocEvent } from "./lib/events";
import { recordAuditLog } from "./queries/audit";

export const emailAnalyzerRouter = createRouter({
  analyze: authedQuery
    .input(z.object({ rawHeaders: z.string().trim().min(10, "Paste raw email headers") }))
    .mutation(async ({ ctx, input }) => {
      const report = analyzeEmailHeaders(input.rawHeaders);
      const db = getDb();

      const [inserted] = await db
        .insert(emailScans)
        .values({
          subject: report.subject.slice(0, 255),
          fromDomain: report.fromDomain,
          returnPathDomain: report.returnPathDomain,
          verdict: report.verdict,
          riskScore: report.riskScore,
          reportJson: JSON.stringify(report),
          scannedBy: ctx.user.id,
        })
        .$returningId();

      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "email.analyzed",
        targetType: "email_scan",
        targetId: inserted.id,
        details: `${report.fromDomain || "unknown"} -> ${report.verdict} (${report.riskScore}/100)`,
      });

      return { scanId: inserted.id, report };
    }),

  history: authedQuery.query(async () => {
    const db = getDb();
    return db
      .select({
        id: emailScans.id,
        subject: emailScans.subject,
        fromDomain: emailScans.fromDomain,
        returnPathDomain: emailScans.returnPathDomain,
        verdict: emailScans.verdict,
        riskScore: emailScans.riskScore,
        createdAt: emailScans.createdAt,
      })
      .from(emailScans)
      .orderBy(desc(emailScans.createdAt))
      .limit(20);
  }),

  getById: authedQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(emailScans)
        .where(eq(emailScans.id, input.id))
        .limit(1);
      if (!rows[0]) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Email scan not found" });
      }
      return {
        scanId: rows[0].id,
        report: JSON.parse(rows[0].reportJson) as EmailAnalysisReport,
      };
    }),

  logAsThreat: authedQuery
    .input(z.object({ scanId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(emailScans)
        .where(eq(emailScans.id, input.scanId))
        .limit(1);
      if (!rows[0]) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Email scan not found" });
      }
      const report = JSON.parse(rows[0].reportJson) as EmailAnalysisReport;
      const originIp = report.hops[0]?.ip ?? undefined;
      const severity =
        report.riskScore >= 75
          ? "critical"
          : report.riskScore >= 45
          ? "high"
          : report.riskScore >= 25
          ? "medium"
          : "low";

      const created = await createThreat({
        title: `Phishing Email: ${report.subject.slice(0, 180)}`,
        description: `From: ${report.fromAddress || "-"} | Return-Path: ${report.returnPathAddress || "-"} | SPF=${report.auth.spf}, DKIM=${report.auth.dkim}, DMARC=${report.auth.dmarc}. Flags: ${report.flags.map((f) => f.message).join("; ")}`,
        threatType: "phishing",
        severity,
        sourceIp: originIp,
        port: 25,
        protocol: "SMTP",
        status: "active",
        confidence: Number((report.riskScore / 100).toFixed(2)),
        mlPrediction:
          report.verdict === "malicious"
            ? "malicious"
            : report.verdict === "suspicious"
            ? "suspicious"
            : "benign",
        mitreTactic: report.mitreTactic || "Initial Access",
        mitreTechnique: report.mitreTechnique || "T1566.001",
        reportedBy: ctx.user.id,
      });

      if (created) {
        const alert = await createAlert({
          threatId: created.id,
          title: `${severity.toUpperCase()}: ${created.title}`,
          message: `Email Phishing Analyzer flagged "${report.subject}" (score ${report.riskScore}/100).`,
          severity,
          alertType: "new_threat",
          userId: null,
        });
        emitSocEvent(severity === "critical" ? "critical_alert" : "threat_ingested", {
          threatId: created.id,
          alertId: alert?.id,
          title: created.title,
          severity,
          sourceIp: originIp,
        });
      }

      return created;
    }),
});
