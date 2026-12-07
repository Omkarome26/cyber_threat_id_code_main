import { getDb } from "../api/queries/connection";
import {
  users,
  threats,
  alerts,
  reportedIssues,
  networkLogs,
  ipReputationCache,
  auditLogs,
} from "./schema";
import { sql } from "drizzle-orm";

async function seed() {
  const db = getDb();
  const force = process.argv.includes("--force");
  console.log("Seeding database...");

  // Ensure demo users exist for foreign-key / reporter references
  const existingUsers = await db.select({ count: sql<number>`COUNT(*)` }).from(users);
  if (Number(existingUsers[0]?.count ?? 0) === 0) {
    await db.insert(users).values([
      {
        unionId: "mock-admin-id",
        name: "SOC Administrator",
        email: "admin@soc.local",
        role: "admin",
      },
      {
        unionId: "mock-responder-id",
        name: "SOC Responder",
        email: "responder@soc.local",
        role: "responder",
      },
      {
        unionId: "mock-analyst-id",
        name: "SOC Analyst",
        email: "analyst@soc.local",
        role: "analyst",
      },
    ]);
    console.log("Inserted default demo admin, responder & analyst users");
  }

  const existingIpCache = await db.select({ count: sql<number>`COUNT(*)` }).from(ipReputationCache);
  if (Number(existingIpCache[0]?.count ?? 0) === 0) {
    await db.insert(ipReputationCache).values([
      {
        ip: "185.220.101.42",
        country: "Germany",
        countryCode: "DE",
        asn: "AS205100",
        isp: "F3 Netze e.V. (Tor Exit Node)",
        abuseScore: 94,
        latitude: 50.1109,
        longitude: 8.6821,
        source: "heuristic",
      },
      {
        ip: "91.203.164.18",
        country: "Netherlands",
        countryCode: "NL",
        asn: "AS49981",
        isp: "WorldStream B.V.",
        abuseScore: 86,
        latitude: 52.3676,
        longitude: 4.9041,
        source: "heuristic",
      },
      {
        ip: "198.51.100.27",
        country: "Reserved TEST-NET-2",
        countryCode: "XX",
        asn: "RFC5737",
        isp: "Documentation Test Block",
        abuseScore: 72,
        latitude: null,
        longitude: null,
        source: "heuristic",
      },
      {
        ip: "10.0.5.67",
        country: "Private Network",
        countryCode: "LAN",
        asn: "RFC1918",
        isp: "Internal Corporate / Local Subnet",
        abuseScore: 0,
        latitude: null,
        longitude: null,
        source: "heuristic",
      },
    ]);
    console.log("Inserted initial OSINT IP reputation cache entries");
  }

  const existingAudits = await db.select({ count: sql<number>`COUNT(*)` }).from(auditLogs);
  if (Number(existingAudits[0]?.count ?? 0) === 0) {
    await db.insert(auditLogs).values({
      actorId: 1,
      actorName: "SOC Administrator",
      action: "system.seeded",
      targetType: "database",
      targetId: "init",
      details: "Initialized SOC threat database, OSINT cache, and sample telemetry",
    });
  }

  const existingThreats = await db.select({ count: sql<number>`COUNT(*)` }).from(threats);
  if (!force && Number(existingThreats[0]?.count ?? 0) > 0) {
    console.log("Database already seeded (use --force to insert additional sample records).");
    process.exit(0);
  }

  // Seed threats
  const threatData = [
    {
      title: "DDoS Attack on Web Server Cluster",
      description: "Coordinated volumetric attack detected targeting primary web server cluster. Traffic spike of 450 Gbps observed from multiple source IPs.",
      threatType: "ddos" as const,
      severity: "critical" as const,
      sourceIp: "185.220.101.42",
      targetIp: "203.0.113.10",
      port: 80,
      protocol: "TCP",
      status: "active" as const,
      confidence: 0.97,
      mlPrediction: "malicious" as const,
      mitreTactic: "Impact",
      mitreTechnique: "T1498",
    },
    {
      title: "Suspicious Outbound C2 Communication",
      description: "Internal host establishing periodic connections to known command-and-control domain. Beaconing pattern detected with 5-minute intervals.",
      threatType: "malware" as const,
      severity: "high" as const,
      sourceIp: "10.0.15.23",
      targetIp: "45.142.212.100",
      port: 443,
      protocol: "HTTPS",
      status: "investigating" as const,
      confidence: 0.91,
      mlPrediction: "malicious" as const,
      mitreTactic: "Command and Control",
      mitreTechnique: "T1071.001",
    },
    {
      title: "Phishing Campaign Targeting Finance Team",
      description: "Mass phishing emails detected impersonating CEO requesting wire transfers. 47 emails intercepted before reaching inboxes.",
      threatType: "phishing" as const,
      severity: "high" as const,
      sourceIp: "203.0.113.55",
      targetIp: "internal",
      port: 25,
      protocol: "SMTP",
      status: "mitigated" as const,
      confidence: 0.88,
      mlPrediction: "malicious" as const,
      mitreTactic: "Initial Access",
      mitreTechnique: "T1566.002",
    },
    {
      title: "Brute Force Login Attempts on VPN Gateway",
      description: "Repeated failed authentication attempts against VPN gateway from single source IP. 2,847 attempts in 15 minutes.",
      threatType: "unauthorized_access" as const,
      severity: "high" as const,
      sourceIp: "91.203.164.18",
      targetIp: "vpn.company.com",
      port: 443,
      protocol: "HTTPS",
      status: "active" as const,
      confidence: 0.93,
      mlPrediction: "malicious" as const,
      mitreTactic: "Credential Access",
      mitreTechnique: "T1110",
    },
    {
      title: "Ransomware File Encryption Activity",
      description: "Abnormal file modification patterns detected on file server. Rapid sequential file encryption with known ransomware extension.",
      threatType: "ransomware" as const,
      severity: "critical" as const,
      sourceIp: "10.0.5.67",
      targetIp: "fileserver.internal",
      port: 445,
      protocol: "SMB",
      status: "active" as const,
      confidence: 0.96,
      mlPrediction: "malicious" as const,
      mitreTactic: "Impact",
      mitreTechnique: "T1486",
    },
    {
      title: "SQL Injection Attempt on Customer Portal",
      description: "Malicious SQL payload detected in customer portal login form. Union-based injection technique identified.",
      threatType: "sql_injection" as const,
      severity: "high" as const,
      sourceIp: "198.51.100.27",
      targetIp: "portal.company.com",
      port: 443,
      protocol: "HTTPS",
      status: "mitigated" as const,
      confidence: 0.89,
      mlPrediction: "malicious" as const,
      mitreTactic: "Initial Access",
      mitreTechnique: "T1190",
    },
    {
      title: "Cross-Site Scripting on Support Ticket Form",
      description: "Reflected XSS payload detected in support ticket submission. Script tag injection attempting to steal session cookies.",
      threatType: "xss" as const,
      severity: "medium" as const,
      sourceIp: "203.0.113.89",
      targetIp: "support.company.com",
      port: 443,
      protocol: "HTTPS",
      status: "resolved" as const,
      confidence: 0.82,
      mlPrediction: "malicious" as const,
      mitreTactic: "Initial Access",
      mitreTechnique: "T1189",
    },
    {
      title: "Large Volume Data Transfer to External Host",
      description: "Unusual outbound data transfer of 47GB detected from database server to unrecognized external IP address.",
      threatType: "data_exfiltration" as const,
      severity: "critical" as const,
      sourceIp: "10.0.2.15",
      targetIp: "185.220.101.77",
      port: 22,
      protocol: "SSH",
      status: "investigating" as const,
      confidence: 0.94,
      mlPrediction: "malicious" as const,
      mitreTactic: "Exfiltration",
      mitreTechnique: "T1041",
    },
    {
      title: "Botnet Member Detection - IRC Communication",
      description: "Host participating in IRC-based botnet communication channel. Known botnet signature matched.",
      threatType: "botnet" as const,
      severity: "medium" as const,
      sourceIp: "10.0.12.44",
      targetIp: "irc.darknet.com",
      port: 6667,
      protocol: "IRC",
      status: "mitigated" as const,
      confidence: 0.78,
      mlPrediction: "suspicious" as const,
      mitreTactic: "Command and Control",
      mitreTechnique: "T1071.004",
    },
    {
      title: "Insider Threat - Off-Hours Database Access",
      description: "Employee accessing sensitive customer database at 3:00 AM outside normal working hours. Query patterns deviate from baseline.",
      threatType: "insider_threat" as const,
      severity: "high" as const,
      sourceIp: "10.0.3.89",
      targetIp: "db-prod.internal",
      port: 3306,
      protocol: "MySQL",
      status: "investigating" as const,
      confidence: 0.85,
      mlPrediction: "suspicious" as const,
      mitreTactic: "Collection",
      mitreTechnique: "T1078",
    },
    {
      title: "Port Scanning Activity Detected",
      description: "Systematic port scanning detected from external IP targeting DMZ subnet. SYN scan pattern identified across ports 1-65535.",
      threatType: "unauthorized_access" as const,
      severity: "medium" as const,
      sourceIp: "198.51.100.55",
      targetIp: "192.168.1.0/24",
      port: 0,
      protocol: "TCP",
      status: "active" as const,
      confidence: 0.71,
      mlPrediction: "suspicious" as const,
      mitreTactic: "Reconnaissance",
      mitreTechnique: "T1046",
    },
    {
      title: "DNS Tunneling for Data Exfiltration",
      description: "Abnormal DNS query volume detected with large TXT records. Potential DNS tunneling for covert data exfiltration.",
      threatType: "data_exfiltration" as const,
      severity: "high" as const,
      sourceIp: "10.0.8.22",
      targetIp: "8.8.8.8",
      port: 53,
      protocol: "DNS",
      status: "active" as const,
      confidence: 0.87,
      mlPrediction: "malicious" as const,
      mitreTactic: "Exfiltration",
      mitreTechnique: "T1071.004",
    },
  ];

  // Insert threats with staggered dates
  const now = new Date();
  for (let i = 0; i < threatData.length; i++) {
    const date = new Date(now);
    date.setHours(date.getHours() - i * 3);
    await db.insert(threats).values({
      ...threatData[i],
      createdAt: date,
      updatedAt: date,
    });
  }
  console.log(`Inserted ${threatData.length} threats`);

  // Seed alerts
  const alertData = [
    { title: "Critical: DDoS Attack in Progress", message: "Volumetric DDoS attack detected on web server cluster. Immediate response required.", severity: "critical" as const, alertType: "new_threat" as const },
    { title: "High: C2 Communication Detected", message: "Internal host beaconing to known command-and-control server every 5 minutes.", severity: "high" as const, alertType: "ml_detection" as const },
    { title: "High: Phishing Campaign Blocked", message: "CEO impersonation phishing campaign intercepted. 47 emails quarantined.", severity: "high" as const, alertType: "new_threat" as const },
    { title: "Critical: Ransomware Activity", message: "File encryption patterns detected on file server. Isolate affected systems immediately.", severity: "critical" as const, alertType: "ml_detection" as const },
    { title: "Medium: XSS Attempt Blocked", message: "Cross-site scripting payload detected and blocked on support portal.", severity: "medium" as const, alertType: "system" as const },
    { title: "High: Data Exfiltration Detected", message: "47GB data transfer to external host from database server.", severity: "high" as const, alertType: "ml_detection" as const },
    { title: "High: Brute Force on VPN", message: "2,847 failed login attempts detected on VPN gateway from single IP.", severity: "high" as const, alertType: "new_threat" as const },
    { title: "Medium: Botnet Communication", message: "IRC botnet C2 channel detected on internal host.", severity: "medium" as const, alertType: "ml_detection" as const },
  ];

  for (let i = 0; i < alertData.length; i++) {
    const date = new Date(now);
    date.setMinutes(date.getMinutes() - i * 30);
    await db.insert(alerts).values({
      ...alertData[i],
      threatId: i + 1,
      isRead: i < 3,
      createdAt: date,
    });
  }
  console.log(`Inserted ${alertData.length} alerts`);

  // Seed reported issues
  const issueData = [
    { title: "False Positive: Legitimate Backup Traffic Flagged", description: "The system flagged our nightly backup traffic as data exfiltration. This is a known authorized process.", issueType: "false_positive" as const, priority: "high" as const, status: "open" as const },
    { title: "Feature Request: Custom Alert Thresholds", description: "We need the ability to configure custom ML confidence thresholds per threat category for our environment.", issueType: "feature_request" as const, priority: "medium" as const, status: "open" as const },
    { title: "Missed Threat: Slow HTTP DoS Attack", description: "A slowloris-style attack went undetected for 6 hours. The current model seems to miss low-and-slow attacks.", issueType: "missed_threat" as const, priority: "urgent" as const, status: "in_progress" as const },
    { title: "Dashboard Loading Very Slow", description: "The threats page takes over 30 seconds to load when filtering by date range. Need performance optimization.", issueType: "system_bug" as const, priority: "high" as const, status: "open" as const },
    { title: "MITRE Mapping Inaccuracy", description: "The SQL injection attempt was mapped to T1190 but should be T1090 based on the actual technique observed.", issueType: "data_inaccuracy" as const, priority: "low" as const, status: "resolved" as const },
  ];

  for (let i = 0; i < issueData.length; i++) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    await db.insert(reportedIssues).values({
      ...issueData[i],
      reportedBy: 1,
      createdAt: date,
      updatedAt: date,
    });
  }
  console.log(`Inserted ${issueData.length} reported issues`);

  // Seed network logs
  const protocols = ["TCP", "UDP", "ICMP", "HTTPS", "DNS", "SSH"];
  const logData = [];
  for (let i = 0; i < 50; i++) {
    const proto = protocols[Math.floor(Math.random() * protocols.length)];
    logData.push({
      sourceIp: `192.168.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
      destinationIp: `10.0.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
      sourcePort: Math.floor(Math.random() * 65535),
      destinationPort: [80, 443, 22, 53, 3306, 8080][Math.floor(Math.random() * 6)],
      protocol: proto,
      packetSize: Math.floor(Math.random() * 1500) + 64,
      flags: proto === "TCP" ? ["SYN", "ACK", "FIN", "RST"][Math.floor(Math.random() * 4)] : null,
      payloadHash: Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join(""),
      threatId: Math.random() > 0.7 ? Math.floor(Math.random() * 12) + 1 : null,
      timestamp: new Date(now.getTime() - Math.floor(Math.random() * 24 * 60 * 60 * 1000)),
    });
  }

  await db.insert(networkLogs).values(logData);
  console.log(`Inserted ${logData.length} network logs`);

  console.log("Seed completed successfully!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
