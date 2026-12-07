import { useState } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import type { EmailAnalysisReport } from "../../api/lib/email-analyzer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton } from "@/components/CopyButton";
import { QueryError } from "@/components/QueryError";
import { toast } from "sonner";
import {
  MailWarning,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  PlusCircle,
  ArrowRight,
  Wrench,
  Eye,
} from "lucide-react";

const SAMPLE_SPOOFED_HEADERS = `Return-Path: <bounce@mailer-update.xyz>
Received: from mail.corp-gateway.local (10.0.1.5) by mx.company.com; Mon, 07 Dec 2026 11:20:00 +0000
Received: from unknown-relay.ru ([185.220.101.42]) by mail.corp-gateway.local; Mon, 07 Dec 2026 11:19:45 +0000
Authentication-Results: mx.company.com;
  spf=fail (sender IP is 185.220.101.42) smtp.mailfrom=mailer-update.xyz;
  dkim=fail header.d=company-finance.com;
  dmarc=fail action=quarantine header.from=company-finance.com
From: "CEO Office" <ceo@company-finance.com>
Reply-To: <urgent-wire@collect-funds.xyz>
Subject: Urgent Wire Transfer Verification Required
Message-ID: <998123@mailer-update.xyz>`;

function AuthBadge({ label, status }: { label: string; status: string }) {
  const variant =
    status === "pass"
      ? "outline"
      : status === "fail"
      ? "destructive"
      : "secondary";
  const color =
    status === "pass"
      ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10"
      : "";
  return (
    <Badge variant={variant} className={`font-mono text-xs uppercase ${color}`}>
      {label}: {status}
    </Badge>
  );
}

export default function EmailAnalyzer() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [rawHeaders, setRawHeaders] = useState("");
  const [activeScanId, setActiveScanId] = useState<number | null>(null);
  const [activeReport, setActiveReport] = useState<EmailAnalysisReport | null>(null);

  const {
    data: history,
    isError: historyError,
    error: historyErrObj,
    refetch: refetchHistory,
  } = trpc.emailAnalyzer.history.useQuery();

  const analyzeMutation = trpc.emailAnalyzer.analyze.useMutation({
    onSuccess: (res) => {
      setActiveScanId(res.scanId);
      setActiveReport(res.report);
      void utils.emailAnalyzer.history.invalidate();
      toast.success(
        `Email analyzed: ${res.report.verdict.toUpperCase()} (${res.report.riskScore}/100)`
      );
    },
    onError: (err) => toast.error(err.message),
  });

  const logThreatMutation = trpc.emailAnalyzer.logAsThreat.useMutation({
    onSuccess: (threat) => {
      void utils.threat.list.invalidate();
      void utils.threat.stats.invalidate();
      void utils.alert.list.invalidate();
      void utils.alert.unread.invalidate();
      toast.success(`Logged "${threat?.title}" as an active threat`, {
        action: threat
          ? { label: "Inspect", onClick: () => navigate(`/threats?id=${threat.id}`) }
          : undefined,
      });
    },
    onError: (err) => toast.error(err.message),
  });

  const inspectHistory = async (id: number) => {
    try {
      const res = await utils.emailAnalyzer.getById.fetch({ id });
      setActiveScanId(res.scanId);
      setActiveReport(res.report);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load scan");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <MailWarning className="h-6 w-6 text-primary" />
          Email Header Phishing Analyzer
        </h2>
        <p className="text-muted-foreground text-sm mt-1">
          Inspect SPF, DKIM, DMARC alignment, domain spoofing mismatches, and chronological Received relay hops
        </p>
      </div>

      <Card className="border-primary/30 bg-card/80 backdrop-blur-md animate-card-reveal">
        <CardContent className="pt-6 space-y-3">
          <Textarea
            rows={7}
            value={rawHeaders}
            onChange={(e) => setRawHeaders(e.target.value)}
            placeholder="Paste raw email headers (.eml header block) here..."
            className="font-mono text-xs"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRawHeaders(SAMPLE_SPOOFED_HEADERS)}
            >
              Load Sample BEC Phishing Header
            </Button>
            <Button
              size="sm"
              disabled={analyzeMutation.isPending || rawHeaders.trim().length < 10}
              onClick={() => analyzeMutation.mutate({ rawHeaders })}
            >
              {analyzeMutation.isPending ? "Analyzing..." : "Analyze Email Headers"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {activeReport && (
        <div className="space-y-5 animate-card-reveal">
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
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      variant={activeReport.verdict === "malicious" ? "destructive" : "outline"}
                      className="capitalize"
                    >
                      {activeReport.verdict}
                    </Badge>
                    <Badge variant="outline" className="font-mono text-xs">
                      Risk: {activeReport.riskScore}/100
                    </Badge>
                    <AuthBadge label="SPF" status={activeReport.auth.spf} />
                    <AuthBadge label="DKIM" status={activeReport.auth.dkim} />
                    <AuthBadge label="DMARC" status={activeReport.auth.dmarc} />
                  </div>
                  <h3 className="text-lg font-semibold">{activeReport.subject}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-muted-foreground">
                    <div>From: <span className="font-mono text-foreground">{activeReport.fromAddress || "-"}</span></div>
                    <div>Return-Path: <span className="font-mono text-foreground">{activeReport.returnPathAddress || "-"}</span></div>
                    <div>Reply-To: <span className="font-mono text-foreground">{activeReport.replyToAddress || "-"}</span></div>
                  </div>
                </div>

                {activeScanId && (
                  <Button
                    size="sm"
                    variant={activeReport.verdict === "safe" ? "outline" : "destructive"}
                    disabled={logThreatMutation.isPending}
                    onClick={() => logThreatMutation.mutate({ scanId: activeScanId })}
                  >
                    <PlusCircle className="h-3.5 w-3.5 mr-1.5" />
                    Log as Threat
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Spoofing Flags */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  Spoofing &amp; Alignment Flags ({activeReport.flags.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {activeReport.flags.length > 0 ? (
                  activeReport.flags.map((flag, i) => (
                    <div key={i} className="flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs">
                      <div>
                        <span className="font-mono text-[10px] text-muted-foreground">{flag.code}</span>
                        <p>{flag.message}</p>
                      </div>
                      <Badge
                        variant={flag.severity === "critical" || flag.severity === "high" ? "destructive" : "outline"}
                        className="text-[10px] shrink-0"
                      >
                        +{flag.points}
                      </Badge>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-emerald-400">No spoofing indicators detected.</p>
                )}
              </CardContent>
            </Card>

            {/* Received Hop Chain */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Chronological Relay Hop Chain ({activeReport.hops.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 max-h-72 overflow-y-auto">
                {activeReport.hops.length > 0 ? (
                  activeReport.hops.map((hop) => (
                    <div key={hop.hopNumber} className="rounded-lg border p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-primary">
                          Hop #{hop.hopNumber}
                        </span>
                        {hop.ip && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                            {hop.ip}
                            <CopyButton value={hop.ip} label="relay IP" />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                        <span className="truncate">{hop.fromHost || "?"}</span>
                        <ArrowRight className="h-3 w-3 shrink-0" />
                        <span className="truncate">{hop.byHost || "?"}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground">No Received headers found.</p>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <Wrench className="h-4 w-4 text-primary" />
                Recommended Actions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-xs">
                {activeReport.remediation.map((step, i) => (
                  <li key={i} className="flex items-start gap-2">
                    {activeReport.verdict === "safe" ? (
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-500 mt-0.5 shrink-0" />
                    )}
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}

      {/* History */}
      {historyError ? (
        <QueryError
          title="Failed to load email analysis history"
          message={historyErrObj?.message}
          onRetry={() => refetchHistory()}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Email Analyses</CardTitle>
            <CardDescription className="text-xs">Click Inspect to view parsed headers &amp; relay hops</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs">
                    <th className="text-left py-2.5 px-4 font-medium">Subject</th>
                    <th className="text-left py-2.5 px-4 font-medium">From Domain</th>
                    <th className="text-left py-2.5 px-4 font-medium">Verdict</th>
                    <th className="text-left py-2.5 px-4 font-medium">Risk</th>
                    <th className="text-left py-2.5 px-4 font-medium">Analyzed</th>
                    <th className="text-left py-2.5 px-4 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {history && history.length > 0 ? (
                    history.map((row) => (
                      <tr key={row.id} className="border-b last:border-0 text-xs hover:bg-muted/30">
                        <td className="py-2.5 px-4 font-medium max-w-[220px] truncate">{row.subject}</td>
                        <td className="py-2.5 px-4 font-mono">{row.fromDomain || "-"}</td>
                        <td className="py-2.5 px-4">
                          <Badge
                            variant={row.verdict === "malicious" ? "destructive" : "outline"}
                            className="capitalize text-[10px]"
                          >
                            {row.verdict}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-4 font-mono">{row.riskScore}/100</td>
                        <td className="py-2.5 px-4 text-muted-foreground whitespace-nowrap">
                          {new Date(row.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => inspectHistory(row.id)}
                          >
                            <Eye className="h-3.5 w-3.5 mr-1" />
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                        No email headers analyzed yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
