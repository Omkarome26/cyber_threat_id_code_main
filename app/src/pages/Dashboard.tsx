import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { computeSlaCompliancePercent, evaluateThreatSla } from "@contracts/sla";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { QueryError } from "@/components/QueryError";
import { CopyButton } from "@/components/CopyButton";
import { useLiveStream } from "@/components/LiveStreamContext";
import { toast } from "sonner";
import {
  Shield,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Activity,
  Grid3X3,
  Clock,
  Bug,
  Search,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const SEVERITY_COLORS: Record<string, string> = {
  critical: "#f43f5e",
  high: "#f97316",
  medium: "#f59e0b",
  low: "#38bdf8",
};

function KpiCard({
  title,
  value,
  description,
  icon: Icon,
  variant = "default",
  staggerClass = "",
}: {
  title: string;
  value: number;
  description: string;
  icon: React.ElementType;
  variant?: "default" | "critical" | "warning" | "success";
  staggerClass?: string;
}) {
  const variantStyles = {
    default: "bg-card border-border/80",
    critical: "bg-destructive/5 border-destructive/30",
    warning: "bg-amber-500/5 border-amber-500/30",
    success: "bg-emerald-500/5 border-emerald-500/30",
  };

  const iconColors = {
    default: "text-primary",
    critical: "text-destructive",
    warning: "text-amber-500",
    success: "text-emerald-500",
  };

  return (
    <Card className={`${variantStyles[variant]} hover-lift animate-card-reveal ${staggerClass}`}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className={`h-4 w-4 ${iconColors[variant]}`} />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold tracking-tight">
          <AnimatedNumber value={value} />
        </div>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { paused } = useLiveStream();
  const pollInterval = paused ? false : 15000;
  const [kevSearch, setKevSearch] = useState("");
  const [kevRansomwareOnly, setKevRansomwareOnly] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const utils = trpc.useUtils();
  const {
    data: kevData,
    isLoading: kevLoading,
  } = trpc.kev.list.useQuery(
    { search: kevSearch || undefined, ransomwareOnly: kevRansomwareOnly },
    { staleTime: 1000 * 60 * 10 }
  );

  const refreshKev = trpc.kev.refresh.useMutation({
    onSuccess: (res) => {
      void utils.kev.list.invalidate();
      toast.success(`CISA KEV feed refreshed (${res.source})`);
    },
    onError: (err) => toast.error(err.message),
  });

  const {
    data: threatStats,
    isLoading: threatLoading,
    isError: threatError,
    error: threatErrObj,
    refetch: refetchStats,
  } = trpc.threat.stats.useQuery(undefined, { refetchInterval: pollInterval });

  const { isLoading: alertLoading } = trpc.alert.stats.useQuery(undefined, {
    refetchInterval: pollInterval,
  });
  const { data: issueStats, isLoading: issueLoading } = trpc.issue.stats.useQuery(undefined, {
    refetchInterval: pollInterval,
  });
  const { data: recentThreats } = trpc.threat.list.useQuery({}, { refetchInterval: pollInterval });
  const { data: unreadAlerts } = trpc.alert.unread.useQuery(undefined, {
    refetchInterval: paused ? false : 10000,
  });

  const isLoading = threatLoading || alertLoading || issueLoading;

  if (threatError) {
    return (
      <QueryError
        title="Unable to load SOC dashboard metrics"
        message={threatErrObj?.message}
        onRetry={() => refetchStats()}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[120px] rounded-lg" />
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-[300px] rounded-lg" />
          <Skeleton className="h-[300px] rounded-lg" />
        </div>
      </div>
    );
  }

  const severityData = threatStats?.severityDistribution
    ? Object.entries(threatStats.severityDistribution).map(([name, value]) => ({
        name,
        value,
        color: SEVERITY_COLORS[name] || "#38bdf8",
      }))
    : [];

  const categoryData = Object.entries(threatStats?.typeDistribution ?? {})
    .map(([rawType, count]) => ({
      rawType,
      label: rawType.replace(/_/g, " "),
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 7);

  const tacticEntries = Object.entries(threatStats?.mitreTacticDistribution ?? {}).sort(
    ([, a], [, b]) => b - a
  );
  const maxTacticCount = Math.max(1, ...tacticEntries.map(([, c]) => c));
  const slaCompliancePct = computeSlaCompliancePercent(recentThreats ?? [], nowMs);
  const breachedActiveCount = (recentThreats ?? []).filter(
    (t) => t.status === "active" && evaluateThreatSla(t, nowMs).breached
  ).length;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Threats"
          value={threatStats?.total ?? 0}
          description="All detected indicators"
          icon={Shield}
          variant="default"
          staggerClass="stagger-1"
        />
        <KpiCard
          title="Critical & High"
          value={(threatStats?.critical ?? 0) + (threatStats?.high ?? 0)}
          description="Priority severity events"
          icon={ShieldAlert}
          variant="critical"
          staggerClass="stagger-2"
        />
        <KpiCard
          title="Active Threats"
          value={threatStats?.active ?? 0}
          description="Currently monitored"
          icon={Activity}
          variant="warning"
          staggerClass="stagger-3"
        />
        <KpiCard
          title="Mitigated"
          value={threatStats?.mitigated ?? 0}
          description="Contained or mitigated"
          icon={ShieldCheck}
          variant="success"
          staggerClass="stagger-4"
        />
      </div>

      {/* Interactive Recharts Analytics Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 7-Day Threat Velocity Area Chart */}
        <Card className="lg:col-span-2 animate-card-reveal stagger-2">
          <CardHeader>
            <CardTitle className="text-sm font-medium">7-Day Threat Velocity</CardTitle>
            <CardDescription>Daily threat intake aggregated in MySQL</CardDescription>
          </CardHeader>
          <CardContent className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={threatStats?.timeline ?? []}>
                <defs>
                  <linearGradient id="threatVelocityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  fill="url(#threatVelocityGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Interactive Severity Pie Chart */}
        <Card className="animate-card-reveal stagger-3">
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Severity Breakdown
            </CardTitle>
            <CardDescription>Click a slice to filter Threats</CardDescription>
          </CardHeader>
          <CardContent className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={severityData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={3}
                  className="cursor-pointer outline-none"
                  onClick={(entry) => {
                    if (entry?.name) {
                      navigate(`/threats?severity=${encodeURIComponent(entry.name)}`);
                    }
                  }}
                >
                  {severityData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Category Bar Chart + MITRE Heat-Grid + System Health */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Interactive Threat Category Bar Chart */}
        <Card className="animate-card-reveal stagger-3">
          <CardHeader>
            <CardTitle className="text-sm font-medium">Threat Categories</CardTitle>
            <CardDescription>Click a bar to drill down into /threats</CardDescription>
          </CardHeader>
          <CardContent className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis
                  dataKey="label"
                  type="category"
                  width={105}
                  tick={{ fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="count"
                  fill="#22d3ee"
                  radius={[0, 4, 4, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    if (entry?.rawType) {
                      navigate(`/threats?threatType=${encodeURIComponent(entry.rawType)}`);
                    }
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Compact MITRE ATT&CK Tactics Heat-Grid */}
        <Card className="animate-card-reveal stagger-4">
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Grid3X3 className="h-4 w-4 text-accent" />
              MITRE ATT&amp;CK Heat-Grid
            </CardTitle>
            <CardDescription>Tactic density across recorded detections</CardDescription>
          </CardHeader>
          <CardContent>
            {tacticEntries.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {tacticEntries.map(([tactic, count]) => {
                  const ratio = count / maxTacticCount;
                  const heatStyle =
                    ratio >= 0.75
                      ? "bg-rose-500/20 border-rose-500/40 text-rose-300"
                      : ratio >= 0.45
                      ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                      : "bg-cyan-500/10 border-cyan-500/25 text-cyan-300";

                  return (
                    <button
                      key={tactic}
                      type="button"
                      onClick={() => navigate(`/threats?search=${encodeURIComponent(tactic)}`)}
                      className={`rounded-lg border p-2.5 text-left transition-transform hover:-translate-y-0.5 ${heatStyle}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium truncate">{tactic}</span>
                        <span className="font-mono text-xs font-bold tabular-nums">{count}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-8 text-center">
                No MITRE tactics mapped yet.
              </p>
            )}
          </CardContent>
        </Card>

        {/* System Health */}
        <Card className="animate-card-reveal stagger-5">
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-500" />
              SOC Operational Health
            </CardTitle>
            <CardDescription>Alerts &amp; analyst issue queue</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">SLA Compliance</span>
              <Badge
                variant={slaCompliancePct < 70 ? "destructive" : "outline"}
                className={
                  slaCompliancePct >= 70
                    ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30 font-mono"
                    : "font-mono"
                }
              >
                {slaCompliancePct}% ({breachedActiveCount} breached)
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Unread Alerts</span>
              <Badge variant={unreadAlerts && unreadAlerts.length > 0 ? "destructive" : "secondary"}>
                {unreadAlerts?.length ?? 0}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Open Issues</span>
              <Badge variant="outline">{issueStats?.open ?? 0}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">In Progress</span>
              <Badge variant="outline">{issueStats?.inProgress ?? 0}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Resolved Issues</span>
              <Badge
                variant="outline"
                className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
              >
                {issueStats?.resolved ?? 0}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Threats Table */}
      <Card className="animate-card-reveal stagger-6">
        <CardHeader>
          <CardTitle>Recent Threats</CardTitle>
          <CardDescription>Click a row to inspect in the Threats Workbench</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Title</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Type</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Severity</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Source IP</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Status</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">SLA</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Heuristic</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Time</th>
                </tr>
              </thead>
              <tbody>
                {recentThreats?.slice(0, 6).map((threat) => {
                  const sla = evaluateThreatSla(threat, nowMs);
                  return (
                  <tr
                    key={threat.id}
                    onClick={() => navigate(`/threats?id=${threat.id}`)}
                    className="border-b last:border-0 hover:bg-muted/40 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-2 font-medium max-w-[230px] truncate">{threat.title}</td>
                    <td className="py-3 px-2">
                      <Badge variant="outline" className="text-xs capitalize">
                        {threat.threatType.replace(/_/g, " ")}
                      </Badge>
                    </td>
                    <td className="py-3 px-2">
                      <Badge
                        variant={
                          threat.severity === "critical"
                            ? "destructive"
                            : threat.severity === "high"
                            ? "default"
                            : "secondary"
                        }
                        className="text-xs capitalize"
                      >
                        {threat.severity}
                      </Badge>
                    </td>
                    <td className="py-3 px-2 font-mono text-xs text-muted-foreground">
                      <div className="inline-flex items-center gap-1">
                        <span>{threat.sourceIp || "-"}</span>
                        {threat.sourceIp && <CopyButton value={threat.sourceIp} label="IP" />}
                      </div>
                    </td>
                    <td className="py-3 px-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs capitalize ${
                          threat.status === "active"
                            ? "text-rose-500"
                            : threat.status === "mitigated"
                            ? "text-emerald-500"
                            : threat.status === "investigating"
                            ? "text-amber-500"
                            : "text-sky-500"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            threat.status === "active"
                              ? "bg-rose-500"
                              : threat.status === "mitigated"
                              ? "bg-emerald-500"
                              : threat.status === "investigating"
                              ? "bg-amber-500"
                              : "bg-sky-500"
                          }`}
                        />
                        {threat.status}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      {threat.status === "active" ? (
                        <Badge
                          variant={sla.breached ? "destructive" : "outline"}
                          className="text-[10px] font-mono whitespace-nowrap"
                        >
                          <Clock className="h-2.5 w-2.5 mr-1" />
                          {sla.label}
                        </Badge>
                      ) : (
                        <span className="text-[11px] text-muted-foreground font-mono">
                          {sla.label}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-2">
                      <Badge
                        variant="outline"
                        className={`text-xs capitalize ${
                          threat.mlPrediction === "malicious"
                            ? "border-rose-500/30 text-rose-500 bg-rose-500/10"
                            : threat.mlPrediction === "suspicious"
                            ? "border-amber-500/30 text-amber-500 bg-amber-500/10"
                            : "border-emerald-500/30 text-emerald-500 bg-emerald-500/10"
                        }`}
                      >
                        {threat.mlPrediction}
                      </Badge>
                    </td>
                    <td className="py-3 px-2 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(threat.createdAt).toLocaleString()}
                    </td>
                  </tr>
                  );
                })}
                {(!recentThreats || recentThreats.length === 0) && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-muted-foreground text-xs">
                      No threats recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Active Exploits (CISA KEV Feed) */}
      <Card className="animate-card-reveal stagger-6">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Bug className="h-4 w-4 text-rose-500" />
                Active Exploits (CISA KEV)
              </CardTitle>
              <CardDescription>
                CISA Known Exploited Vulnerabilities cached in MySQL (12h TTL)
                {kevData?.source ? ` • Source: ${kevData.source.replace(/_/g, " ")}` : ""}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Filter CVE, vendor..."
                  value={kevSearch}
                  onChange={(e) => setKevSearch(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <Button
                variant={kevRansomwareOnly ? "destructive" : "outline"}
                size="sm"
                className="h-8 text-xs"
                onClick={() => setKevRansomwareOnly((v) => !v)}
              >
                Ransomware Linked
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={refreshKev.isPending}
                onClick={() => refreshKev.mutate()}
              >
                <RefreshCw className={`h-3.5 w-3.5 mr-1 ${refreshKev.isPending ? "animate-spin" : ""}`} />
                Sync
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto max-h-[320px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs">
                  <th className="text-left py-2.5 px-2 font-medium text-muted-foreground">CVE ID</th>
                  <th className="text-left py-2.5 px-2 font-medium text-muted-foreground">Vendor</th>
                  <th className="text-left py-2.5 px-2 font-medium text-muted-foreground">Product</th>
                  <th className="text-left py-2.5 px-2 font-medium text-muted-foreground">Vulnerability</th>
                  <th className="text-left py-2.5 px-2 font-medium text-muted-foreground">Due Date</th>
                  <th className="text-left py-2.5 px-2 font-medium text-muted-foreground">Ransomware</th>
                </tr>
              </thead>
              <tbody>
                {kevLoading ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-xs text-muted-foreground">
                      Loading CISA KEV catalog...
                    </td>
                  </tr>
                ) : kevData && kevData.items.length > 0 ? (
                  kevData.items.slice(0, 15).map((kev) => (
                    <tr key={kev.cveId} className="border-b last:border-0 text-xs hover:bg-muted/30">
                      <td className="py-2.5 px-2 font-mono font-semibold text-primary whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <span>{kev.cveId}</span>
                          <CopyButton value={kev.cveId} label="CVE ID" />
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-medium">{kev.vendorProject}</td>
                      <td className="py-2.5 px-2 text-muted-foreground">{kev.product}</td>
                      <td className="py-2.5 px-2 max-w-[260px] truncate" title={kev.vulnerabilityName}>
                        {kev.vulnerabilityName}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-muted-foreground whitespace-nowrap">
                        {kev.dueDate || "-"}
                      </td>
                      <td className="py-2.5 px-2">
                        <Badge
                          variant={
                            kev.knownRansomwareCampaignUse.toLowerCase() === "known"
                              ? "destructive"
                              : "outline"
                          }
                          className="text-[10px]"
                        >
                          {kev.knownRansomwareCampaignUse}
                        </Badge>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                      No KEV entries match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
