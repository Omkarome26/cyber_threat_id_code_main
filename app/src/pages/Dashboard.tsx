import { trpc } from "@/providers/trpc";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Shield, AlertTriangle, ShieldCheck, ShieldAlert, Eye, Activity } from "lucide-react";

function KpiCard({
  title,
  value,
  description,
  icon: Icon,
  variant = "default",
}: {
  title: string;
  value: string | number;
  description: string;
  icon: React.ElementType;
  variant?: "default" | "critical" | "warning" | "success";
}) {
  const variantStyles = {
    default: "bg-card",
    critical: "bg-destructive/5 border-destructive/20",
    warning: "bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-800",
    success: "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800",
  };

  const iconColors = {
    default: "text-muted-foreground",
    critical: "text-destructive",
    warning: "text-amber-600",
    success: "text-emerald-600",
  };

  return (
    <Card className={`${variantStyles[variant]} transition-all hover:shadow-md`}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className={`h-4 w-4 ${iconColors[variant]}`} />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </CardContent>
    </Card>
  );
}

function SeverityBar({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium">{value}</span>
      </div>
      <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data: threatStats, isLoading: threatLoading } = trpc.threat.stats.useQuery();
  const { isLoading: alertLoading } = trpc.alert.stats.useQuery();
  const { data: issueStats, isLoading: issueLoading } = trpc.issue.stats.useQuery();
  const { data: recentThreats } = trpc.threat.list.useQuery({});
  const { data: unreadAlerts } = trpc.alert.unread.useQuery();

  const isLoading = threatLoading || alertLoading || issueLoading;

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

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Threats"
          value={threatStats?.total ?? 0}
          description="All detected threats"
          icon={Shield}
          variant="default"
        />
        <KpiCard
          title="Critical Alerts"
          value={(threatStats?.critical ?? 0) + (threatStats?.high ?? 0)}
          description="High & critical severity"
          icon={ShieldAlert}
          variant="critical"
        />
        <KpiCard
          title="Active Threats"
          value={threatStats?.active ?? 0}
          description="Currently being monitored"
          icon={Activity}
          variant="warning"
        />
        <KpiCard
          title="Mitigated"
          value={threatStats?.mitigated ?? 0}
          description="Successfully resolved"
          icon={ShieldCheck}
          variant="success"
        />
      </div>

      {/* Secondary Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Eye className="h-4 w-4 text-primary" />
              ML Detection Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <SeverityBar label="Malicious" value={threatStats?.malicious ?? 0} total={threatStats?.total ?? 1} color="bg-red-500" />
            <SeverityBar label="Suspicious" value={threatStats?.suspicious ?? 0} total={threatStats?.total ?? 1} color="bg-amber-500" />
            <SeverityBar
              label="Benign"
              value={(threatStats?.total ?? 0) - (threatStats?.malicious ?? 0) - (threatStats?.suspicious ?? 0)}
              total={threatStats?.total ?? 1}
              color="bg-emerald-500"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Severity Distribution
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {threatStats?.severityDistribution && (
              <>
                <SeverityBar label="Critical" value={threatStats.severityDistribution.critical} total={threatStats.total} color="bg-red-600" />
                <SeverityBar label="High" value={threatStats.severityDistribution.high} total={threatStats.total} color="bg-orange-500" />
                <SeverityBar label="Medium" value={threatStats.severityDistribution.medium} total={threatStats.total} color="bg-amber-500" />
                <SeverityBar label="Low" value={threatStats.severityDistribution.low} total={threatStats.total} color="bg-blue-500" />
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-500" />
              System Health
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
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
              <span className="text-sm text-muted-foreground">Resolved</span>
              <Badge variant="outline" className="bg-emerald-50">{issueStats?.resolved ?? 0}</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Threats Table */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Threats</CardTitle>
          <CardDescription>Latest detected threats requiring attention</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Title</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Type</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Severity</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Status</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">ML Prediction</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Time</th>
                </tr>
              </thead>
              <tbody>
                {recentThreats?.slice(0, 6).map((threat) => (
                  <tr key={threat.id} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                    <td className="py-3 px-2 font-medium max-w-[250px] truncate">{threat.title}</td>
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
                    <td className="py-3 px-2">
                      <span className={`inline-flex items-center gap-1.5 text-xs capitalize ${
                        threat.status === "active"
                          ? "text-red-600"
                          : threat.status === "mitigated"
                          ? "text-emerald-600"
                          : threat.status === "investigating"
                          ? "text-amber-600"
                          : "text-blue-600"
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${
                          threat.status === "active"
                            ? "bg-red-500"
                            : threat.status === "mitigated"
                            ? "bg-emerald-500"
                            : threat.status === "investigating"
                            ? "bg-amber-500"
                            : "bg-blue-500"
                        }`} />
                        {threat.status}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      <Badge
                        variant="outline"
                        className={`text-xs capitalize ${
                          threat.mlPrediction === "malicious"
                            ? "border-red-200 text-red-700 bg-red-50 dark:bg-red-950/20"
                            : threat.mlPrediction === "suspicious"
                            ? "border-amber-200 text-amber-700 bg-amber-50 dark:bg-amber-950/20"
                            : "border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/20"
                        }`}
                      >
                        {threat.mlPrediction}
                      </Badge>
                    </td>
                    <td className="py-3 px-2 text-xs text-muted-foreground">
                      {threat.createdAt ? new Date(threat.createdAt).toLocaleString() : "-"}
                    </td>
                  </tr>
                ))}
                {(!recentThreats || recentThreats.length === 0) && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-muted-foreground">
                      No threats detected yet. The system will automatically populate as threats are identified.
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
