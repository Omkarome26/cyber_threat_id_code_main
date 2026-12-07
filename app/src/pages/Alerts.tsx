import { useState } from "react";
import { trpc } from "@/providers/trpc";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { Bell, Check, Trash2, AlertTriangle, Info, ShieldAlert } from "lucide-react";

function AlertIcon({ severity }: { severity: string }) {
  switch (severity) {
    case "critical":
      return <ShieldAlert className="h-5 w-5 text-red-500" />;
    case "high":
      return <AlertTriangle className="h-5 w-5 text-orange-500" />;
    case "medium":
      return <Info className="h-5 w-5 text-amber-500" />;
    default:
      return <Info className="h-5 w-5 text-blue-500" />;
  }
}

function AlertItem({
  alert,
  onMarkRead,
  onDelete,
  isAdmin,
}: {
  alert: {
    id: number;
    title: string;
    message: string;
    severity: string;
    isRead: boolean;
    alertType: string;
    createdAt: Date;
  };
  onMarkRead: (id: number) => void;
  onDelete: (id: number) => void;
  isAdmin: boolean;
}) {

  return (
    <div
      className={`flex items-start gap-4 p-4 border-b last:border-0 transition-colors ${
        alert.isRead ? "bg-transparent" : "bg-primary/5"
      } hover:bg-muted/50`}
    >
      <div className="mt-0.5 shrink-0">
        <AlertIcon severity={alert.severity} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h4 className={`text-sm ${alert.isRead ? "font-normal" : "font-semibold"}`}>
                {alert.title}
              </h4>
              {!alert.isRead && (
                <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-1">{alert.message}</p>
            <div className="flex items-center gap-2 mt-2">
              <Badge
                variant={
                  alert.severity === "critical"
                    ? "destructive"
                    : alert.severity === "high"
                    ? "default"
                    : "secondary"
                }
                className="text-[10px] capitalize"
              >
                {alert.severity}
              </Badge>
              <Badge variant="outline" className="text-[10px] capitalize">
                {alert.alertType.replace(/_/g, " ")}
              </Badge>
              <span className="text-[10px] text-muted-foreground">
                {new Date(alert.createdAt).toLocaleString()}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {!alert.isRead && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => onMarkRead(alert.id)}
              >
                <Check className="h-4 w-4" />
              </Button>
            )}
            {isAdmin && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
                onClick={() => onDelete(alert.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Alerts() {
  const { isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState("all");
  const utils = trpc.useUtils();

  const { data: allAlerts, isLoading } = trpc.alert.list.useQuery({});
  const { data: unreadAlerts } = trpc.alert.unread.useQuery();

  const markReadMutation = trpc.alert.markRead.useMutation({
    onSuccess: () => {
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
    },
  });

  const markAllReadMutation = trpc.alert.markAllRead.useMutation({
    onSuccess: () => {
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
    },
  });

  const deleteMutation = trpc.alert.delete.useMutation({
    onSuccess: () => {
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
    },
  });

  const displayedAlerts =
    activeTab === "unread"
      ? unreadAlerts
      : activeTab === "critical"
      ? allAlerts?.filter((a) => a.severity === "critical")
      : allAlerts;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Security Alerts</h2>
          <p className="text-muted-foreground text-sm mt-1">
            Monitor and respond to security notifications
          </p>
        </div>
        <div className="flex items-center gap-2">
          {unreadAlerts && unreadAlerts.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => markAllReadMutation.mutate()}>
              <Check className="h-4 w-4 mr-2" />
              Mark all read
            </Button>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="all">
            All
            {allAlerts && allAlerts.length > 0 && (
              <Badge variant="secondary" className="ml-2 text-[10px]">
                {allAlerts.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="unread">
            Unread
            {unreadAlerts && unreadAlerts.length > 0 && (
              <Badge variant="destructive" className="ml-2 text-[10px]">
                {unreadAlerts.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="critical">Critical</TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          <Card>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-8 space-y-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-16 bg-muted rounded animate-pulse" />
                  ))}
                </div>
              ) : displayedAlerts && displayedAlerts.length > 0 ? (
                displayedAlerts.map((alert) => (
                  <AlertItem
                    key={alert.id}
                    alert={alert}
                    onMarkRead={(id) => markReadMutation.mutate({ id })}
                    onDelete={(id) => deleteMutation.mutate({ id })}
                    isAdmin={isAdmin}
                  />
                ))
              ) : (
                <div className="py-16 text-center">
                  <Bell className="h-10 w-10 mx-auto mb-3 text-muted-foreground opacity-40" />
                  <p className="text-muted-foreground font-medium">No alerts to display</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {activeTab === "unread"
                      ? "You're all caught up!"
                      : "Alerts will appear when threats are detected."}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
