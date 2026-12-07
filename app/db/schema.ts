import {
  mysqlTable,
  mysqlEnum,
  varchar,
  text,
  timestamp,
  int,
  float,
  bigint,
  boolean,
  index,
} from "drizzle-orm/mysql-core";

// ─── Users Table (Auth + TOTP 2FA + Tiered RBAC) ───
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["analyst", "responder", "admin"])
    .default("analyst")
    .notNull(),
  totpSecret: varchar("totpSecret", { length: 128 }),
  totpEnabled: boolean("totpEnabled").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ─── Threats Table ───
export const threats = mysqlTable(
  "threats",
  {
    id: int("id").autoincrement().primaryKey(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    threatType: mysqlEnum("threatType", [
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
    ]).notNull(),
    severity: mysqlEnum("severity", ["critical", "high", "medium", "low"])
      .default("medium")
      .notNull(),
    sourceIp: varchar("sourceIp", { length: 45 }),
    targetIp: varchar("targetIp", { length: 45 }),
    port: int("port"),
    protocol: varchar("protocol", { length: 20 }),
    status: mysqlEnum("status", ["active", "mitigated", "investigating", "resolved"])
      .default("active")
      .notNull(),
    confidence: float("confidence").default(0.0),
    mlPrediction: mysqlEnum("mlPrediction", ["malicious", "suspicious", "benign"])
      .default("suspicious")
      .notNull(),
    mitreTactic: varchar("mitreTactic", { length: 100 }),
    mitreTechnique: varchar("mitreTechnique", { length: 100 }),
    reportedBy: bigint("reportedBy", { mode: "number", unsigned: true }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    threatTypeIdx: index("threat_type_idx").on(table.threatType),
    severityIdx: index("severity_idx").on(table.severity),
    statusIdx: index("status_idx").on(table.status),
    mlPredictionIdx: index("ml_prediction_idx").on(table.mlPrediction),
    createdAtIdx: index("threat_created_idx").on(table.createdAt),
  })
);

export type Threat = typeof threats.$inferSelect;
export type InsertThreat = typeof threats.$inferInsert;

// ─── Alerts Table ───
export const alerts = mysqlTable(
  "alerts",
  {
    id: int("id").autoincrement().primaryKey(),
    threatId: bigint("threatId", { mode: "number", unsigned: true }),
    title: varchar("title", { length: 255 }).notNull(),
    message: text("message").notNull(),
    severity: mysqlEnum("severity", ["critical", "high", "medium", "low"])
      .default("medium")
      .notNull(),
    alertType: mysqlEnum("alertType", ["new_threat", "status_change", "ml_detection", "system"])
      .default("new_threat")
      .notNull(),
    isRead: boolean("isRead").default(false).notNull(),
    userId: bigint("userId", { mode: "number", unsigned: true }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    severityIdx: index("alert_severity_idx").on(table.severity),
    isReadIdx: index("alert_read_idx").on(table.isRead),
    userIdIdx: index("alert_user_idx").on(table.userId),
    createdAtIdx: index("alert_created_idx").on(table.createdAt),
  })
);

export type Alert = typeof alerts.$inferSelect;
export type InsertAlert = typeof alerts.$inferInsert;

// ─── Reported Issues Table ───
export const reportedIssues = mysqlTable(
  "reported_issues",
  {
    id: int("id").autoincrement().primaryKey(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    issueType: mysqlEnum("issueType", [
      "false_positive",
      "missed_threat",
      "system_bug",
      "feature_request",
      "data_inaccuracy",
      "other",
    ]).notNull(),
    priority: mysqlEnum("priority", ["urgent", "high", "medium", "low"])
      .default("medium")
      .notNull(),
    status: mysqlEnum("status", ["open", "in_progress", "resolved", "closed"])
      .default("open")
      .notNull(),
    reportedBy: bigint("reportedBy", { mode: "number", unsigned: true }).notNull(),
    assignedTo: bigint("assignedTo", { mode: "number", unsigned: true }),
    resolution: text("resolution"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    resolvedAt: timestamp("resolvedAt"),
  },
  (table) => ({
    statusIdx: index("issue_status_idx").on(table.status),
    priorityIdx: index("issue_priority_idx").on(table.priority),
    reportedByIdx: index("issue_reporter_idx").on(table.reportedBy),
  })
);

export type ReportedIssue = typeof reportedIssues.$inferSelect;
export type InsertReportedIssue = typeof reportedIssues.$inferInsert;

// ─── Network Logs Table ───
export const networkLogs = mysqlTable(
  "network_logs",
  {
    id: int("id").autoincrement().primaryKey(),
    sourceIp: varchar("sourceIp", { length: 45 }).notNull(),
    destinationIp: varchar("destinationIp", { length: 45 }).notNull(),
    sourcePort: int("sourcePort"),
    destinationPort: int("destinationPort").notNull(),
    protocol: varchar("protocol", { length: 20 }).notNull(),
    packetSize: int("packetSize"),
    flags: varchar("flags", { length: 50 }),
    payloadHash: varchar("payloadHash", { length: 64 }),
    threatId: bigint("threatId", { mode: "number", unsigned: true }),
    timestamp: timestamp("timestamp").defaultNow().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    sourceIpIdx: index("log_source_ip_idx").on(table.sourceIp),
    destIpIdx: index("log_dest_ip_idx").on(table.destinationIp),
    timestampIdx: index("log_timestamp_idx").on(table.timestamp),
    threatIdIdx: index("log_threat_idx").on(table.threatId),
  })
);

export type NetworkLog = typeof networkLogs.$inferSelect;
export type InsertNetworkLog = typeof networkLogs.$inferInsert;

// ─── OSINT IP Reputation Cache ───
export const ipReputationCache = mysqlTable("ip_reputation_cache", {
  id: int("id").autoincrement().primaryKey(),
  ip: varchar("ip", { length: 45 }).notNull().unique(),
  country: varchar("country", { length: 100 }),
  countryCode: varchar("countryCode", { length: 10 }),
  asn: varchar("asn", { length: 100 }),
  isp: varchar("isp", { length: 255 }),
  abuseScore: int("abuseScore").default(0).notNull(),
  latitude: float("latitude"),
  longitude: float("longitude"),
  source: varchar("source", { length: 50 }).default("heuristic").notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type IpReputation = typeof ipReputationCache.$inferSelect;

// ─── Collector API Keys ───
export const apiKeys = mysqlTable("api_keys", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  keyHash: varchar("keyHash", { length: 128 }).notNull().unique(),
  keyPrefix: varchar("keyPrefix", { length: 24 }).notNull(),
  createdBy: bigint("createdBy", { mode: "number", unsigned: true }).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  lastUsedAt: timestamp("lastUsedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ApiKey = typeof apiKeys.$inferSelect;

// ─── Persistent Remediation Step Progress ───
export const threatRemediationProgress = mysqlTable(
  "threat_remediation_progress",
  {
    id: int("id").autoincrement().primaryKey(),
    threatId: bigint("threatId", { mode: "number", unsigned: true }).notNull(),
    stepNumber: int("stepNumber").notNull(),
    completed: boolean("completed").default(false).notNull(),
    completedBy: bigint("completedBy", { mode: "number", unsigned: true }),
    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    threatIdx: index("remediation_threat_idx").on(table.threatId),
  })
);

// ─── SOC Audit Logs ───
export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: int("id").autoincrement().primaryKey(),
    actorId: bigint("actorId", { mode: "number", unsigned: true }),
    actorName: varchar("actorName", { length: 255 }),
    action: varchar("action", { length: 100 }).notNull(),
    targetType: varchar("targetType", { length: 50 }).notNull(),
    targetId: varchar("targetId", { length: 64 }),
    details: text("details"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    actionIdx: index("audit_action_idx").on(table.action),
    createdAtIdx: index("audit_created_idx").on(table.createdAt),
  })
);

// ─── SOC Settings (Webhooks, etc.) ───
export const socSettings = mysqlTable("soc_settings", {
  settingKey: varchar("settingKey", { length: 100 }).primaryKey(),
  settingValue: text("settingValue"),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

// ─── URL / Website Threat Scans ───
export const urlScans = mysqlTable(
  "url_scans",
  {
    id: int("id").autoincrement().primaryKey(),
    url: text("url").notNull(),
    normalizedUrl: varchar("normalizedUrl", { length: 768 }).notNull(),
    domain: varchar("domain", { length: 255 }).notNull(),
    verdict: mysqlEnum("verdict", ["safe", "suspicious", "malicious"]).notNull(),
    riskScore: int("riskScore").notNull(),
    headersGrade: varchar("headersGrade", { length: 2 }).notNull(),
    sslValid: boolean("sslValid").default(false).notNull(),
    mitreTactic: varchar("mitreTactic", { length: 100 }),
    mitreTechnique: varchar("mitreTechnique", { length: 100 }),
    reportJson: text("reportJson").notNull(),
    scannedBy: bigint("scannedBy", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    domainIdx: index("url_scan_domain_idx").on(table.domain),
    verdictIdx: index("url_scan_verdict_idx").on(table.verdict),
    createdAtIdx: index("url_scan_created_idx").on(table.createdAt),
  })
);

export type UrlScan = typeof urlScans.$inferSelect;

// ─── File Hash / Malware Scans ───
export const hashScans = mysqlTable(
  "hash_scans",
  {
    id: int("id").autoincrement().primaryKey(),
    hash: varchar("hash", { length: 128 }).notNull(),
    hashType: mysqlEnum("hashType", ["md5", "sha1", "sha256"]).notNull(),
    fileName: varchar("fileName", { length: 255 }),
    fileSize: bigint("fileSize", { mode: "number", unsigned: true }),
    verdict: mysqlEnum("verdict", ["clean", "suspicious", "malicious", "unknown"]).notNull(),
    riskScore: int("riskScore").notNull(),
    family: varchar("family", { length: 120 }),
    reportJson: text("reportJson").notNull(),
    scannedBy: bigint("scannedBy", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    hashIdx: index("hash_scan_hash_idx").on(table.hash),
    verdictIdx: index("hash_scan_verdict_idx").on(table.verdict),
  })
);

export type HashScan = typeof hashScans.$inferSelect;

// ─── Email Header Phishing Scans ───
export const emailScans = mysqlTable(
  "email_scans",
  {
    id: int("id").autoincrement().primaryKey(),
    subject: varchar("subject", { length: 255 }),
    fromDomain: varchar("fromDomain", { length: 255 }),
    returnPathDomain: varchar("returnPathDomain", { length: 255 }),
    verdict: mysqlEnum("verdict", ["safe", "suspicious", "malicious"]).notNull(),
    riskScore: int("riskScore").notNull(),
    reportJson: text("reportJson").notNull(),
    scannedBy: bigint("scannedBy", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    verdictIdx: index("email_scan_verdict_idx").on(table.verdict),
    createdAtIdx: index("email_scan_created_idx").on(table.createdAt),
  })
);

export type EmailScan = typeof emailScans.$inferSelect;

// ─── CISA Known Exploited Vulnerabilities (KEV) Cache ───
export const cisaKevCache = mysqlTable(
  "cisa_kev_cache",
  {
    id: int("id").autoincrement().primaryKey(),
    cveId: varchar("cveId", { length: 32 }).notNull().unique(),
    vendorProject: varchar("vendorProject", { length: 255 }).notNull(),
    product: varchar("product", { length: 255 }).notNull(),
    vulnerabilityName: text("vulnerabilityName").notNull(),
    dateAdded: varchar("dateAdded", { length: 20 }),
    dueDate: varchar("dueDate", { length: 20 }),
    knownRansomwareCampaignUse: varchar("knownRansomwareCampaignUse", { length: 32 })
      .default("Unknown")
      .notNull(),
    shortDescription: text("shortDescription"),
    requiredAction: text("requiredAction"),
    fetchedAt: timestamp("fetchedAt").defaultNow().notNull(),
  },
  (table) => ({
    vendorIdx: index("kev_vendor_idx").on(table.vendorProject),
    ransomwareIdx: index("kev_ransom_idx").on(table.knownRansomwareCampaignUse),
  })
);

export type CisaKevEntry = typeof cisaKevCache.$inferSelect;
