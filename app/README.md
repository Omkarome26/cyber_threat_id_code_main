# Cyber Threat Intelligence — SOC Command Center

Full-stack Cyber Threat Intelligence (CTI) & Security Operations Center (SOC) platform built with **React 19, Vite, Tailwind CSS, shadcn/ui, Recharts, Hono, tRPC, Drizzle ORM on MySQL, and Vitest**.

## Enterprise SOC Capabilities

- **Tiered SOC RBAC & TOTP 2FA**:
  - Three role tiers: `analyst` (Tier-1: view telemetry, run scanners, report threats/issues), `responder` (Tier-2: update threat statuses, complete remediation playbooks, resolve issues), and `admin` (Tier-3: user governance with self-demotion & last-admin protection, API keys, delete records, incident simulator).
  - Optional RFC-6238 **TOTP Two-Factor Authentication** configurable in **Settings** (`otpauth://` QR SVG + 6-digit verification).
- **Threat Analysis Tools**:
  - **Website / URL Threat Scanner (`/url-scanner`)**: SSRF-hardened live DNS, TLS/SSL certificate, HTTP security header (`A–F` grade), redirect chain, and phishing heuristic analyzer + optional Google Safe Browsing, VirusTotal, and URLhaus lookups.
  - **Zero-Upload File Hash Checker (`/hash-checker`)**: Computes `SHA-256` locally in-browser via Web Crypto API (`crypto.subtle.digest`) without uploading files; checks local signatures + optional MalwareBazaar / VirusTotal.
  - **Email Header Phishing Analyzer (`/email-analyzer`)**: Parses `SPF`/`DKIM`/`DMARC`, `From`/`Return-Path`/`Reply-To` spoofing mismatches, and chronological `Received` relay hops.
  - **Active Exploits (CISA KEV)** on Dashboard: Fetches & caches CISA Known Exploited Vulnerabilities in MySQL (`cisa_kev_cache`, 12h TTL) with search & ransomware filtering.
- **Enterprise Threat Sharing, SLA Tracking & Automation**:
  - **STIX 2.1 JSON Export** & **Executive Print-Ready PDF Incident Report** in the Threat Inspector.
  - **Response SLA Tracking**: Severity-based SLAs (`critical`: 15m, `high`: 60m, `medium`: 4h, `low`: 24h) with live countdown badges and compliance percentage.
  - **Log Ingestion (`POST /api/v1/ingest`) & Collector (`scripts/log-collector.ts`)**, **OSINT IP Enrichment (`ip_reputation_cache`)**, **Real-Time SSE (`/api/events`)**, **Audit Logs**, and **Slack/Discord Webhooks**.

## Local Setup

### 1. Configure Environment
Copy `.env.example` to `.env` inside `app/`:
```env
DATABASE_URL=mysql://root@127.0.0.1:3306/cyber_threat_db
APP_ID=cti-soc-app
APP_SECRET=some-secret-key-12345-some-secret-key-12345
ENABLE_DEMO_LOGIN=true
```
Optional keys in `.env`:
- `ABUSEIPDB_API_KEY` (IP reputation)
- `GOOGLE_SAFE_BROWSING_KEY`, `VIRUSTOTAL_API_KEY`, `URLHAUS_AUTH_KEY`, `MALWAREBAZAAR_API_KEY` (external URL & hash lookups)
- `WEBHOOK_URL` (Slack or Discord critical alerts)

### 2. Install, Migrate & Seed Database
```bash
cd app
npm install
npm run db:push
npm run db:seed
```

### 3. Start Development Server
```bash
npm run dev
```
Open `http://localhost:3000/`.
- Default credentials:
  - **Admin (T3)**: `admin` / `admin123`
  - **Responder (T2)**: `responder` / `responder123`
  - **Analyst (T1)**: `analyst` / `analyst123`
- When `ENABLE_DEMO_LOGIN=true` (non-production only), quick demo buttons bypass 2FA for local testing.

### 4. Run Log Collector (Optional)
Create an API key in **Admin Panel → API Keys**, then run:
```bash
CTI_API_KEY=cti_live_your_key_here npm run collector
```

### 5. Verification Commands
```bash
npm run check   # TypeScript check (tsc -b)
npm test        # Vitest automated suite
npm run build   # Production Vite + Hono bundle
```
