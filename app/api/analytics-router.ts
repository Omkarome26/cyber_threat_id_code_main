import { z } from "zod";
import { optionalIpSchema, optionalPortSchema } from "@contracts/validation";
import { analyzeThreatHeuristic } from "./lib/heuristic";
import { createRouter, authedQuery } from "./middleware";
import { findRecentDetectionFeed, getThreatStats } from "./queries/threats";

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

export const analyticsRouter = createRouter({
  overview: authedQuery.query(() => getThreatStats()),

  heuristicSummary: authedQuery.query(async () => {
    const stats = await getThreatStats();
    const benignCount = Math.max(0, stats.total - stats.malicious - stats.suspicious);

    return {
      engineName: "Heuristic Rule Engine v1.0",
      isHeuristic: true,
      totalAnalyzed: stats.total,
      maliciousCount: stats.malicious,
      suspiciousCount: stats.suspicious,
      benignCount,
      avgConfidence: stats.avgConfidence,
      activeCount: stats.active,
      mitigatedCount: stats.mitigated,
      typeDistribution: stats.typeDistribution,
      mitreTacticDistribution: stats.mitreTacticDistribution,
      severityDistribution: stats.severityDistribution,
      timeline: stats.timeline,
    };
  }),

  analyzeIndicator: authedQuery
    .input(
      z.object({
        title: z.string().trim().optional(),
        description: z.string().trim().optional(),
        threatType: threatTypeEnum.optional(),
        sourceIp: optionalIpSchema,
        targetIp: optionalIpSchema,
        port: optionalPortSchema,
        protocol: z.string().trim().max(20).optional(),
      })
    )
    .mutation(({ input }) => analyzeThreatHeuristic(input)),

  // Real detection feed sourced from recorded threats in MySQL + heuristic scoring
  detectionFeed: authedQuery.query(async () => {
    const rows = await findRecentDetectionFeed(12);
    return rows.map((t) => {
      const heuristic = analyzeThreatHeuristic({
        title: t.title,
        description: t.description ?? undefined,
        threatType: t.threatType,
        sourceIp: t.sourceIp ?? undefined,
        targetIp: t.targetIp ?? undefined,
        port: t.port ?? undefined,
        protocol: t.protocol ?? undefined,
      });

      return {
        id: t.id,
        label: t.title,
        type: t.threatType,
        severity: t.severity,
        status: t.status,
        sourceIp: t.sourceIp || "-",
        targetIp: t.targetIp || "-",
        port: t.port,
        protocol: t.protocol,
        prediction: t.mlPrediction,
        confidence: t.confidence ?? heuristic.confidence,
        heuristicScore: heuristic.score,
        mitreTactic: t.mitreTactic || heuristic.mitreTactic,
        mitreTechnique: t.mitreTechnique || heuristic.mitreTechnique,
        signals: heuristic.signals,
        timestamp: t.createdAt,
      };
    });
  }),
});
