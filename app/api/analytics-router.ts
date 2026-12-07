import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getThreatStats } from "./queries/threats";

export const analyticsRouter = createRouter({
  overview: authedQuery.query(() => getThreatStats()),

  mlPredictions: authedQuery
    .input(
      z.object({
        threatType: z.string().optional(),
      }).optional()
    )
    .query(async () => {
      const stats = await getThreatStats();

      return {
        totalAnalyzed: stats.total,
        maliciousCount: stats.malicious,
        suspiciousCount: stats.suspicious,
        benignCount: stats.total - stats.malicious - stats.suspicious,
        accuracy: 0.94,
        precision: 0.91,
        recall: 0.88,
        f1Score: 0.89,
        modelVersion: "v2.4.1",
        lastTrainingDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        typeDistribution: stats.typeDistribution,
        severityDistribution: stats.severityDistribution,
        timeline: stats.timeline,
      };
    }),

  // Simulate real-time detection feed
  detectionFeed: authedQuery
    .query(() => {
      const threatTypes = [
        { type: "ddos", label: "DDoS Attack", severity: "critical" as const, confidence: 0.95 },
        { type: "malware", label: "Malware Communication", severity: "high" as const, confidence: 0.88 },
        { type: "phishing", label: "Phishing Attempt", severity: "medium" as const, confidence: 0.76 },
        { type: "unauthorized_access", label: "Unauthorized Access", severity: "high" as const, confidence: 0.91 },
        { type: "ransomware", label: "Ransomware Activity", severity: "critical" as const, confidence: 0.97 },
        { type: "sql_injection", label: "SQL Injection", severity: "high" as const, confidence: 0.85 },
        { type: "xss", label: "Cross-Site Scripting", severity: "medium" as const, confidence: 0.72 },
        { type: "data_exfiltration", label: "Data Exfiltration", severity: "critical" as const, confidence: 0.93 },
      ];

      return threatTypes.map((t, i) => ({
        id: i + 1,
        ...t,
        timestamp: new Date(Date.now() - i * 15 * 60 * 1000),
        sourceIp: `192.168.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
        targetIp: `10.0.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
        prediction: t.confidence > 0.9 ? "malicious" as const : t.confidence > 0.7 ? "suspicious" as const : "benign" as const,
      }));
    }),
});
