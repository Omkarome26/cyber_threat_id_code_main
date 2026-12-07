import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, adminQuery } from "./middleware";
import { analyzeThreatHeuristic } from "./lib/heuristic";
import { enrichIpAddress } from "./lib/osint";
import { emitSocEvent } from "./lib/events";
import {
  dispatchWebhookNotification,
  getWebhookUrl,
  setWebhookUrl,
} from "./lib/webhook";
import {
  findAllUsers,
  findUserById,
  updateUserRole,
  countAdmins,
  getUserStats,
} from "./queries/users";
import { createThreat, createNetworkLog, getThreatStats } from "./queries/threats";
import { createAlert, getAlertStats } from "./queries/alerts";
import { getIssueStats } from "./queries/issues";
import { createApiKey, listApiKeys, revokeApiKey } from "./queries/api-keys";
import { findRecentAuditLogs, recordAuditLog } from "./queries/audit";

const SIMULATED_INCIDENTS = [
  {
    title: "Simulated Ransomware Lateral SMB Burst",
    description: "Rapid SMB encryption sweep and ransom note drop observed across internal file share.",
    threatType: "ransomware" as const,
    severity: "critical" as const,
    sourceIp: "185.220.101.44",
    targetIp: "10.0.5.67",
    port: 445,
    protocol: "SMB",
  },
  {
    title: "Simulated Exfiltration via DNS Tunneling",
    description: "High-entropy TXT queries indicating covert data exfiltration tunnel.",
    threatType: "data_exfiltration" as const,
    severity: "critical" as const,
    sourceIp: "10.0.8.22",
    targetIp: "45.142.212.100",
    port: 53,
    protocol: "DNS",
  },
  {
    title: "Simulated Reverse Shell C2 Beacon",
    description: "Periodic outbound callback detected to external command-and-control listener.",
    threatType: "malware" as const,
    severity: "high" as const,
    sourceIp: "10.0.15.41",
    targetIp: "91.203.164.18",
    port: 4444,
    protocol: "TCP",
  },
];

export function validateRoleGovernanceChange(params: {
  actorId: number;
  targetId: number;
  targetCurrentRole: string;
  nextRole: "analyst" | "responder" | "admin";
  totalAdmins: number;
}) {
  if (params.targetId === params.actorId && params.nextRole !== "admin") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "You cannot demote yourself.",
    });
  }

  if (params.targetCurrentRole === "admin" && params.nextRole !== "admin" && params.totalAdmins <= 1) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Cannot demote the last remaining administrator.",
    });
  }
}

export const adminRouter = createRouter({
  users: adminQuery.query(() => findAllUsers()),

  updateUserRole: adminQuery
    .input(
      z.object({
        id: z.number(),
        role: z.enum(["analyst", "responder", "admin"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const target = await findUserById(input.id);
      if (!target) {
        throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
      }

      const totalAdmins = await countAdmins();
      validateRoleGovernanceChange({
        actorId: ctx.user.id,
        targetId: input.id,
        targetCurrentRole: target.role,
        nextRole: input.role,
        totalAdmins,
      });

      const updated = await updateUserRole(input.id, input.role);
      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "user.role_updated",
        targetType: "user",
        targetId: input.id,
        details: `${target.name || target.unionId}: ${target.role} -> ${input.role}`,
      });
      return updated;
    }),

  simulateIncident: adminQuery.mutation(async ({ ctx }) => {
    const scenario =
      SIMULATED_INCIDENTS[Math.floor(Math.random() * SIMULATED_INCIDENTS.length)];
    const heuristic = analyzeThreatHeuristic(scenario);

    const threat = await createThreat({
      ...scenario,
      status: "active",
      confidence: heuristic.confidence,
      mlPrediction: heuristic.classification,
      mitreTactic: heuristic.mitreTactic,
      mitreTechnique: heuristic.mitreTechnique,
      reportedBy: ctx.user.id,
    });

    if (threat) {
      void enrichIpAddress(scenario.sourceIp).catch(() => {});

      await createNetworkLog({
        sourceIp: scenario.sourceIp,
        destinationIp: scenario.targetIp,
        sourcePort: 51000 + Math.floor(Math.random() * 10000),
        destinationPort: scenario.port,
        protocol: scenario.protocol,
        packetSize: 1420,
        flags: "SYN,PSH",
        threatId: threat.id,
      });

      const alert = await createAlert({
        threatId: threat.id,
        title: `CRITICAL: ${threat.title}`,
        message: `Incident simulation triggered heuristic score ${heuristic.score}/100 (${heuristic.classification}) — ${heuristic.signals[0]}`,
        severity: threat.severity,
        alertType: "new_threat",
        userId: null,
      });

      emitSocEvent("critical_alert", {
        threatId: threat.id,
        alertId: alert?.id,
        title: threat.title,
        severity: threat.severity,
        sourceIp: scenario.sourceIp,
      });

      void dispatchWebhookNotification({
        title: threat.title,
        severity: threat.severity,
        message: threat.description || "Simulated SOC critical incident.",
        sourceIp: scenario.sourceIp,
        mitreTechnique: threat.mitreTechnique,
      });

      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "incident.simulated",
        targetType: "threat",
        targetId: threat.id,
        details: threat.title,
      });

      return { threat, alert, heuristic };
    }

    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to simulate incident",
    });
  }),

  apiKeys: adminQuery.query(() => listApiKeys()),

  createApiKey: adminQuery
    .input(z.object({ name: z.string().trim().min(2).max(120) }))
    .mutation(async ({ ctx, input }) => {
      const created = await createApiKey(input.name, ctx.user.id);
      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "api_key.created",
        targetType: "api_key",
        targetId: created.id,
        details: `Created collector key "${input.name}" (${created.keyPrefix})`,
      });
      return created;
    }),

  revokeApiKey: adminQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const res = await revokeApiKey(input.id);
      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "api_key.revoked",
        targetType: "api_key",
        targetId: input.id,
        details: `Revoked collector API key #${input.id}`,
      });
      return res;
    }),

  auditLogs: adminQuery.query(() => findRecentAuditLogs(60)),

  getWebhookConfig: adminQuery.query(async () => ({
    webhookUrl: await getWebhookUrl(),
  })),

  saveWebhookConfig: adminQuery
    .input(
      z.object({
        webhookUrl: z
          .string()
          .trim()
          .refine(
            (v) => v === "" || /^https?:\/\/.+/.test(v),
            "Webhook URL must start with http:// or https://"
          ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const saved = await setWebhookUrl(input.webhookUrl);
      await recordAuditLog({
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        action: "webhook.updated",
        targetType: "settings",
        targetId: "WEBHOOK_URL",
        details: saved ? "Configured Slack/Discord webhook URL" : "Cleared webhook URL",
      });
      return { webhookUrl: saved };
    }),

  testWebhook: adminQuery.mutation(async () => {
    const result = await dispatchWebhookNotification({
      title: "Test SOC Webhook Notification",
      severity: "critical",
      message: "Connectivity test from CTI SOC Command Center.",
      sourceIp: "185.220.101.42",
      mitreTechnique: "T1486",
    });
    if (!result.sent) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: result.reason || "Webhook delivery failed",
      });
    }
    return result;
  }),

  dashboardStats: adminQuery.query(async () => {
    const [userStats, threatStats, alertStats, issueStats] = await Promise.all([
      getUserStats(),
      getThreatStats(),
      getAlertStats(),
      getIssueStats(),
    ]);

    return {
      users: userStats,
      threats: threatStats,
      alerts: alertStats,
      issues: issueStats,
    };
  }),

  userStats: adminQuery.query(() => getUserStats()),
});
