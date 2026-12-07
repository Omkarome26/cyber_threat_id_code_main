import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import type { UrlScanReport } from "../../api/lib/url-scanner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { CopyButton } from "@/components/CopyButton";
import { QueryError } from "@/components/QueryError";
import { toast } from "sonner";
import {
  GlobeLock,
  Search,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Lock,
  Unlock,
  ArrowRight,
  Server,
  Wrench,
  RefreshCw,
  Eye,
  PlusCircle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react";

const SCAN_STEPS = [
  { key: "dns", label: "DNS & IP Resolution" },
  { key: "ssl", label: "SSL/TLS Inspection" },
  { key: "headers", label: "Security Headers Audit" },
  { key: "intel", label: "Heuristic & Threat Intel" },
] as const;

function VerdictBadge({ verdict }: { verdict: string }) {
  if (verdict === "malicious") {
    return (
      <Badge variant="destructive" className="capitalize">
        Malicious
      </Badge>
    );
  }
  if (verdict === "suspicious") {
    return (
      <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 capitalize">
        Suspicious
      </Badge>
    );
  }
  return (
    <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 capitalize">
      Safe
    </Badge>
  );
}

function RiskGauge({ score, verdict }: { score: number; verdict: string }) {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;
  const strokeColor =
    verdict === "malicious" ? "#f43f5e" : verdict === "suspicious" ? "#f59e0b" : "#10b981";

  return (
    <div className="relative flex items-center justify-center h-24 w-24 shrink-0">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88">
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          className="text-muted/40"
        />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold font-mono tabular-nums">{score}</span>
        <span className="text-[10px] text-muted-foreground">/100</span>
      </div>
    </div>
  );
}

export default function UrlScanner() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();

  const [urlInput, setUrlInput] = useState("https://example.com");
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [activeScanId, setActiveScanId] = useState<number | null>(null);
  const [activeReport, setActiveReport] = useState<UrlScanReport | null>(null);
  const [historyPage, setHistoryPage] = useState(1);

  const {
    data: historyData,
    isLoading: historyLoading,
    isError: historyError,
    error: historyErrObj,
    refetch: refetchHistory,
  } = trpc.urlScanner.history.useQuery({ page: historyPage, pageSize: 8 });

  const scanMutation = trpc.urlScanner.scan.useMutation({
    onSuccess: (res) => {
      setActiveScanId(res.scanId);
      setActiveReport(res.report);
      void utils.urlScanner.history.invalidate();
      void utils.admin.auditLogs.invalidate();
      toast.success(
        `Scan complete: ${res.report.domain} is ${res.report.verdict.toUpperCase()} (${res.report.riskScore}/100)`
      );
    },
    onError: (err) => {
      toast.error(err.message || "Scan failed");
    },
  });

  const logThreatMutation = trpc.urlScanner.logAsThreat.useMutation({
    onSuccess: (threat) => {
      void utils.threat.list.invalidate();
      void utils.threat.stats.invalidate();
      void utils.alert.list.invalidate();
      void utils.alert.unread.invalidate();
      toast.success(`Logged "${threat?.title}" as an active threat & broadcast alert`, {
        action: threat
          ? {
              label: "Inspect",
              onClick: () => navigate(`/threats?id=${threat.id}`),
            }
          : undefined,
      });
    },
    onError: (err) => toast.error(err.message),
  });

  // Animate step progression while scan is in flight
  useEffect(() => {
    if (!scanMutation.isPending) {
      setActiveStepIdx(0);
      return;
    }
    setActiveStepIdx(0);
    const id = setInterval(() => {
      setActiveStepIdx((prev) => (prev < SCAN_STEPS.length - 1 ? prev + 1 : prev));
    }, 650);
    return () => clearInterval(id);
  }, [scanMutation.isPending]);

  const handleScan = (e: React.FormEvent, overrideUrl?: string, forceRefresh = false) => {
    e.preventDefault();
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) return;
    if (overrideUrl) setUrlInput(overrideUrl);
    scanMutation.mutate({ url: target, forceRefresh });
  };

  const inspectHistoryRow = async (id: number) => {
    try {
      const res = await utils.urlScanner.getById.fetch({ id });
      setActiveScanId(res.scanId);
      setActiveReport(res.report);
      setUrlInput(res.report.url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load scan report");
    }
  };

  const totalPages = Math.max(
    1,
    Math.ceil((historyData?.total ?? 0) / (historyData?.pageSize ?? 8))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <GlobeLock className="h-6 w-6 text-primary" />
          Website &amp; URL Cyber Threat Scanner
        </h2>
        <p className="text-muted-foreground text-sm mt-1">
          Verify any website link for phishing indicators, SSL/TLS issues, missing security headers, and threat-intel hits
        </p>
      </div>

      {/* Scanner Bar */}
      <Card className="border-primary/30 bg-card/80 backdrop-blur-md animate-card-reveal">
        <CardContent className="pt-6 space-y-4">
          <form onSubmit={(e) => handleScan(e)} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/login-verify"
                className="pl-9 h-10 font-mono text-sm"
                required
              />
            </div>
            <Button
              type="submit"
              className="h-10 px-6 shrink-0"
              disabled={scanMutation.isPending || !urlInput.trim()}
            >
              {scanMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Scanning...
                </>
              ) : (
                <>
                  <GlobeLock className="h-4 w-4 mr-2" />
                  Scan Website
                </>
              )}
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Quick test:</span>
            <button
              type="button"
              onClick={() => setUrlInput("https://example.com")}
              className="rounded-full border px-2.5 py-0.5 font-mono text-[11px] hover:border-primary/50 hover:text-primary transition-colors"
            >
              https://example.com
            </button>
            <button
              type="button"
              onClick={() => setUrlInput("http://secure-login-verify.example.xyz/account-update")}
              className="rounded-full border px-2.5 py-0.5 font-mono text-[11px] hover:border-amber-500/50 hover:text-amber-400 transition-colors"
            >
              http://secure-login-verify.example.xyz/account-update
            </button>
          </div>

          {/* Step-by-step live progress bar */}
          {scanMutation.isPending && (
            <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SCAN_STEPS.map((step, idx) => {
                  const done = idx < activeStepIdx;
                  const active = idx === activeStepIdx;
                  return (
                    <div
                      key={step.key}
                      className={`flex items-center gap-2 rounded border px-2.5 py-1.5 text-xs ${
                        active
                          ? "border-primary bg-primary/15 text-primary font-medium"
                          : done
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : "border-border/50 text-muted-foreground"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          active
                            ? "bg-primary animate-pulse"
                            : done
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/40"
                        }`}
                      />
                      <span className="truncate">{step.label}</span>
                    </div>
                  );
                })}
              </div>
              <Progress value={((activeStepIdx + 1) / SCAN_STEPS.length) * 100} className="h-1.5" />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Scan Results Dashboard */}
      {activeReport && (
        <div className="space-y-6 animate-card-reveal">
          {/* Verdict Banner */}
          <Card
            className={
              activeReport.verdict === "malicious"
                ? "border-rose-500/40 bg-rose-500/5"
                : activeReport.verdict === "suspicious"
                ? "border-amber-500/40 bg-amber-500/5"
                : "border-emerald-500/40 bg-emerald-500/5"
            }
          >
            <CardContent className="pt-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <RiskGauge score={activeReport.riskScore} verdict={activeReport.verdict} />
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <VerdictBadge verdict={activeReport.verdict} />
                      <Badge variant="outline" className="font-mono text-xs">
                        Headers Grade: {activeReport.headers.grade}
                      </Badge>
                      {activeReport.mitreTechnique && (
                        <Badge variant="outline" className="font-mono text-xs border-accent/40 text-accent">
                          MITRE {activeReport.mitreTechnique}
                        </Badge>
                      )}
                      {activeReport.cached && (
                        <Badge variant="secondary" className="text-[10px]">
                          Cached (&lt;10m)
                        </Badge>
                      )}
                    </div>
                    <h3 className="text-lg font-semibold font-mono break-all">
                      {activeReport.normalizedUrl}
                    </h3>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      Scanned {new Date(activeReport.scannedAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={scanMutation.isPending}
                    onClick={(e) => handleScan(e, activeReport.url, true)}
                  >
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                    Re-scan Live
                  </Button>
                  {activeScanId && (
                    <Button
                      size="sm"
                      variant={activeReport.verdict === "safe" ? "outline" : "destructive"}
                      disabled={logThreatMutation.isPending}
                      onClick={() => logThreatMutation.mutate({ scanId: activeScanId })}
                    >
                      <PlusCircle className="h-3.5 w-3.5 mr-1.5" />
                      {logThreatMutation.isPending ? "Logging..." : "Log as Threat"}
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Breakdown Cards Grid */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* SSL/TLS Status */}
            <Card className="hover-lift">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    {activeReport.ssl.valid ? (
                      <Lock className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Unlock className="h-4 w-4 text-rose-500" />
                    )}
                    SSL / TLS Certificate
                  </span>
                  <Badge variant={activeReport.ssl.valid ? "outline" : "destructive"} className="text-[10px]">
                    {activeReport.ssl.valid ? "Valid" : activeReport.ssl.enabled ? "Invalid" : "Missing"}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Issuer</span>
                  <span className="font-medium truncate max-w-[180px]">
                    {activeReport.ssl.issuer || "-"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Expires</span>
                  <span className="font-mono">
                    {activeReport.ssl.validTo
                      ? new Date(activeReport.ssl.validTo).toLocaleDateString()
                      : "-"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Days Remaining</span>
                  <span className="font-mono">
                    {activeReport.ssl.daysRemaining !== null ? activeReport.ssl.daysRemaining : "-"}
                  </span>
                </div>
                {activeReport.ssl.error && (
                  <p className="text-[11px] text-rose-400 pt-1">{activeReport.ssl.error}</p>
                )}
              </CardContent>
            </Card>

            {/* Security Headers Audit */}
            <Card className="hover-lift">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    HTTP Security Headers
                  </span>
                  <Badge variant="outline" className="font-mono text-xs">
                    Grade {activeReport.headers.grade} ({activeReport.headers.score}%)
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {activeReport.headers.items.map((item) => (
                  <div key={item.header} className="flex items-center justify-between">
                    <span className="font-mono text-[11px] truncate">{item.header}</span>
                    {item.present ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                    )}
                  </div>
                ))}
                {activeReport.headers.error && (
                  <p className="text-[11px] text-amber-400 pt-1">{activeReport.headers.error}</p>
                )}
              </CardContent>
            </Card>

            {/* DNS & Redirect Chain */}
            <Card className="hover-lift">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Server className="h-4 w-4 text-primary" />
                  DNS &amp; Redirect Chain
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                <div>
                  <span className="text-[10px] text-muted-foreground block">Resolved A Records</span>
                  {activeReport.dns.a.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {activeReport.dns.a.map((ip) => (
                        <span
                          key={ip}
                          className="inline-flex items-center gap-1 rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px]"
                        >
                          {ip}
                          <CopyButton value={ip} label="IP" />
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">None</span>
                  )}
                </div>

                <Separator />

                <div>
                  <span className="text-[10px] text-muted-foreground block mb-1">
                    Redirect Hops ({activeReport.redirectChain.length})
                  </span>
                  {activeReport.redirectChain.length > 0 ? (
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                      {activeReport.redirectChain.map((hop, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 font-mono text-[10px]">
                          <Badge variant="outline" className="text-[9px] px-1">
                            {hop.status}
                          </Badge>
                          <ArrowRight className="h-2.5 w-2.5 text-muted-foreground shrink-0" />
                          <span className="truncate">{hop.url}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">No HTTP response hops recorded</span>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Vendor Intel & Heuristic Detections */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-amber-500" />
                  Local Heuristic &amp; Phishing Findings ({activeReport.heuristicFindings.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Live technical checks &amp; URL phishing heuristics (no API key required)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {activeReport.heuristicFindings.length > 0 ? (
                  activeReport.heuristicFindings.map((f, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <span className="font-mono text-[10px] text-muted-foreground">{f.code}</span>
                        <p>{f.message}</p>
                      </div>
                      <Badge
                        variant={f.severity === "critical" || f.severity === "high" ? "destructive" : "outline"}
                        className="text-[10px] shrink-0"
                      >
                        +{f.points}
                      </Badge>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-emerald-400">
                    No phishing or structural URL anomalies detected.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-primary" />
                  External Threat Intelligence Vendors
                </CardTitle>
                <CardDescription className="text-xs">
                  Optional live lookups (Google Safe Browsing, VirusTotal, abuse.ch URLhaus)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {activeReport.vendorDetections.map((v) => (
                  <div
                    key={v.provider}
                    className="flex items-start justify-between gap-3 rounded-lg border p-2.5 text-xs"
                  >
                    <div>
                      <span className="font-medium block">{v.provider}</span>
                      <span className="text-[11px] text-muted-foreground">{v.details}</span>
                    </div>
                    <Badge
                      variant={
                        v.verdict === "flagged"
                          ? "destructive"
                          : v.status === "queried"
                          ? "outline"
                          : "secondary"
                      }
                      className="text-[10px] capitalize shrink-0"
                    >
                      {v.status === "queried" ? v.verdict : v.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* How to Overcome & What to Apply */}
          <Card className="border-primary/25">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Wrench className="h-4 w-4 text-primary" />
                How to Overcome &amp; What to Apply
              </CardTitle>
              <CardDescription className="text-xs">
                Exact remediation fixes for every detected misconfiguration or threat indicator
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {activeReport.remediation.map((item, idx) => (
                <div key={idx} className="rounded-lg border p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{item.title}</span>
                    <Badge
                      variant={
                        item.severity === "critical" || item.severity === "high"
                          ? "destructive"
                          : "outline"
                      }
                      className="text-[10px] capitalize"
                    >
                      {item.severity}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{item.fix}</p>
                  {item.snippet && (
                    <div className="relative">
                      <div className="absolute right-2 top-2">
                        <CopyButton value={item.snippet} label="config snippet" />
                      </div>
                      <pre className="rounded-md border bg-background/80 p-2.5 pr-10 font-mono text-[11px] text-cyan-300 overflow-x-auto">
                        {item.snippet}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Recent Scans History Table */}
      {historyError ? (
        <QueryError
          title="Failed to load URL scan history"
          message={historyErrObj?.message}
          onRetry={() => refetchHistory()}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent URL Scans</CardTitle>
            <CardDescription className="text-xs">
              Click Inspect to load a stored report or Re-scan to query live infrastructure again
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs">
                    <th className="text-left py-2.5 px-4 font-medium">Domain / URL</th>
                    <th className="text-left py-2.5 px-4 font-medium">Verdict</th>
                    <th className="text-left py-2.5 px-4 font-medium">Risk</th>
                    <th className="text-left py-2.5 px-4 font-medium">Headers</th>
                    <th className="text-left py-2.5 px-4 font-medium">SSL</th>
                    <th className="text-left py-2.5 px-4 font-medium">Scanned</th>
                    <th className="text-left py-2.5 px-4 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {historyLoading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i} className="border-b">
                        <td colSpan={7} className="py-3 px-4">
                          <div className="h-4 bg-muted rounded animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : historyData && historyData.items.length > 0 ? (
                    historyData.items.map((item) => (
                      <tr key={item.id} className="border-b last:border-0 hover:bg-muted/30 text-xs">
                        <td className="py-2.5 px-4">
                          <div className="font-medium">{item.domain}</div>
                          <div className="font-mono text-[10px] text-muted-foreground max-w-[260px] truncate">
                            {item.normalizedUrl}
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <VerdictBadge verdict={item.verdict} />
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums">{item.riskScore}/100</td>
                        <td className="py-2.5 px-4 font-mono">{item.headersGrade}</td>
                        <td className="py-2.5 px-4">
                          {item.sslValid ? (
                            <span className="text-emerald-500">Valid</span>
                          ) : (
                            <span className="text-rose-500">Invalid</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-muted-foreground whitespace-nowrap">
                          {new Date(item.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => inspectHistoryRow(item.id)}
                            >
                              <Eye className="h-3.5 w-3.5 mr-1" />
                              Inspect
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              disabled={scanMutation.isPending}
                              onClick={(e) => handleScan(e, item.url, true)}
                            >
                              <RefreshCw className="h-3.5 w-3.5 mr-1" />
                              Re-scan
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-muted-foreground text-xs">
                        No websites scanned yet. Paste a URL above to run your first threat verification.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {historyData && historyData.total > 0 && (
              <div className="flex items-center justify-between px-4 py-3 border-t text-xs text-muted-foreground">
                <span>
                  Page {historyPage} of {totalPages} ({historyData.total} scans)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2"
                    disabled={historyPage <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2"
                    disabled={historyPage >= totalPages}
                    onClick={() => setHistoryPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
