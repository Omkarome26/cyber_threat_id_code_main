import "dotenv/config";

function optional(name: string): string {
  return process.env[name] || "";
}

function requiredInProd(name: string): string {
  const value = optional(name);
  if (!value && process.env.NODE_ENV === "production") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const isProduction = process.env.NODE_ENV === "production";

export const env = {
  appId: optional("APP_ID") || "cti-soc-app",
  appSecret: requiredInProd("APP_SECRET"),
  isProduction,
  databaseUrl: requiredInProd("DATABASE_URL"),
  enableDemoLogin: !isProduction && process.env.ENABLE_DEMO_LOGIN === "true",
  abuseIpDbKey: process.env.ABUSEIPDB_API_KEY ?? "",
  webhookUrl: process.env.WEBHOOK_URL ?? "",
  googleSafeBrowsingKey: process.env.GOOGLE_SAFE_BROWSING_KEY ?? "",
  virusTotalApiKey: process.env.VIRUSTOTAL_API_KEY ?? "",
  urlhausAuthKey: process.env.URLHAUS_AUTH_KEY ?? "",
  malwareBazaarApiKey: process.env.MALWAREBAZAAR_API_KEY ?? "",
};
