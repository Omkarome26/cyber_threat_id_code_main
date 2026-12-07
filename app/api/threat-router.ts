import { z } from "zod";
import { createRouter, authedQuery, adminQuery } from "./middleware";
import {
  findAllThreats,
  findThreatById,
  createThreat,
  updateThreat,
  deleteThreat,
  getThreatStats,
} from "./queries/threats";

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
        title: z.string().min(1, "Title is required"),
        description: z.string().optional(),
        threatType: z.enum([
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
        ]),
        severity: z.enum(["critical", "high", "medium", "low"]).default("medium"),
        sourceIp: z.string().optional(),
        targetIp: z.string().optional(),
        port: z.number().optional(),
        protocol: z.string().optional(),
        status: z.enum(["active", "mitigated", "investigating", "resolved"]).default("active"),
        confidence: z.number().min(0).max(1).optional(),
        mlPrediction: z.enum(["malicious", "suspicious", "benign"]).default("suspicious"),
        mitreTactic: z.string().optional(),
        mitreTechnique: z.string().optional(),
        reportedBy: z.number().optional(),
      })
    )
    .mutation(({ ctx, input }) =>
      createThreat({
        ...input,
        reportedBy: input.reportedBy ?? ctx.user.id,
      })
    ),

  update: adminQuery
    .input(
      z.object({
        id: z.number(),
        title: z.string().optional(),
        description: z.string().optional(),
        threatType: z.enum([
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
        ]).optional(),
        severity: z.enum(["critical", "high", "medium", "low"]).optional(),
        sourceIp: z.string().optional(),
        targetIp: z.string().optional(),
        port: z.number().optional(),
        protocol: z.string().optional(),
        status: z.enum(["active", "mitigated", "investigating", "resolved"]).optional(),
        confidence: z.number().min(0).max(1).optional(),
        mlPrediction: z.enum(["malicious", "suspicious", "benign"]).optional(),
        mitreTactic: z.string().optional(),
        mitreTechnique: z.string().optional(),
      })
    )
    .mutation(({ input }) => {
      const { id, ...data } = input;
      return updateThreat(id, data);
    }),

  delete: adminQuery
    .input(z.object({ id: z.number() }))
    .mutation(({ input }) => deleteThreat(input.id)),

  stats: authedQuery.query(() => getThreatStats()),
});
