import { useState } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { isValidIpOrCidr } from "@contracts/validation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { QueryError } from "@/components/QueryError";
import { CopyButton } from "@/components/CopyButton";
import { useLiveStream } from "@/components/LiveStreamContext";
import { toast } from "sonner";
import {
  Cpu,
  ShieldAlert,
  TrendingUp,
  Zap,
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Radar,
  Grid3X3,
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

const threatTypes = [
  "ddos", "malware", "phishing", "unauthorized_access",
  "ransomware", "sql_injection", "xss", "data_exfiltration",
  "botnet", "insider_threat",
] as const;

const SEVERITY_COLORS: Record<string, string> = {
  critical: "#f43f5e",
  high: "#f97316",
  medium: "#f59e0b",
  low: "#38bdf8",
};

function MetricCard({
  label,
  value,
  suffix = "",
  decimals = 0,
  icon: Icon,
  color,
  staggerClass = "",
}: {
  label: string;
  value: number;
  suffix?: string;
  decimals?: number;
  icon: React.ElementType;
  color: string;
  staggerClass?: string;
}) {
  return (
    <div className={`flex items-center gap-3 p-4 rounded-lg border bg-card hover-lift animate-card-reveal ${staggerClass}`}>
      <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-xl font-bold">
          <AnimatedNumber value={value} decimals={decimals} suffix={suffix} />
        </p>
      </div>
    </div>
  );
}

export default function Analytics() {
  const navigate = useNavigate();
  const { paused } = useLiveStream();
  const pollInterval = paused ? false : 15000;

  const {
    data: heuristicData,
    isLoading,
    isError,
    error,
    refetch,
  } = trpc.analytics.heuristicSummary.useQuery(undefined, { refetchInterval: pollInterval });

  const { data: detectionFeed } = trpc.analytics.detectionFeed.useQuery(undefined, {
    refetchInterval: pollInterval,
  });

  const [indicator, setIndicator] = useState({
    title: "",
    description: "",
    threatType: "ransomware" as (typeof threatTypes)[number],
    sourceIp: "185.220.101.42",
    targetIp: "10.0.5.67",
    port: "445",
    protocol: "SMB",
  });
  const [formError, setFormError] = useState<string | null>(null);

  const analyzeMutation = trpc.analytics.analyzeIndicator.useMutation({
    onError: (err) => {
      setFormError(err.message);
      toast.error(err.message);
    },
  });

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (indicator.sourceIp.trim() && !isValidIpOrCidr(indicator.sourceIp)) {
      setFormError("Invalid Source IP / CIDR format.");
      return;
    }
    if (indicator.targetIp.trim() && !isValidIpOrCidr(indicator.targetIp)) {
      setFormError("Invalid Target IP / CIDR format.");
      return;
    }
    let parsedPort: number | undefined;
    if (indicator.port.trim()) {
      const p = Number(indicator.port);
      if (!Number.isInteger(p) || p < 1 || p > 65535) {
        setFormError("Port must be between 1 and 65535.");
        return;
      }
      parsedPort = p;
    }

    analyzeMutation.mutate({
      title: indicator.title.trim() || undefined,
      description: indicator.description.trim() || undefined,
      threatType: indicator.threatType,
      sourceIp: indicator.sourceIp.trim() || undefined,
      targetIp: indicator.targetIp.trim() || undefined,
      port: parsedPort,
      protocol: indicator.protocol.trim() || undefined,
    });
  };

  if (isError) {
    return (
      <QueryError
        title="Failed to load heuristic analytics"
        message={error?.message}
        onRetry={() => refetch()}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[100px] rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-[300px] rounded-lg" />
      </div>
    );
  }

  const totalAnalyzed = heuristicData?.totalAnalyzed ?? 0;
  const maliciousPct = totalAnalyzed > 0 ? ((heuristicData?.maliciousCount ?? 0) / totalAnalyzed) * 100 : 0;

  const severityChartData = Object.entries(heuristicData?.severityDistribution ?? {}).map(
    ([name, value]) => ({
      name,
      value,
      color: SEVERITY_COLORS[name] || "#38bdf8",
    })
  );

  const categoryChartData = Object.entries(heuristicData?.typeDistribution ?? {})
    .map(([rawType, count]) => ({
      rawType,
      label: rawType.replace(/_/g, " "),
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const tacticEntries = Object.entries(heuristicData?.mitreTacticDistribution ?? {}).sort(
    ([, a], [, b]) => b - a
  );
  const maxTacticCount = Math.max(1, ...tacticEntries.map(([, c]) => c));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Heuristic Threat Analytics</h2>
          <p className="text-muted-foreground text-sm mt-1">
            Interactive threat telemetry, MITRE ATT&amp;CK heat-grid, and deterministic rule-engine scorer
          </p>
        </div>
        <Badge variant="outline" className="w-fit font-mono text-xs border-primary/30 text-primary">
          {heuristicData?.engineName ?? "Heuristic Rule Engine v1.0"}
        </Badge>
      </div>

      {/* Real SQL-Derived KPIs */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Indicators Evaluated"
          value={totalAnalyzed}
          icon={Cpu}
          color="bg-primary/10 text-primary"
          staggerClass="stagger-1"
        />
        <MetricCard
          label="Malicious Verdict Rate"
          value={maliciousPct}
          decimals={1}
          suffix="%"
          icon={ShieldAlert}
          color="bg-rose-500/10 text-rose-500"
          staggerClass="stagger-2"
        />
        <MetricCard
          label="Avg Heuristic Confidence"
          value={(heuristicData?.avgConfidence ?? 0) * 100}
          decimals={1}
          suffix="%"
          icon={TrendingUp}
          color="bg-emerald-500/10 text-emerald-500"
          staggerClass="stagger-3"
        />
        <MetricCard
          label="Active Incidents"
          value={heuristicData?.activeCount ?? 0}
          icon={Zap}
          color="bg-amber-500/10 text-amber-500"
          staggerClass="stagger-4"
        />
      </div>

      {/* Interactive Recharts Velocity + Severity */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 animate-card-reveal stagger-2">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              7-Day Threat Velocity
            </CardTitle>
            <CardDescription>Daily threat volume aggregated via SQL</CardDescription>
          </CardHeader>
          <CardContent className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={heuristicData?.timeline ?? []}>
                <defs>
                  <linearGradient id="analyticsVelGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.38} />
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
                  fill="url(#analyticsVelGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="animate-card-reveal stagger-3">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-500" />
              Severity Distribution
            </CardTitle>
            <CardDescription>Click any slice to filter /threats</CardDescription>
          </CardHeader>
          <CardContent className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={severityChartData}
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
                  {severityChartData.map((entry) => (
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

      {/* Interactive Threat Categories + MITRE ATT&CK Heat-Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="animate-card-reveal stagger-3">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              Threat Categories (Interactive)
            </CardTitle>
            <CardDescription>Click a bar to open /threats filtered to that category</CardDescription>
          </CardHeader>
          <CardContent className="h-[260px]">
            {categoryChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis dataKey="label" type="category" width={120} tick={{ fontSize: 11 }} />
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
                    fill="#8b5cf6"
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
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                No category data available yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="animate-card-reveal stagger-4">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Grid3X3 className="h-4 w-4 text-accent" />
              MITRE ATT&amp;CK Tactics Heat-Grid
            </CardTitle>
            <CardDescription>Click any tactic tile to view matching threats</CardDescription>
          </CardHeader>
          <CardContent>
            {tacticEntries.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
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
                      className={`rounded-lg border p-3 text-left transition-transform hover:-translate-y-0.5 ${heatStyle}`}
                    >
                      <span className="text-[11px] font-medium block truncate">{tactic}</span>
                      <span className="font-mono text-lg font-bold tabular-nums mt-1 block">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="h-[220px] flex items-center justify-center text-xs text-muted-foreground">
                No MITRE tactic data available yet.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Interactive Heuristic Indicator Analyzer */}
      <Card className="animate-card-reveal stagger-4 border-primary/25">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Radar className="h-4 w-4 text-primary" />
            Interactive Indicator Scorer (Rule-Based Heuristic)
          </CardTitle>
          <CardDescription>
            Evaluate an IP, port, protocol, and context to inspect heuristic risk scoring and MITRE ATT&amp;CK mapping
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 lg:grid-cols-2">
            <form onSubmit={handleAnalyze} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Threat Category</Label>
                  <Select
                    value={indicator.threatType}
                    onValueChange={(v) => setIndicator({ ...indicator, threatType: v as any })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {threatTypes.map((t) => (
                        <SelectItem key={t} value={t} className="capitalize">
                          {t.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Protocol</Label>
                  <Input
                    value={indicator.protocol}
                    onChange={(e) => setIndicator({ ...indicator, protocol: e.target.value })}
                    placeholder="SMB / TCP / DNS"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Source IP</Label>
                  <Input
                    value={indicator.sourceIp}
                    onChange={(e) => setIndicator({ ...indicator, sourceIp: e.target.value })}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Target IP</Label>
                  <Input
                    value={indicator.targetIp}
                    onChange={(e) => setIndicator({ ...indicator, targetIp: e.target.value })}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Port</Label>
                  <Input
                    type="number"
                    min={1}
                    max={65535}
                    value={indicator.port}
                    onChange={(e) => setIndicator({ ...indicator, port: e.target.value })}
                    className="font-mono text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Context / Payload Notes</Label>
                <Textarea
                  rows={2}
                  value={indicator.description}
                  onChange={(e) => setIndicator({ ...indicator, description: e.target.value })}
                  placeholder="e.g. Rapid SMB encryption burst or C2 beacon callback..."
                />
              </div>
              {formError && <p className="text-xs text-destructive">{formError}</p>}
              <Button type="submit" disabled={analyzeMutation.isPending}>
                <Cpu className="h-4 w-4 mr-2" />
                {analyzeMutation.isPending ? "Evaluating..." : "Run Heuristic Analysis"}
              </Button>
            </form>

            <div className="rounded-lg border bg-muted/30 p-4 space-y-4">
              {analyzeMutation.data ? (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground">Heuristic Risk Score</p>
                      <p className="text-3xl font-bold font-mono">
                        {analyzeMutation.data.score}
                        <span className="text-sm text-muted-foreground">/100</span>
                      </p>
                    </div>
                    <Badge
                      variant={
                        analyzeMutation.data.classification === "malicious"
                          ? "destructive"
                          : analyzeMutation.data.classification === "suspicious"
                          ? "default"
                          : "secondary"
                      }
                      className="capitalize text-xs"
                    >
                      {analyzeMutation.data.classification}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-2 rounded bg-background/60 border">
                      <span className="text-muted-foreground block">MITRE Tactic</span>
                      <span className="font-medium">{analyzeMutation.data.mitreTactic}</span>
                    </div>
                    <div className="p-2 rounded bg-background/60 border">
                      <span className="text-muted-foreground block">MITRE Technique</span>
                      <span className="font-mono font-medium">{analyzeMutation.data.mitreTechnique}</span>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1.5">Triggered Signals</p>
                    <ul className="space-y-1 text-xs">
                      {analyzeMutation.data.signals.map((sig, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                          <span>{sig}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center py-8 text-muted-foreground">
                  <Radar className="h-8 w-8 mb-2 opacity-40" />
                  <p className="text-sm font-medium">Ready to score indicators</p>
                  <p className="text-xs mt-1 max-w-xs">
                    Submit the form to inspect deterministic risk signals and MITRE ATT&amp;CK mappings.
                  </p>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Live DB-Backed Detection Feed */}
      <Card className="animate-card-reveal stagger-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-amber-500" />
            Recent Heuristic Detections (Live DB Feed)
          </CardTitle>
          <CardDescription>
            Sourced directly from recorded threats in MySQL and evaluated by the heuristic engine
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-4 font-medium">Detection</th>
                  <th className="text-left py-3 px-4 font-medium">Type</th>
                  <th className="text-left py-3 px-4 font-medium">Source IP</th>
                  <th className="text-left py-3 px-4 font-medium">Target IP</th>
                  <th className="text-left py-3 px-4 font-medium">MITRE</th>
                  <th className="text-left py-3 px-4 font-medium">Verdict</th>
                  <th className="text-left py-3 px-4 font-medium">Score</th>
                  <th className="text-left py-3 px-4 font-medium">Time</th>
                </tr>
              </thead>
              <tbody>
                {detectionFeed && detectionFeed.length > 0 ? (
                  detectionFeed.map((det) => (
                    <tr
                      key={det.id}
                      onClick={() => navigate(`/threats?id=${det.id}`)}
                      className="border-b last:border-0 hover:bg-muted/30 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-medium max-w-[220px] truncate">{det.label}</td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {det.type.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        <div className="inline-flex items-center gap-1">
                          <span>{det.sourceIp}</span>
                          {det.sourceIp !== "-" && <CopyButton value={det.sourceIp} label="Source IP" />}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{det.targetIp}</td>
                      <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                        <div className="inline-flex items-center gap-1">
                          <span>{det.mitreTechnique}</span>
                          {det.mitreTechnique && <CopyButton value={det.mitreTechnique} label="MITRE ID" />}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="flex items-center gap-1.5">
                          {det.prediction === "malicious" ? (
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />
                          ) : det.prediction === "suspicious" ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          )}
                          <span className="capitalize text-xs">{det.prediction}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums">
                        {det.heuristicScore}/100
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(det.timestamp).toLocaleString()}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-muted-foreground">
                      No detections recorded yet.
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
