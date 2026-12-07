import { getDb } from "../queries/connection";
import { socSettings } from "@db/schema";
import { eq } from "drizzle-orm";
import { env } from "./env";

const WEBHOOK_KEY = "WEBHOOK_URL";

export async function getWebhookUrl(): Promise<string> {
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(socSettings)
      .where(eq(socSettings.settingKey, WEBHOOK_KEY))
      .limit(1);
    if (rows[0]?.settingValue !== undefined && rows[0]?.settingValue !== null) {
      return rows[0].settingValue.trim();
    }
  } catch {
    // Fall back to environment variable if DB not ready
  }
  return env.webhookUrl.trim();
}

export async function setWebhookUrl(url: string): Promise<string> {
  const db = getDb();
  const trimmed = url.trim();
  const existing = await db
    .select()
    .from(socSettings)
    .where(eq(socSettings.settingKey, WEBHOOK_KEY))
    .limit(1);

  if (existing[0]) {
    await db
      .update(socSettings)
      .set({ settingValue: trimmed })
      .where(eq(socSettings.settingKey, WEBHOOK_KEY));
  } else {
    await db.insert(socSettings).values({
      settingKey: WEBHOOK_KEY,
      settingValue: trimmed,
    });
  }

  return trimmed;
}

export async function dispatchWebhookNotification(params: {
  title: string;
  severity: string;
  message: string;
  sourceIp?: string | null;
  mitreTechnique?: string | null;
}): Promise<{ sent: boolean; reason?: string }> {
  const url = await getWebhookUrl();
  if (!url) {
    return { sent: false, reason: "No WEBHOOK_URL configured" };
  }

  const summaryLine = `[CTI SOC - ${params.severity.toUpperCase()}] ${params.title}`;
  const detailText = `${params.message}${
    params.sourceIp ? `\nSource IP: ${params.sourceIp}` : ""
  }${params.mitreTechnique ? ` | MITRE: ${params.mitreTechnique}` : ""}`;

  // Payload compatible with both Slack (text) and Discord (content + embeds)
  const payload = {
    text: `${summaryLine}\n${detailText}`,
    content: `**${summaryLine}**\n${detailText}`,
    embeds: [
      {
        title: summaryLine,
        description: params.message,
        color: params.severity === "critical" ? 15999038 : 16354070,
        fields: [
          { name: "Severity", value: params.severity.toUpperCase(), inline: true },
          { name: "Source IP", value: params.sourceIp || "N/A", inline: true },
          { name: "MITRE", value: params.mitreTechnique || "N/A", inline: true },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  };

  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) {
      return { sent: false, reason: `Webhook responded ${resp.status}` };
    }
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "Webhook delivery failed",
    };
  }
}
