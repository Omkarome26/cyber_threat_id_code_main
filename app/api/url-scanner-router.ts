import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import {
  runUrlThreatScan,
  validateAndNormalizeUrl,
  type UrlScanReport,
} from "./lib/url-scanner";
import {
  findRecentCachedUrlScan,
  findUrlScanById,
  findUrlScansPaginated,
  saveUrlScan,
} from "./queries/url-scans";
import { createThreat } from "./queries/threats";
import { createAlert } from "./queries/alerts";
import { enrichIpAddress } from "./lib/osint";
import { emitSocEvent } from "./lib/events";
import { dispatchWebhookNotification } from "./lib/webhook";
import { recordAuditLog } from "./queries/audit";

export const urlScannerRouter = createRouter({
  scan: authedQuery
    .input(
      z.object({
        url: z.string().trim().min(1, "URL is required").max(1000),
        forceRefresh: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      let normalized: URL;
      try {
        normalized = validateAndNormalizeUrl(input.url);
      } catch (err) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err instanceof Error ? err.message : "Invalid URL",
        });
      }

      if (!input.forceRefresh) {
        const cached = await findRecentCachedUrlScan(normalized.toString(), 10);
        if (cached) {
          const parsedReport = JSON.parse(cached.reportJson) as UrlScanReport;
          return {
            scanId: cached.id,
            report: { ...parsedReport, cached: true },
          };
        }
      }

      let report: UrlScanReport;
      try {
        report = await runUrlThreatScan(input.url);
      } catch (err) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err instanceof Error ? err.message : "URL scan failed",
        });
      }

      const saved = await saveUrlScan({
        url: report.url,
        normalizedUrl: report.normalizedUrl,
        domain: report.domain,
        verdict: report.verdict,
        riskScore: report.riskScore,
        headersGrade: report.headers.grade,
        sslValid: report.ssl.valid,
        mitreTactic: report.mitreTactic,
        mitreTechnique: report.mitreTechnique,
        reportJson: JSON.stringify(report),
        scannedBy: ctx.user.id,
      });

      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "url.scanned",
        targetType: "url_scan",
        targetId: saved?.id ?? report.domain,
        details: `${report.domain} -> ${report.verdict} (${report.riskScore}/100)`,
      });

      return {
        scanId: saved?.id ?? 0,
        report,
      };
    }),

  history: authedQuery
    .input(
      z
        .object({
          page: z.number().int().min(1).default(1),
          pageSize: z.number().int().min(1).max(50).default(10),
        })
        .optional()
    )
    .query(({ input }) => findUrlScansPaginated(input?.page ?? 1, input?.pageSize ?? 10)),

  getById: authedQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      const row = await findUrlScanById(input.id);
      if (!row) {
        throw new TRPCError({ code: "NOT_FOUND", message: "URL scan record not found" });
      }
      return {
        scanId: row.id,
        report: JSON.parse(row.reportJson) as UrlScanReport,
      };
    }),

  logAsThreat: authedQuery
    .input(z.object({ scanId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const scan = await findUrlScanById(input.scanId);
      if (!scan) {
        throw new TRPCError({ code: "NOT_FOUND", message: "URL scan record not found" });
      }

      const report = JSON.parse(scan.reportJson) as UrlScanReport;
      const sourceIp = report.dns.a[0] || report.dns.aaaa[0] || undefined;
      const severity =
        report.riskScore >= 75
          ? "critical"
          : report.riskScore >= 45
          ? "high"
          : report.riskScore >= 25
          ? "medium"
          : "low";

      const isPhishing = report.heuristicFindings.some((f) =>
        ["PUNYCODE_HOMOGRAPH", "BRAND_IMPERSONATION_KEYWORDS", "LURE_KEYWORD_COMBO"].includes(f.code)
      );

      const mlPrediction =
        report.verdict === "malicious"
          ? "malicious"
          : report.verdict === "suspicious"
          ? "suspicious"
          : "benign";

      const summaryFindings = report.heuristicFindings.map((f) => f.message).join("; ");
      const created = await createThreat({
        title: `URL Threat Scan: ${report.domain} (${report.verdict.toUpperCase()})`,
        description: `Target URL: ${report.normalizedUrl}. Risk Score: ${report.riskScore}/100. Headers Grade: ${report.headers.grade}. Findings: ${summaryFindings || "Logged from URL Scanner"}`,
        threatType: isPhishing ? "phishing" : "unauthorized_access",
        severity,
        sourceIp,
        port: report.normalizedUrl.startsWith("https://") ? 443 : 80,
        protocol: report.normalizedUrl.startsWith("https://") ? "HTTPS" : "HTTP",
        status: "active",
        confidence: Number((report.riskScore / 100).toFixed(2)),
        mlPrediction,
        mitreTactic: report.mitreTactic || "Initial Access",
        mitreTechnique: report.mitreTechnique || "T1566.002",
        reportedBy: ctx.user.id,
      });

      if (created) {
        if (sourceIp) {
          void enrichIpAddress(sourceIp).catch(() => {});
        }

        const alert = await createAlert({
          threatId: created.id,
          title: `${severity.toUpperCase()}: ${created.title}`,
          message: `URL Scanner escalated ${report.domain} (risk ${report.riskScore}/100, SSL ${report.ssl.valid ? "valid" : "invalid"}).`,
          severity,
          alertType: "new_threat",
          userId: null,
        });

        emitSocEvent(severity === "critical" ? "critical_alert" : "threat_ingested", {
          threatId: created.id,
          alertId: alert?.id,
          title: created.title,
          severity,
          sourceIp,
        });

        if (severity === "critical") {
          void dispatchWebhookNotification({
            title: created.title,
            severity,
            message: created.description || report.normalizedUrl,
            sourceIp,
            mitreTechnique: created.mitreTechnique,
          });
        }

        await recordAuditLog({
          actorId: ctx.user.id,
          actorName: ctx.user.name,
          action: "url.logged_as_threat",
          targetType: "threat",
          targetId: created.id,
          details: `Escalated URL scan #${scan.id} (${report.domain})`,
        });
      }

      return created;
    }),
});
