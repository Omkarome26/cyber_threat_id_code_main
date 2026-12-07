import "dotenv/config";

function optional(primary: string, fallback?: string): string {
  return process.env[primary] || (fallback ? process.env[fallback] : undefined) || "";
}

function requiredInProd(primary: string, fallback?: string): string {
  const value = optional(primary, fallback);
  if (!value && process.env.NODE_ENV === "production") {
    throw new Error(`Missing required environment variable: ${primary}`);
  }
  return value;
}

const isProduction = process.env.NODE_ENV === "production";

export const env = {
  appId: requiredInProd("KIMI_APP_ID", "APP_ID"),
  appSecret: requiredInProd("KIMI_APP_SECRET", "APP_SECRET"),
  isProduction,
  databaseUrl: requiredInProd("DATABASE_URL"),
  authUrl: optional("KIMI_AUTH_URL", "AUTH_URL"),
  openUrl: optional("KIMI_OPEN_URL", "OPEN_URL"),
  ownerUnionId: process.env.OWNER_UNION_ID ?? "",
  enableDemoLogin: !isProduction && process.env.ENABLE_DEMO_LOGIN === "true",
  abuseIpDbKey: process.env.ABUSEIPDB_API_KEY ?? "",
  webhookUrl: process.env.WEBHOOK_URL ?? "",
  googleSafeBrowsingKey: process.env.GOOGLE_SAFE_BROWSING_KEY ?? "",
  virusTotalApiKey: process.env.VIRUSTOTAL_API_KEY ?? "",
  urlhausAuthKey: process.env.URLHAUS_AUTH_KEY ?? "",
};
