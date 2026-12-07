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

// ─── Users Table (Auth) ───
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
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
