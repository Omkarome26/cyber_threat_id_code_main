import { useState } from "react";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { QueryError } from "@/components/QueryError";
import { CopyButton } from "@/components/CopyButton";
import { toast } from "sonner";
import {
  Users,
  Shield,
  AlertTriangle,
  Bug,
  Crown,
  Flame,
  KeyRound,
  History,
  Plus,
  Ban,
} from "lucide-react";

function StatCard({
  title,
  value,
  icon: Icon,
  description,
  staggerClass = "",
}: {
  title: string;
  value: number;
  icon: React.ElementType;
  description: string;
  staggerClass?: string;
}) {
  return (
    <Card className={`hover-lift animate-card-reveal ${staggerClass}`}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">
          <AnimatedNumber value={value} />
        </div>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </CardContent>
    </Card>
  );
}

export default function AdminPanel() {
  const { isAdmin, user: currentUser } = useAuth();
  const utils = trpc.useUtils();
  const [roleConfirm, setRoleConfirm] = useState<{
    id: number;
    name: string;
    nextRole: "analyst" | "responder" | "admin";
  } | null>(null);
  const [newKeyName, setNewKeyName] = useState("");
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [revokeKeyId, setRevokeKeyId] = useState<number | null>(null);

  const {
    data: stats,
    isLoading: statsLoading,
    isError: statsError,
    error: statsErrObj,
    refetch: refetchStats,
  } = trpc.admin.dashboardStats.useQuery(undefined, {
    enabled: isAdmin,
    refetchInterval: 15000,
  });

  const { data: users, isLoading: usersLoading } = trpc.admin.users.useQuery(undefined, {
    enabled: isAdmin,
  });
  const { data: allIssues } = trpc.issue.list.useQuery({}, { enabled: isAdmin });
  const { data: allThreats } = trpc.threat.list.useQuery({}, { enabled: isAdmin });
  const { data: apiKeys } = trpc.admin.apiKeys.useQuery(undefined, { enabled: isAdmin });
  const { data: auditLogs } = trpc.admin.auditLogs.useQuery(undefined, { enabled: isAdmin });

  const createApiKey = trpc.admin.createApiKey.useMutation({
    onSuccess: (res) => {
      utils.admin.apiKeys.invalidate();
      utils.admin.auditLogs.invalidate();
      setNewKeyName("");
      setCreatedRawKey(res.rawKey);
      toast.success(`Collector API key "${res.name}" created`);
    },
    onError: (err) => toast.error(err.message),
  });

  const revokeApiKey = trpc.admin.revokeApiKey.useMutation({
    onSuccess: () => {
      utils.admin.apiKeys.invalidate();
      utils.admin.auditLogs.invalidate();
      setRevokeKeyId(null);
      toast.success("API key revoked");
    },
    onError: (err) => toast.error(err.message),
  });

  const updateRole = trpc.admin.updateUserRole.useMutation({
    onSuccess: () => {
      utils.admin.users.invalidate();
      utils.admin.dashboardStats.invalidate();
      setRoleConfirm(null);
      toast.success("User role updated");
    },
    onError: (err) => {
      setRoleConfirm(null);
      toast.error(err.message);
    },
  });

  const simulateIncident = trpc.admin.simulateIncident.useMutation({
    onSuccess: ({ threat }) => {
      utils.threat.list.invalidate();
      utils.threat.stats.invalidate();
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
      utils.admin.dashboardStats.invalidate();
      toast.warning(`Simulated incident created: ${threat.title}`);
    },
    onError: (err) => {
      toast.error(err.message || "Failed to simulate incident");
    },
  });

  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <Shield className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-lg font-semibold mb-2">Access Denied</h3>
            <p className="text-sm text-muted-foreground">
              You need admin privileges to access this page. Contact your administrator if you believe this is an error.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (statsError) {
    return (
      <QueryError
        title="Failed to load admin console"
        message={statsErrObj?.message}
        onRetry={() => refetchStats()}
      />
    );
  }

  const adminCount = users?.filter((u) => u.role === "admin").length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Admin Panel</h2>
          <p className="text-muted-foreground text-sm mt-1">
            Manage roles, run incident simulations, and oversee system telemetry
          </p>
        </div>
        <Button
          variant="destructive"
          size="sm"
          disabled={simulateIncident.isPending}
          onClick={() => simulateIncident.mutate()}
        >
          <Flame className="h-4 w-4 mr-2" />
          {simulateIncident.isPending ? "Simulating..." : "Simulate Incident"}
        </Button>
      </div>

      {/* Stats Overview */}
      {statsLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[120px] rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Users"
            value={stats?.users.total ?? 0}
            icon={Users}
            description={`${stats?.users.admins ?? 0} admins, ${stats?.users.responders ?? 0} responders, ${stats?.users.analysts ?? 0} analysts`}
            staggerClass="stagger-1"
          />
          <StatCard
            title="Total Threats"
            value={stats?.threats.total ?? 0}
            icon={Shield}
            description={`${stats?.threats.active ?? 0} active, ${stats?.threats.critical ?? 0} critical`}
            staggerClass="stagger-2"
          />
          <StatCard
            title="Open Issues"
            value={stats?.issues.open ?? 0}
            icon={Bug}
            description={`${stats?.issues.inProgress ?? 0} in progress`}
            staggerClass="stagger-3"
          />
          <StatCard
            title="Unread Alerts"
            value={stats?.alerts.unread ?? 0}
            icon={AlertTriangle}
            description={`${stats?.alerts.critical ?? 0} critical alerts`}
            staggerClass="stagger-4"
          />
        </div>
      )}

      {/* Tabs */}
      <Tabs defaultValue="users">
        <TabsList className="flex-wrap">
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="api_keys">API Keys</TabsTrigger>
          <TabsTrigger value="audit">Audit Logs</TabsTrigger>
          <TabsTrigger value="issues">All Issues</TabsTrigger>
          <TabsTrigger value="threats">All Threats</TabsTrigger>
        </TabsList>

        {/* Users Tab */}
        <TabsContent value="users" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>User Management</CardTitle>
              <CardDescription>
                Self-demotion and demoting the last remaining administrator are blocked
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4 font-medium">ID</th>
                      <th className="text-left py-3 px-4 font-medium">Name</th>
                      <th className="text-left py-3 px-4 font-medium">Email</th>
                      <th className="text-left py-3 px-4 font-medium">Role</th>
                      <th className="text-left py-3 px-4 font-medium">Last Sign In</th>
                      <th className="text-left py-3 px-4 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersLoading ? (
                      Array.from({ length: 3 }).map((_, i) => (
                        <tr key={i} className="border-b">
                          <td colSpan={6} className="py-4 px-4">
                            <div className="h-4 bg-muted rounded animate-pulse" />
                          </td>
                        </tr>
                      ))
                    ) : users && users.length > 0 ? (
                      users.map((user) => {
                        const isSelf = user.id === currentUser?.id;
                        const isLastAdmin = user.role === "admin" && adminCount <= 1;
                        const demoteBlocked = user.role === "admin" && (isSelf || isLastAdmin);

                        return (
                          <tr key={user.id} className="border-b last:border-0 hover:bg-muted/30">
                            <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                              #{user.id}
                            </td>
                            <td className="py-3 px-4 font-medium">
                              {user.name || "-"}
                              {isSelf && (
                                <Badge variant="outline" className="ml-2 text-[10px]">
                                  You
                                </Badge>
                              )}
                            </td>
                            <td className="py-3 px-4 text-muted-foreground">{user.email || "-"}</td>
                            <td className="py-3 px-4">
                              {user.role === "admin" ? (
                                <Badge className="bg-primary/15 text-primary border-primary/30">
                                  <Crown className="h-3 w-3 mr-1" />
                                  Admin
                                </Badge>
                              ) : user.role === "responder" ? (
                                <Badge variant="secondary" className="capitalize">
                                  Responder
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="capitalize">
                                  Analyst
                                </Badge>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-muted-foreground">
                              {user.lastSignInAt
                                ? new Date(user.lastSignInAt).toLocaleString()
                                : "Never"}
                            </td>
                            <td className="py-3 px-4">
                              <Select
                                value={user.role}
                                disabled={updateRole.isPending}
                                onValueChange={(nextRole) => {
                                  if (nextRole === user.role) return;
                                  if (demoteBlocked && nextRole !== "admin") {
                                    toast.error(
                                      isSelf
                                        ? "You cannot demote yourself."
                                        : "Cannot demote the last remaining administrator."
                                    );
                                    return;
                                  }
                                  setRoleConfirm({
                                    id: user.id,
                                    name: user.name || `User #${user.id}`,
                                    nextRole: nextRole as "analyst" | "responder" | "admin",
                                  });
                                }}
                              >
                                <SelectTrigger className="h-8 w-[130px] text-xs capitalize">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="analyst">Analyst (T1)</SelectItem>
                                  <SelectItem value="responder">Responder (T2)</SelectItem>
                                  <SelectItem value="admin">Admin (T3)</SelectItem>
                                </SelectContent>
                              </Select>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-muted-foreground">
                          No users found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* API Keys Tab */}
        <TabsContent value="api_keys" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" />
                Log Collector API Keys
              </CardTitle>
              <CardDescription>
                Generate <code className="font-mono">x-api-key</code> tokens for <code className="font-mono">POST /api/v1/ingest</code> and <code className="font-mono">npm run collector</code>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (newKeyName.trim().length < 2) return;
                  createApiKey.mutate({ name: newKeyName.trim() });
                }}
              >
                <Input
                  placeholder="Collector name (e.g. prod-ssh-sensor-01)"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  className="max-w-sm"
                />
                <Button type="submit" size="sm" disabled={createApiKey.isPending || newKeyName.trim().length < 2}>
                  <Plus className="h-4 w-4 mr-1.5" />
                  Create Key
                </Button>
              </form>

              {createdRawKey && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-400">
                      Copy your new API key now — it will not be shown again:
                    </span>
                    <CopyButton value={createdRawKey} label="API key" />
                  </div>
                  <code className="block font-mono text-xs break-all text-foreground">
                    {createdRawKey}
                  </code>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2.5 px-3 font-medium">Name</th>
                      <th className="text-left py-2.5 px-3 font-medium">Prefix</th>
                      <th className="text-left py-2.5 px-3 font-medium">Status</th>
                      <th className="text-left py-2.5 px-3 font-medium">Last Used</th>
                      <th className="text-left py-2.5 px-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apiKeys && apiKeys.length > 0 ? (
                      apiKeys.map((k) => (
                        <tr key={k.id} className="border-b last:border-0">
                          <td className="py-2.5 px-3 font-medium">{k.name}</td>
                          <td className="py-2.5 px-3 font-mono text-xs text-muted-foreground">
                            {k.keyPrefix}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge variant={k.isActive ? "default" : "secondary"} className="text-[10px]">
                              {k.isActive ? "Active" : "Revoked"}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-muted-foreground">
                            {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "Never"}
                          </td>
                          <td className="py-2.5 px-3">
                            {k.isActive && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs text-destructive hover:text-destructive"
                                onClick={() => setRevokeKeyId(k.id)}
                              >
                                <Ban className="h-3.5 w-3.5 mr-1" />
                                Revoke
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                          No collector API keys created yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Audit Logs Tab */}
        <TabsContent value="audit" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-primary" />
                SOC Audit Trail
              </CardTitle>
              <CardDescription>
                Immutable log of role changes, threat status updates, deletions, and collector ingestions
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2.5 px-3 font-medium">Time</th>
                      <th className="text-left py-2.5 px-3 font-medium">Actor</th>
                      <th className="text-left py-2.5 px-3 font-medium">Action</th>
                      <th className="text-left py-2.5 px-3 font-medium">Target</th>
                      <th className="text-left py-2.5 px-3 font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs && auditLogs.length > 0 ? (
                      auditLogs.map((log) => (
                        <tr key={log.id} className="border-b last:border-0 text-xs">
                          <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 font-medium">{log.actorName || "System"}</td>
                          <td className="py-2.5 px-3">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {log.action}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-muted-foreground">
                            {log.targetType}#{log.targetId ?? "-"}
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground max-w-[280px] truncate">
                            {log.details || "-"}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                          No audit log events recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* All Issues Tab */}
        <TabsContent value="issues" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>All Reported Issues</CardTitle>
              <CardDescription>Complete list of user-reported issues</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4 font-medium">ID</th>
                      <th className="text-left py-3 px-4 font-medium">Title</th>
                      <th className="text-left py-3 px-4 font-medium">Type</th>
                      <th className="text-left py-3 px-4 font-medium">Priority</th>
                      <th className="text-left py-3 px-4 font-medium">Status</th>
                      <th className="text-left py-3 px-4 font-medium">Reporter</th>
                      <th className="text-left py-3 px-4 font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allIssues && allIssues.length > 0 ? (
                      allIssues.map((issue) => (
                        <tr key={issue.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="py-3 px-4 font-mono text-xs text-muted-foreground">#{issue.id}</td>
                          <td className="py-3 px-4 font-medium max-w-[200px] truncate">{issue.title}</td>
                          <td className="py-3 px-4">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {issue.issueType.replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {issue.priority}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              variant="outline"
                              className={`text-[10px] capitalize ${
                                issue.status === "open"
                                  ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                                  : issue.status === "resolved"
                                  ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                                  : issue.status === "in_progress"
                                  ? "bg-sky-500/10 text-sky-500 border-sky-500/30"
                                  : ""
                              }`}
                            >
                              {issue.status.replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-muted-foreground">#{issue.reportedBy}</td>
                          <td className="py-3 px-4 text-xs text-muted-foreground">
                            {issue.createdAt ? new Date(issue.createdAt).toLocaleDateString() : "-"}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          No issues reported yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* All Threats Tab */}
        <TabsContent value="threats" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>All Threats</CardTitle>
              <CardDescription>Complete threat intelligence database</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4 font-medium">ID</th>
                      <th className="text-left py-3 px-4 font-medium">Title</th>
                      <th className="text-left py-3 px-4 font-medium">Type</th>
                      <th className="text-left py-3 px-4 font-medium">Severity</th>
                      <th className="text-left py-3 px-4 font-medium">Status</th>
                      <th className="text-left py-3 px-4 font-medium">Heuristic</th>
                      <th className="text-left py-3 px-4 font-medium">Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allThreats && allThreats.length > 0 ? (
                      allThreats.map((threat) => (
                        <tr key={threat.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="py-3 px-4 font-mono text-xs text-muted-foreground">#{threat.id}</td>
                          <td className="py-3 px-4 font-medium max-w-[200px] truncate">{threat.title}</td>
                          <td className="py-3 px-4">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {threat.threatType.replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              variant={threat.severity === "critical" ? "destructive" : threat.severity === "high" ? "default" : "secondary"}
                              className="text-[10px] capitalize"
                            >
                              {threat.severity}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <span className="flex items-center gap-1.5 text-xs capitalize">
                              <span
                                className={`h-2 w-2 rounded-full ${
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
                          <td className="py-3 px-4">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {threat.mlPrediction}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-16 bg-muted rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    (threat.confidence || 0) > 0.7
                                      ? "bg-rose-500"
                                      : (threat.confidence || 0) > 0.4
                                      ? "bg-amber-500"
                                      : "bg-emerald-500"
                                  }`}
                                  style={{ width: `${(threat.confidence || 0) * 100}%` }}
                                />
                              </div>
                              <span className="text-xs font-mono text-muted-foreground tabular-nums">
                                {Math.round((threat.confidence || 0) * 100)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          No threats recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={roleConfirm !== null}
        onOpenChange={(open) => !open && setRoleConfirm(null)}
        title={`Change ${roleConfirm?.name}'s role to ${roleConfirm?.nextRole}?`}
        description={
          roleConfirm?.nextRole === "admin"
            ? "This user will gain full administrative privileges including user management, API keys, and threat deletion."
            : roleConfirm?.nextRole === "responder"
            ? "This user will have Tier-2 Responder access (update threat statuses, complete remediation playbooks, resolve issues)."
            : "This user will have Tier-1 Analyst access (read-only telemetry, scanners, and reporting)."
        }
        confirmLabel="Update Role"
        destructive={roleConfirm?.nextRole !== "admin"}
        isPending={updateRole.isPending}
        onConfirm={() => {
          if (roleConfirm) {
            updateRole.mutate({ id: roleConfirm.id, role: roleConfirm.nextRole });
          }
        }}
      />
      <ConfirmDialog
        open={revokeKeyId !== null}
        onOpenChange={(open) => !open && setRevokeKeyId(null)}
        title="Revoke Collector API Key?"
        description="Any log collector using this key will immediately receive 403 Forbidden from /api/v1/ingest."
        confirmLabel="Revoke Key"
        isPending={revokeApiKey.isPending}
        onConfirm={() => {
          if (revokeKeyId !== null) {
            revokeApiKey.mutate({ id: revokeKeyId });
          }
        }}
      />
    </div>
  );
}
