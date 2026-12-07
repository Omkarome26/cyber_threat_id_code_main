export interface ResolutionStep {
  stepNumber: number;
  phase: "Triage" | "Containment" | "Eradication" | "Recovery";
  title: string;
  description: string;
  actionHint?: string;
  verification: string;
}

export interface ResolutionPlaybook {
  summary: string;
  estimatedTime: string;
  priorityAction: string;
  steps: ResolutionStep[];
  hardening: string[];
}

export interface ThreatPlaybookInput {
  id: number;
  title: string;
  threatType: string;
  severity: string;
  sourceIp?: string | null;
  targetIp?: string | null;
  port?: number | null;
  protocol?: string | null;
  mitreTactic?: string | null;
  mitreTechnique?: string | null;
}

const BASE_PLAYBOOKS: Record<
  string,
  {
    summary: string;
    estimatedTime: string;
    priorityAction: string;
    steps: Omit<ResolutionStep, "stepNumber">[];
    hardening: string[];
  }
> = {
  ddos: {
    summary: "Mitigate volumetric or protocol-level traffic floods and restore service availability.",
    estimatedTime: "15–45 mins",
    priorityAction: "Enable upstream rate limiting / BGP blackholing or WAF DDoS mitigation mode.",
    steps: [
      {
        phase: "Triage",
        title: "Verify traffic spike & attack vector",
        description: "Inspect ingress packet rate, SYN/UDP ratios, and top talker ASNs targeting the cluster.",
        actionHint: "Check edge load-balancer and NetFlow metrics for abnormal PPS surges.",
        verification: "Confirm attack protocol (SYN flood, UDP amplification, or HTTP L7).",
      },
      {
        phase: "Containment",
        title: "Apply edge rate-limiting & IP/ASN filtering",
        description: "Drop malicious source traffic at the perimeter firewall/WAF before it reaches application nodes.",
        verification: "Ingress bandwidth and connection queue depth begin returning to baseline.",
      },
      {
        phase: "Eradication",
        title: "Scrub & geo/rate-restrict residual flood sources",
        description: "Activate challenge-response (JS/CAPTCHA) for L7 HTTP floods and drop malformed packets.",
        verification: "Origin CPU and socket exhaustion remain below 60% for 10+ minutes.",
      },
      {
        phase: "Recovery",
        title: "Restore normal routing & document incident",
        description: "Gradually relax emergency strict rules, verify SLA latency, and archive pcap/flow logs.",
        verification: "Synthetic health checks pass across all edge endpoints.",
      },
    ],
    hardening: [
      "Enforce upstream scrubbing / Anycast DDoS protection.",
      "Configure SYN cookies and per-IP connection limits on ingress proxies.",
      "Disable unused UDP amplification services (NTP monlist, open DNS recursion).",
    ],
  },
  ransomware: {
    summary: "Immediately isolate infected endpoints to halt file encryption and lateral SMB/RPC spread.",
    estimatedTime: "1–4 hours",
    priorityAction: "Network-isolate the source host immediately—do NOT reboot before volatile memory capture.",
    steps: [
      {
        phase: "Containment",
        title: "Isolate affected host & block lateral ports",
        description: "Quarantine the endpoint via EDR/switch port shutdown and block SMB (445) / RPC lateral paths.",
        verification: "Host no longer has active SMB or east-west network sessions.",
      },
      {
        phase: "Triage",
        title: "Identify encryption process, patient zero & strain",
        description: "Collect running process list, ransom note, and suspicious file extension hashes.",
        verification: "Ransomware binary/hash and initial entry vector identified.",
      },
      {
        phase: "Eradication",
        title: "Revoke compromised credentials & purge persistence",
        description: "Disable compromised AD/service accounts, terminate scheduled tasks, and wipe infected hosts.",
        verification: "No unauthorized scheduled tasks, services, or C2 callbacks remain.",
      },
      {
        phase: "Recovery",
        title: "Restore from immutable offline backups",
        description: "Verify backup integrity via malware scan, restore data to clean builds, and patch entry flaw.",
        verification: "File shares restored cleanly with zero re-encryption alerts.",
      },
    ],
    hardening: [
      "Maintain immutable, air-gapped backups and test restores monthly.",
      "Disable SMBv1 and restrict lateral SMB/RDP via host firewalls.",
      "Enforce MFA on all VPN, RDP, and privileged admin accounts.",
    ],
  },
  malware: {
    summary: "Quarantine compromised host, sever C2 communications, and remove persistent malware artifacts.",
    estimatedTime: "30–90 mins",
    priorityAction: "Block outbound C2 IP/domain at egress firewall/DNS sinkhole and isolate host.",
    steps: [
      {
        phase: "Triage",
        title: "Capture process tree & network sockets",
        description: "Correlate outbound beaconing interval with running binaries, DLLs, and startup entries.",
        verification: "Malicious executable path and SHA-256 hash confirmed.",
      },
      {
        phase: "Containment",
        title: "Sinkhole C2 destination & quarantine endpoint",
        description: "Block the external C2 IP/domain at DNS and firewall layers; isolate endpoint on EDR.",
        verification: "Zero outbound connections observed to C2 destination.",
      },
      {
        phase: "Eradication",
        title: "Remove binary, registry run-keys & scheduled tasks",
        description: "Kill malicious processes, delete dropped payloads, and run a full offline AV/EDR scan.",
        verification: "Full endpoint scan returns clean with persistence mechanisms cleared.",
      },
      {
        phase: "Recovery",
        title: "Rotate host/user credentials & monitor",
        description: "Reset credentials used on the host and monitor telemetry for 48 hours for re-infection.",
        verification: "No recurring beacon patterns in DNS or proxy logs.",
      },
    ],
    hardening: [
      "Enable application allowlisting and restrict PowerShell/script execution.",
      "Inspect TLS/DNS egress traffic and alert on periodic beaconing.",
      "Keep OS and endpoint EDR signatures continuously updated.",
    ],
  },
  phishing: {
    summary: "Quarantine malicious emails, revoke exposed sessions/credentials, and block sender infrastructure.",
    estimatedTime: "20–60 mins",
    priorityAction: "Purge phishing emails from all user mailboxes and revoke active OAuth/SSO tokens for clickers.",
    steps: [
      {
        phase: "Triage",
        title: "Identify all recipients & clickers",
        description: "Search mail gateway and proxy logs for matching subject lines, sender domains, and URLs.",
        verification: "Complete list of targeted mailboxes and users who clicked links compiled.",
      },
      {
        phase: "Containment",
        title: "Purge emails & block malicious URLs/domains",
        description: "Soft/hard-delete messages across mailboxes and block destination domains at web proxy.",
        verification: "Mail search confirms 0 remaining copies in user inboxes.",
      },
      {
        phase: "Eradication",
        title: "Reset passwords & revoke active sessions",
        description: "Force password reset, revoke refresh tokens, and verify no malicious inbox forwarding rules.",
        verification: "Affected accounts show clean MFA login activity and no unknown mail rules.",
      },
      {
        phase: "Recovery",
        title: "Notify impacted users & update mail filters",
        description: "Update SPF/DKIM/DMARC policies and send targeted security awareness notice.",
        verification: "Subsequent test phishing payload blocked at gateway.",
      },
    ],
    hardening: [
      "Enforce phishing-resistant MFA (FIDO2/WebAuthn) for finance and admin staff.",
      "Configure strict DMARC (p=reject) and external sender warning banners.",
      "Block newly registered domains at the secure web gateway.",
    ],
  },
  unauthorized_access: {
    summary: "Block brute-force or unauthorized entry points, lock targeted accounts, and audit access logs.",
    estimatedTime: "20–60 mins",
    priorityAction: "Block offending source IP at perimeter/VPN gateway and enforce lockout on targeted accounts.",
    steps: [
      {
        phase: "Triage",
        title: "Check whether any login attempt succeeded",
        description: "Audit authentication logs around the burst window for successful logins or impossible travel.",
        verification: "Confirmed whether access was attempted-only or successfully breached.",
      },
      {
        phase: "Containment",
        title: "Block attacking IP & rate-limit auth endpoints",
        description: "Add source IP/CIDR to perimeter deny list and enable progressive backoff/CAPTCHA.",
        verification: "Failed login rate drops back to normal baseline.",
      },
      {
        phase: "Eradication",
        title: "Rotate compromised credentials & audit sessions",
        description: "Terminate active VPN/SSH/web sessions for any impacted accounts and rotate keys.",
        verification: "No unauthorized active sessions remain in identity provider.",
      },
      {
        phase: "Recovery",
        title: "Verify MFA enforcement & monitor",
        description: "Confirm all remote-access accounts require MFA and close unnecessary exposed ports.",
        verification: "Port scan confirms only authorized services are reachable.",
      },
    ],
    hardening: [
      "Require MFA and key-based SSH authentication (disable password SSH auth).",
      "Deploy fail2ban / automated IP reputation blocking on VPN and SSH gateways.",
      "Restrict management interfaces to jump hosts / zero-trust VPN.",
    ],
  },
  sql_injection: {
    summary: "Block exploit payloads at WAF, patch vulnerable query construction, and audit database integrity.",
    estimatedTime: "30–120 mins",
    priorityAction: "Enable strict WAF SQLi rule blocking and inspect DB logs for unauthorized UNION/DUMP queries.",
    steps: [
      {
        phase: "Triage",
        title: "Identify vulnerable endpoint & payload impact",
        description: "Review HTTP access logs and DB query logs to determine if data was extracted or modified.",
        verification: "Exact vulnerable route/parameter and query scope documented.",
      },
      {
        phase: "Containment",
        title: "Apply WAF virtual patch & block attacker IP",
        description: "Block the offending IP and enforce strict WAF SQLi signatures on the affected URI.",
        verification: "Replay of exploit payload returns HTTP 403 at WAF.",
      },
      {
        phase: "Eradication",
        title: "Refactor to parameterized queries / prepared statements",
        description: "Eliminate string concatenation in SQL queries and enforce least-privilege DB user permissions.",
        verification: "Code review and DAST/unit tests confirm SQLi payload is safely escaped.",
      },
      {
        phase: "Recovery",
        title: "Rotate DB credentials & verify data integrity",
        description: "Rotate DB secrets if exposure is suspected and audit recent table rows for tampering.",
        verification: "Database audit shows no unauthorized schema or user additions.",
      },
    ],
    hardening: [
      "Use parameterized ORM queries everywhere—never interpolate user input.",
      "Grant the web app DB user only SELECT/INSERT/UPDATE on needed tables (no DROP/FILE).",
      "Hide detailed SQL error messages from HTTP responses.",
    ],
  },
  xss: {
    summary: "Sanitize untrusted input/output, invalidate exposed session cookies, and deploy strict CSP.",
    estimatedTime: "20–60 mins",
    priorityAction: "Patch output encoding on the affected form/route and ensure session cookies are HttpOnly.",
    steps: [
      {
        phase: "Triage",
        title: "Determine XSS type (Reflected, Stored, or DOM)",
        description: "Check whether the script payload was persisted in the database or reflected in URL params.",
        verification: "Affected input field, storage table (if stored), and victim scope identified.",
      },
      {
        phase: "Containment",
        title: "Remove stored payloads & block attacker IP at WAF",
        description: "Purge any stored script payloads from DB records and enable WAF XSS filtering.",
        verification: "Visiting affected pages no longer executes injected script.",
      },
      {
        phase: "Eradication",
        title: "Enforce contextual output encoding & sanitization",
        description: "Escape HTML output, sanitize rich-text inputs, and enforce HttpOnly + SameSite cookies.",
        verification: "Regression test with standard XSS vectors renders inert text only.",
      },
      {
        phase: "Recovery",
        title: "Rotate affected user sessions & enable CSP",
        description: "Invalidate potentially stolen sessions and deploy a restrictive Content-Security-Policy.",
        verification: "Browser DevTools shows CSP blocking inline script execution.",
      },
    ],
    hardening: [
      "Set `HttpOnly`, `Secure`, and `SameSite=Lax` on all authentication cookies.",
      "Deploy a strict `Content-Security-Policy` header without `unsafe-inline`.",
      "Validate and sanitize all user-supplied markdown/HTML server-side.",
    ],
  },
  data_exfiltration: {
    summary: "Sever unauthorized outbound transfers, lock compromised data stores, and assess breach scope.",
    estimatedTime: "1–3 hours",
    priorityAction: "Block outbound traffic to destination IP/domain immediately and revoke data-store credentials.",
    steps: [
      {
        phase: "Containment",
        title: "Terminate active egress flow & block destination",
        description: "Drop active connections to the external destination IP and block the port/protocol egress.",
        verification: "NetFlow/firewall confirms outbound byte transfer dropped to zero.",
      },
      {
        phase: "Triage",
        title: "Quantify transferred volume & accessed datasets",
        description: "Analyze proxy, DNS, and DB audit logs to determine which files or records were staged.",
        verification: "Exact tables/directories and byte volume accounted for.",
      },
      {
        phase: "Eradication",
        title: "Revoke compromised API keys, SSH keys & service accounts",
        description: "Rotate credentials on the affected server and remove any staging archives or tunnels.",
        verification: "Unauthorized tunnel tools/scripts removed and all secrets rotated.",
      },
      {
        phase: "Recovery",
        title: "Engage compliance/legal & tighten DLP",
        description: "Document affected data classification for breach notification and apply egress DLP rules.",
        verification: "Egress anomaly alerts verified operational.",
      },
    ],
    hardening: [
      "Enforce strict egress firewall allowlisting from production database subnets.",
      "Enable DLP alerts on large outbound transfers and high-entropy DNS TXT queries.",
      "Encrypt sensitive data at rest and audit bulk export queries.",
    ],
  },
  botnet: {
    summary: "Isolate bot-infected host, sever IRC/C2 control channel, and remediate initial exploit.",
    estimatedTime: "30–90 mins",
    priorityAction: "Block C2 port/IP at egress firewall and isolate the internal host.",
    steps: [
      {
        phase: "Containment",
        title: "Block botnet C2 channel & isolate internal host",
        description: "Drop outbound traffic on the control port/domain and quarantine the host from the LAN.",
        verification: "No C2 heartbeats or outbound scan bursts from host.",
      },
      {
        phase: "Triage",
        title: "Identify bot client binary & entry vector",
        description: "Inspect running processes, open sockets, and vulnerable exposed services on the host.",
        verification: "Bot binary hash and compromise entry point confirmed.",
      },
      {
        phase: "Eradication",
        title: "Remove bot payload & re-image if rootkit suspected",
        description: "Clean persistence entries, patch vulnerable software, or rebuild host from golden image.",
        verification: "Endpoint EDR scan reports zero active threats.",
      },
      {
        phase: "Recovery",
        title: "Restore network access & monitor east-west traffic",
        description: "Rejoin host to VLAN and monitor for any peer-to-peer botnet scanning.",
        verification: "Clean telemetry for 24+ hours.",
      },
    ],
    hardening: [
      "Block outbound IRC (6667) and unauthorized P2P ports by default.",
      "Patch internet-facing services and disable default IoT/service credentials.",
      "Segment internal workloads to prevent lateral botnet propagation.",
    ],
  },
  insider_threat: {
    summary: "Suspend suspicious privileged access, preserve forensic audit trails, and review data access.",
    estimatedTime: "1–3 hours",
    priorityAction: "Temporarily suspend anomalous account/VPN privileges while preserving audit logs.",
    steps: [
      {
        phase: "Triage",
        title: "Correlate off-hours activity with HR/change tickets",
        description: "Verify whether the database/system access aligns with an approved maintenance window.",
        verification: "Confirmed unauthorized or anomalous user session.",
      },
      {
        phase: "Containment",
        title: "Suspend account sessions & restrict sensitive DB access",
        description: "Revoke active tokens/VPN leases and temporarily disable privileged role assignments.",
        verification: "Target user cannot initiate new queries against sensitive systems.",
      },
      {
        phase: "Eradication",
        title: "Preserve forensic logs & check for backdoor accounts",
        description: "Export immutable query/auth logs and verify no secondary accounts or API tokens were created.",
        verification: "No unauthorized API keys, SSH keys, or privilege escalations exist.",
      },
      {
        phase: "Recovery",
        title: "Coordinate with HR/Security & enforce least privilege",
        description: "Complete investigation report and re-scope RBAC permissions to minimum required.",
        verification: "Role permissions audited and approved by data owner.",
      },
    ],
    hardening: [
      "Enforce Just-In-Time (JIT) privileged access with approval workflows.",
      "Alert on off-hours bulk queries and anomalous DB access patterns.",
      "Implement separation of duties for production database administration.",
    ],
  },
};

export function buildResolutionPlaybook(threat: ThreatPlaybookInput): ResolutionPlaybook {
  const base = BASE_PLAYBOOKS[threat.threatType] ?? BASE_PLAYBOOKS.malware;

  const srcInfo = threat.sourceIp ? `Source IP ${threat.sourceIp}` : "the offending source IP";
  const dstInfo = threat.targetIp ? `target ${threat.targetIp}` : "the affected target";
  const portProto =
    threat.port && threat.protocol
      ? `port ${threat.port}/${threat.protocol}`
      : threat.port
      ? `port ${threat.port}`
      : threat.protocol
      ? `protocol ${threat.protocol}`
      : "affected service ports";

  const mitreNote =
    threat.mitreTactic && threat.mitreTechnique
      ? ` Mapped to MITRE ATT&CK ${threat.mitreTactic} (${threat.mitreTechnique}).`
      : "";

  const tailoredSteps: ResolutionStep[] = base.steps.map((s, idx) => {
    let description = s.description;
    if (idx === 0) {
      description = `${s.description} Focus telemetry review on ${srcInfo} communicating with ${dstInfo} over ${portProto}.${mitreNote}`;
    } else if (idx === 1 && (threat.sourceIp || threat.port)) {
      description = `${s.description} Target firewall/ACL rule: deny ${srcInfo} -> ${dstInfo} on ${portProto}.`;
    }
    return {
      stepNumber: idx + 1,
      ...s,
      description,
    };
  });

  return {
    summary: base.summary,
    estimatedTime: base.estimatedTime,
    priorityAction: `${base.priorityAction}${threat.sourceIp ? ` (${threat.sourceIp})` : ""}`,
    steps: tailoredSteps,
    hardening: base.hardening,
  };
}
