import fs from "node:fs";
import path from "node:path";

const API_URL = process.env.CTI_INGEST_URL || "http://localhost:3000/api/v1/ingest";
const API_KEY = process.env.CTI_API_KEY || "";
const LOG_FILE = path.resolve(
  process.env.CTI_LOG_FILE || path.join(import.meta.dirname, "sample-auth.log")
);

if (!API_KEY) {
  console.error(
    "Missing CTI_API_KEY environment variable. Create an API key in Admin Panel -> API Keys."
  );
  process.exit(1);
}

interface ParsedLogEvent {
  sourceIp: string;
  targetIp?: string;
  port?: number;
  protocol?: string;
  message: string;
}

function parseSuspiciousLine(line: string): ParsedLogEvent | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;

  // Match suspicious keywords in auth/firewall/web logs
  if (
    !/failed password|invalid user|ransom|smb|union select|xss|exfil|flood|beacon|port scan|denied/i.test(
      trimmed
    )
  ) {
    return null;
  }

  const ips = trimmed.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) || [];
  if (ips.length === 0) return null;

  const portMatch = trimmed.match(/\bport\s+(\d{1,5})\b/i);
  const protoMatch = trimmed.match(/\b(TCP|UDP|SSH|SMB|HTTPS|HTTP|DNS|IRC)\b/i);

  return {
    sourceIp: ips[0],
    targetIp: ips[1],
    port: portMatch ? Number(portMatch[1]) : undefined,
    protocol: protoMatch ? protoMatch[1].toUpperCase() : "TCP",
    message: trimmed,
  };
}

async function sendEvent(event: ParsedLogEvent) {
  try {
    const resp = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
      },
      body: JSON.stringify(event),
    });

    const data = await resp.json();
    if (!resp.ok) {
      console.error(`[collector] Ingest rejected (${resp.status}):`, data);
      return;
    }

    console.log(
      `[collector] Ingested threat #${data.threat?.id} | ${event.sourceIp} | severity=${data.threat?.severity} | score=${data.heuristic?.score}`
    );
  } catch (err) {
    console.error("[collector] Request failed:", err);
  }
}

let offset = 0;

async function processNewBytes() {
  if (!fs.existsSync(LOG_FILE)) return;
  const stats = fs.statSync(LOG_FILE);
  if (stats.size < offset) {
    offset = 0; // File was truncated/rotated
  }
  if (stats.size === offset) return;

  const fd = fs.openSync(LOG_FILE, "r");
  const length = stats.size - offset;
  const buffer = Buffer.alloc(length);
  fs.readSync(fd, buffer, 0, length, offset);
  fs.closeSync(fd);
  offset = stats.size;

  const lines = buffer.toString("utf8").split(/\r?\n/);
  for (const line of lines) {
    const parsed = parseSuspiciousLine(line);
    if (parsed) {
      await sendEvent(parsed);
    }
  }
}

async function start() {
  console.log(`[collector] Watching ${LOG_FILE}`);
  console.log(`[collector] Streaming suspicious events to ${API_URL}`);

  await processNewBytes();

  fs.watchFile(LOG_FILE, { interval: 1000 }, () => {
    void processNewBytes();
  });
}

void start();
