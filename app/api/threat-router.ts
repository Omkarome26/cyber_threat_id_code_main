import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { isValidIpOrCidr, optionalIpSchema, optionalPortSchema } from "@contracts/validation";
import { analyzeThreatHeuristic } from "./lib/heuristic";
import { enrichIpAddress, getCachedIpReputation } from "./lib/osint";
import { emitSocEvent } from "./lib/events";
import { dispatchWebhookNotification } from "./lib/webhook";
import { createAlert } from "./queries/alerts";
import { recordAuditLog } from "./queries/audit";
import { getRemediationProgress, setRemediationStep } from "./queries/remediation";
import { createRouter, authedQuery, responderQuery, adminQuery } from "./middleware";
import {
  findAllThreats,
  findThreatById,
  createThreat,
  updateThreat,
  deleteThreat,
  getThreatStats,
} from "./queries/threats";

const threatTypeEnum = z.enum([
  "ddos",
  "malware",
  "phishing",
  "unauthorized_access",
  "ransomware",
  "sql_injection",
  "xss",
  "data_exfiltration",
  "botnet",
  "insider_threat",
]);

export const threatRouter = createRouter({
  list: authedQuery
    .input(
      z.object({
        severity: z.string().optional(),
        status: z.string().optional(),
        threatType: z.string().optional(),
        mlPrediction: z.string().optional(),
        startDate: z.string().datetime().optional(),
        endDate: z.string().datetime().optional(),
      }).optional()
    )
    .query(({ input }) => {
      const filters = input
        ? {
            ...input,
            startDate: input.startDate ? new Date(input.startDate) : undefined,
            endDate: input.endDate ? new Date(input.endDate) : undefined,
          }
        : undefined;
      return findAllThreats(filters);
    }),

  getById: authedQuery
    .input(z.object({ id: z.number() }))
    .query(({ input }) => findThreatById(input.id)),

  create: authedQuery
    .input(
      z.object({
        title: z.string().trim().min(1, "Title is required").max(255),
        description: z.string().trim().optional(),
        threatType: threatTypeEnum,
        severity: z.enum(["critical", "high", "medium", "low"]).default("medium"),
        sourceIp: optionalIpSchema,
        targetIp: optionalIpSchema,
        port: optionalPortSchema,
        protocol: z.string().trim().max(20).optional(),
        status: z.enum(["active", "mitigated", "investigating", "resolved"]).default("active"),
        mitreTactic: z.string().trim().max(100).optional(),
        mitreTechnique: z.string().trim().max(100).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const heuristic = analyzeThreatHeuristic({
        title: input.title,
        description: input.description,
        threatType: input.threatType,
        sourceIp: input.sourceIp,
        targetIp: input.targetIp,
        port: input.port,
        protocol: input.protocol,
      });

      const created = await createThreat({
        ...input,
        reportedBy: ctx.user.id,
        confidence: heuristic.confidence,
        mlPrediction: heuristic.classification,
        mitreTactic: input.mitreTactic || heuristic.mitreTactic,
        mitreTechnique: input.mitreTechnique || heuristic.mitreTechnique,
      });

      if (created) {
        if (created.sourceIp) {
          void enrichIpAddress(created.sourceIp).catch(() => {});
        }

        const alert = await createAlert({
          threatId: created.id,
          title: `${created.severity.toUpperCase()}: ${created.title}`,
          message: `New ${created.threatType.replace(/_/g, " ")} indicator scored ${heuristic.score}/100 (${heuristic.classification}) mapped to ${created.mitreTactic} (${created.mitreTechnique}).`,
          severity: created.severity,
          alertType: "new_threat",
          userId: null,
        });

        emitSocEvent(created.severity === "critical" ? "critical_alert" : "threat_ingested", {
          threatId: created.id,
          alertId: alert?.id,
          title: created.title,
          severity: created.severity,
          sourceIp: created.sourceIp,
        });

        if (created.severity === "critical") {
          void dispatchWebhookNotification({
            title: created.title,
            severity: created.severity,
            message: created.description || "Critical threat reported in SOC Command Center.",
            sourceIp: created.sourceIp,
            mitreTechnique: created.mitreTechnique,
          });
        }
      }

      return created;
    }),

  update: responderQuery
    .input(
      z.object({
        id: z.number(),
        title: z.string().trim().min(1).max(255).optional(),
        description: z.string().trim().optional(),
        threatType: threatTypeEnum.optional(),
        severity: z.enum(["critical", "high", "medium", "low"]).optional(),
        sourceIp: optionalIpSchema,
        targetIp: optionalIpSchema,
        port: optionalPortSchema,
        protocol: z.string().trim().max(20).optional(),
        status: z.enum(["active", "mitigated", "investigating", "resolved"]).optional(),
        confidence: z.number().min(0).max(1).optional(),
        mlPrediction: z.enum(["malicious", "suspicious", "benign"]).optional(),
        mitreTactic: z.string().trim().max(100).optional(),
        mitreTechnique: z.string().trim().max(100).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const existing = await findThreatById(id);
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Threat record not found" });
      }

      const updated = await updateThreat(id, data);

      if (updated && data.status && data.status !== existing.status) {
        await createAlert({
          threatId: updated.id,
          title: `Status Updated: ${updated.title}`,
          message: `Threat #${updated.id} status transitioned from "${existing.status}" to "${updated.status}".`,
          severity: updated.severity,
          alertType: "status_change",
          userId: null,
        });

        emitSocEvent("status_changed", {
          threatId: updated.id,
          status: updated.status,
          previousStatus: existing.status,
        });

        await recordAuditLog({
          actorId: ctx.user.id,
          actorName: ctx.user.name,
          action: "threat.status_updated",
          targetType: "threat",
          targetId: updated.id,
          details: `${existing.status} -> ${updated.status}`,
        });
      }

      return updated;
    }),

  delete: adminQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const existing = await findThreatById(input.id);
      const res = await deleteThreat(input.id);
      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "threat.deleted",
        targetType: "threat",
        targetId: input.id,
        details: existing?.title || `Threat #${input.id}`,
      });
      return res;
    }),

  enrichIp: authedQuery
    .input(
      z.object({
        ip: z.string().trim().refine((v) => isValidIpOrCidr(v), {
          message: "Invalid IP address",
        }),
        forceRefresh: z.boolean().optional(),
      })
    )
    .query(async ({ input }) => {
      if (!input.forceRefresh) {
        const cached = await getCachedIpReputation(input.ip);
        if (cached) return cached;
      }
      return enrichIpAddress(input.ip, input.forceRefresh ?? false);
    }),

  remediationProgress: authedQuery
    .input(z.object({ threatId: z.number() }))
    .query(({ input }) => getRemediationProgress(input.threatId)),

  toggleRemediationStep: responderQuery
    .input(
      z.object({
        threatId: z.number(),
        stepNumber: z.number().int().min(1).max(20),
        completed: z.boolean(),
      })
    )
    .mutation(({ ctx, input }) =>
      setRemediationStep({
        threatId: input.threatId,
        stepNumber: input.stepNumber,
        completed: input.completed,
        userId: ctx.user.id,
      })
    ),

  stats: authedQuery.query(() => getThreatStats()),
});
