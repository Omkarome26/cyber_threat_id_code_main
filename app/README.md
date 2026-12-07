# Cyber Threat Intelligence — SOC Command Center

Full-stack Cyber Threat Intelligence (CTI) & Security Operations Center (SOC) dashboard built with **React 19, Vite, Tailwind CSS, shadcn/ui, Recharts, Hono, tRPC, and Drizzle ORM on MySQL**.

## Features

- **Automated Log Ingestion (`POST /api/v1/ingest`)**: Authenticated via `x-api-key` (managed in **Admin Panel → API Keys**). Evaluates incoming events with the deterministic heuristic engine, records `network_logs` and `threats`, enriches `sourceIp` via OSINT, and raises broadcast alerts.
- **Log Collector Script (`scripts/log-collector.ts`)**: Tails a log file and streams suspicious events to `/api/v1/ingest`.
- **OSINT IP Enrichment (`ip_reputation_cache`)**: Caches country, ASN, ISP, latitude/longitude, and abuse score using free `ip-api.com` + optional `ABUSEIPDB_API_KEY`, with deterministic heuristic fallback.
- **Real-Time SSE Alerts (`GET /api/events`)**: Hono `streamSSE` pushes critical alerts and ingested threats immediately to connected browsers (with automatic polling fallback + Pause/Resume controls).
- **Interactive SOC Workbench**:
  - Global `Ctrl+K` / `Cmd+K` Command Palette (`cmdk`)
  - Interactive Recharts analytics & MITRE ATT&CK heat-grid (click to drill down into `/threats`)
  - Resizable split-pane workbenches (`Threats` & `Alerts`)
  - Persistent remediation playbook checkboxes (`threat_remediation_progress`), copyable firewall rules (`ufw` / `iptables` / `nft`), and immutable SOC `audit_logs`
  - Optional Slack/Discord critical alert webhooks (`WEBHOOK_URL` or Settings UI)

## Local Setup

### 1. Configure Environment
Copy `.env.example` to `.env` inside `app/` and configure your MySQL database:
```env
DATABASE_URL=mysql://root@127.0.0.1:3306/cyber_threat_db
APP_ID=some-app-id
APP_SECRET=some-secret-key-12345-some-secret-key-12345
ENABLE_DEMO_LOGIN=true
```
Optional variables:
- `ABUSEIPDB_API_KEY` for AbuseIPDB IP reputation checks
- `GOOGLE_SAFE_BROWSING_KEY`, `VIRUSTOTAL_API_KEY`, `URLHAUS_AUTH_KEY` for external URL threat intel lookups
- `WEBHOOK_URL` for Slack or Discord critical alert notifications

### 2. Install Dependencies & Push Database Schema
```bash
cd app
npm install
npm run db:push
npm run db:seed
```

### 3. Start the Development Server
```bash
npm run dev
```
Open `http://localhost:3000/`. When `ENABLE_DEMO_LOGIN=true` (non-production only), you can sign in with **Demo Admin** (`admin` / `admin123`) or **Demo Analyst** (`analyst` / `analyst123`).

### 4. Run the Log Collector (Optional)
1. Sign in as Admin and go to **Admin Panel → API Keys** to create a collector key.
2. Run the collector pointing at the sample log file (or your own log file via `CTI_LOG_FILE`):
```bash
CTI_API_KEY=cti_live_your_key_here npm run collector
```

### 5. Verification Commands
```bash
npm run check   # TypeScript check (tsc -b)
npm test        # Vitest unit tests
npm run build   # Production Vite + Hono server bundle
```
