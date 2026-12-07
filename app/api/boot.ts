import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { streamSSE } from "hono/streaming";
import type { HttpBindings } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { z } from "zod";
import { optionalIpSchema, optionalPortSchema } from "@contracts/validation";
import { appRouter } from "./router";
import { createContext } from "./context";
import { env } from "./lib/env";
import { authenticateRequest, createOAuthCallbackHandler } from "./oauth/auth";
import { Paths } from "@contracts/constants";
import { verifyAndTouchApiKey } from "./queries/api-keys";
import { analyzeThreatHeuristic, type ThreatTypeValue } from "./lib/heuristic";
import { createNetworkLog, createThreat } from "./queries/threats";
import { createAlert } from "./queries/alerts";
import { enrichIpAddress } from "./lib/osint";
import { emitSocEvent, subscribeSocEvents } from "./lib/events";
import { dispatchWebhookNotification } from "./lib/webhook";
import { recordAuditLog } from "./queries/audit";

const app = new Hono<{ Bindings: HttpBindings }>();

app.use(bodyLimit({ maxSize: 50 * 1024 * 1024 }));
app.get(Paths.oauthCallback, createOAuthCallbackHandler());

// ─── Real-Time SOC SSE Stream ───
app.get("/api/events", async (c) => {
  try {
    await authenticateRequest(c.req.raw.headers);
  } catch {
    return c.json({ error: "Unauthorized" }, 401);
  }

  return streamSSE(c, async (stream) => {
    let closed = false;

    const unsubscribe = subscribeSocEvents((event) => {
      if (closed) return;
      void stream.writeSSE({
        id: event.id,
        event: event.type,
        data: JSON.stringify(event),
      });
    });

    await stream.writeSSE({
      event: "connected",
      data: JSON.stringify({ status: "connected", timestamp: new Date().toISOString() }),
    });

    const keepalive = setInterval(() => {
      if (closed) return;
      void stream.writeSSE({
        event: "ping",
        data: JSON.stringify({ ts: Date.now() }),
      });
    }, 25000);

    stream.onAbort(() => {
      closed = true;
      clearInterval(keepalive);
      unsubscribe();
    });

    while (!closed) {
      await stream.sleep(1000);
    }
  });
});

// ─── Automated Log Ingestion Endpoint (x-api-key) ───
const ingestPayloadSchema = z.object({
  sourceIp: optionalIpSchema.refine((v): v is string => Boolean(v), {
    message: "Valid sourceIp is required",
  }),
  targetIp: optionalIpSchema,
  port: optionalPortSchema,
  protocol: z.string().trim().max(20).optional(),
  message: z.string().trim().min(1, "Log message is required").max(2000),
  title: z.string().trim().max(255).optional(),
  threatType: z
    .enum([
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
    ])
    .optional(),
});

function inferThreatType(message: string, port?: number): ThreatTypeValue {
  const lower = message.toLowerCase();
  if (/ransom|encrypt|locker/.test(lower) || port === 445) return "ransomware";
  if (/sql|union select|injection/.test(lower)) return "sql_injection";
  if (/xss|<script|cross-site/.test(lower)) return "xss";
  if (/ddos|syn flood|amplification|volumetric/.test(lower)) return "ddos";
  if (/exfil|dns tunnel|large transfer/.test(lower)) return "data_exfiltration";
  if (/phish|impersonat|spoof/.test(lower)) return "phishing";
  if (/botnet|irc/.test(lower) || port === 6667) return "botnet";
  if (/c2|beacon|malware|reverse shell|trojan/.test(lower) || port === 4444) return "malware";
  if (/insider|off-hours/.test(lower)) return "insider_threat";
  return "unauthorized_access";
}

app.post("/api/v1/ingest", async (c) => {
  const rawKey = c.req.header("x-api-key");
  if (!rawKey) {
    return c.json({ error: "Missing x-api-key header" }, 401);
  }

  const keyRecord = await verifyAndTouchApiKey(rawKey);
  if (!keyRecord) {
    return c.json({ error: "Invalid or revoked API key" }, 403);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = ingestPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "Validation failed", issues: parsed.error.flatten().fieldErrors },
      400
    );
  }

  const data = parsed.data;
  const inferredType = data.threatType ?? inferThreatType(data.message, data.port);
  const title =
    data.title ||
    `Ingested ${inferredType.replace(/_/g, " ").toUpperCase()} from ${data.sourceIp}`;

  const heuristic = analyzeThreatHeuristic({
    title,
    description: data.message,
    threatType: inferredType,
    sourceIp: data.sourceIp,
    targetIp: data.targetIp,
    port: data.port,
    protocol: data.protocol,
  });

  const severity = heuristic.suggestedSeverity;
  const createdThreat = await createThreat({
    title,
    description: data.message,
    threatType: inferredType,
    severity,
    sourceIp: data.sourceIp,
    targetIp: data.targetIp,
    port: data.port,
    protocol: data.protocol || "TCP",
    status: "active",
    confidence: heuristic.confidence,
    mlPrediction: heuristic.classification,
    mitreTactic: heuristic.mitreTactic,
    mitreTechnique: heuristic.mitreTechnique,
    reportedBy: keyRecord.createdBy,
  });

  const logId = await createNetworkLog({
    sourceIp: data.sourceIp,
    destinationIp: data.targetIp || "10.0.0.1",
    destinationPort: data.port || 0,
    protocol: data.protocol || "TCP",
    packetSize: data.message.length * 8,
    threatId: createdThreat?.id ?? null,
  });

  // Trigger non-blocking OSINT IP enrichment
  void enrichIpAddress(data.sourceIp).catch(() => {});

  let createdAlert = null;
  if (createdThreat && (severity === "high" || severity === "critical")) {
    createdAlert = await createAlert({
      threatId: createdThreat.id,
      title: `${severity.toUpperCase()}: ${createdThreat.title}`,
      message: `Collector [${keyRecord.name}] ingested event (score ${heuristic.score}/100, ${heuristic.mitreTechnique}): ${data.message}`,
      severity,
      alertType: "new_threat",
      userId: null,
    });

    emitSocEvent(severity === "critical" ? "critical_alert" : "threat_ingested", {
      threatId: createdThreat.id,
      alertId: createdAlert?.id,
      title: createdThreat.title,
      severity,
      sourceIp: data.sourceIp,
    });

    if (severity === "critical") {
      void dispatchWebhookNotification({
        title: createdThreat.title,
        severity,
        message: data.message,
        sourceIp: data.sourceIp,
        mitreTechnique: createdThreat.mitreTechnique,
      });
    }
  } else if (createdThreat) {
    emitSocEvent("threat_ingested", {
      threatId: createdThreat.id,
      title: createdThreat.title,
      severity,
      sourceIp: data.sourceIp,
    });
  }

  await recordAuditLog({
    actorId: keyRecord.createdBy,
    actorName: `Collector:${keyRecord.name}`,
    action: "log.ingested",
    targetType: "threat",
    targetId: createdThreat?.id ?? logId,
    details: `${data.sourceIp} (${severity}, score ${heuristic.score}/100)`,
  });

  return c.json(
    {
      ok: true,
      logId,
      threat: createdThreat,
      alert: createdAlert,
      heuristic,
    },
    201
  );
});

app.use("/api/trpc/*", async (c) => {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
  });
});
app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

export default app;

if (env.isProduction) {
  const { serve } = await import("@hono/node-server");
  const { serveStaticFiles } = await import("./lib/vite");
  serveStaticFiles(app);

  const port = parseInt(process.env.PORT || "3000");
  serve({ fetch: app.fetch, port }, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}
