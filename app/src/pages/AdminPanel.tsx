import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Users,
  Shield,
  AlertTriangle,
  Bug,
  UserCheck,
  UserX,
  Crown,
} from "lucide-react";

function StatCard({
  title,
  value,
  icon: Icon,
  description,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  description: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </CardContent>
    </Card>
  );
}

export default function AdminPanel() {
  const { isAdmin } = useAuth();
  const utils = trpc.useUtils();

  const { data: stats, isLoading: statsLoading } = trpc.admin.dashboardStats.useQuery(undefined, {
    enabled: isAdmin,
  });
  const { data: users, isLoading: usersLoading } = trpc.admin.users.useQuery(undefined, {
    enabled: isAdmin,
  });
  const { data: allIssues } = trpc.issue.list.useQuery({}, { enabled: isAdmin });
  const { data: allThreats } = trpc.threat.list.useQuery({}, { enabled: isAdmin });

  const updateRole = trpc.admin.updateUserRole.useMutation({
    onSuccess: () => {
      utils.admin.users.invalidate();
      utils.admin.dashboardStats.invalidate();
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Admin Panel</h2>
        <p className="text-muted-foreground text-sm mt-1">
          Manage users, monitor system health, and oversee all reported issues.
        </p>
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
            description={`${stats?.users.admins ?? 0} admins, ${stats?.users.regularUsers ?? 0} users`}
          />
          <StatCard
            title="Total Threats"
            value={stats?.threats.total ?? 0}
            icon={Shield}
            description={`${stats?.threats.active ?? 0} active, ${stats?.threats.critical ?? 0} critical`}
          />
          <StatCard
            title="Open Issues"
            value={stats?.issues.open ?? 0}
            icon={Bug}
            description={`${stats?.issues.inProgress ?? 0} in progress`}
          />
          <StatCard
            title="Unread Alerts"
            value={stats?.alerts.unread ?? 0}
            icon={AlertTriangle}
            description={`${stats?.alerts.critical ?? 0} critical alerts`}
          />
        </div>
      )}

      {/* Tabs */}
      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="issues">All Issues</TabsTrigger>
          <TabsTrigger value="threats">All Threats</TabsTrigger>
        </TabsList>

        {/* Users Tab */}
        <TabsContent value="users" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>User Management</CardTitle>
              <CardDescription>Manage user roles and permissions</CardDescription>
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
                      users.map((user) => (
                        <tr key={user.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                            #{user.id}
                          </td>
                          <td className="py-3 px-4 font-medium">{user.name || "-"}</td>
                          <td className="py-3 px-4 text-muted-foreground">{user.email || "-"}</td>
                          <td className="py-3 px-4">
                            {user.role === "admin" ? (
                              <Badge className="bg-primary/10 text-primary border-primary/20">
                                <Crown className="h-3 w-3 mr-1" />
                                Admin
                              </Badge>
                            ) : (
                              <Badge variant="outline">User</Badge>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground">
                            {user.lastSignInAt
                              ? new Date(user.lastSignInAt).toLocaleString()
                              : "Never"}
                          </td>
                          <td className="py-3 px-4">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8"
                              onClick={() =>
                                updateRole.mutate({
                                  id: user.id,
                                  role: user.role === "admin" ? "user" : "admin",
                                })
                              }
                              disabled={updateRole.isPending}
                            >
                              {user.role === "admin" ? (
                                <>
                                  <UserX className="h-3.5 w-3.5 mr-1" />
                                  Demote
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5 mr-1" />
                                  Promote
                                </>
                              )}
                            </Button>
                          </td>
                        </tr>
                      ))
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
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : issue.status === "resolved"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : issue.status === "in_progress"
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : ""
                              }`}
                            >
                              {issue.status.replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground">#{issue.reportedBy}</td>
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
                      <th className="text-left py-3 px-4 font-medium">ML</th>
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
                              <span className={`h-2 w-2 rounded-full ${
                                threat.status === "active" ? "bg-red-500" :
                                threat.status === "mitigated" ? "bg-emerald-500" :
                                threat.status === "investigating" ? "bg-amber-500" : "bg-blue-500"
                              }`} />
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
                                    (threat.confidence || 0) > 0.9 ? "bg-red-500" :
                                    (threat.confidence || 0) > 0.7 ? "bg-amber-500" : "bg-emerald-500"
                                  }`}
                                  style={{ width: `${(threat.confidence || 0) * 100}%` }}
                                />
                              </div>
                              <span className="text-xs text-muted-foreground">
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
    </div>
  );
}
