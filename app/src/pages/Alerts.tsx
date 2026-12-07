import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/hooks/useAuth";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { QueryError } from "@/components/QueryError";
import { useLiveStream, useSecondsAgo } from "@/components/LiveStreamContext";
import { toast } from "sonner";
import {
  Bell,
  Check,
  Trash2,
  AlertTriangle,
  Info,
  ShieldAlert,
  Radio,
  Pause,
  Play,
  ExternalLink,
} from "lucide-react";

function AlertIcon({ severity }: { severity: string }) {
  switch (severity) {
    case "critical":
      return <ShieldAlert className="h-4 w-4 text-rose-500" />;
    case "high":
      return <AlertTriangle className="h-4 w-4 text-orange-500" />;
    case "medium":
      return <Info className="h-4 w-4 text-amber-500" />;
    default:
      return <Info className="h-4 w-4 text-sky-500" />;
  }
}

export default function Alerts() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { paused, togglePaused } = useLiveStream();
  const secondsAgo = useSecondsAgo();
  const [activeTab, setActiveTab] = useState("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const utils = trpc.useUtils();

  const {
    data: allAlerts,
    isLoading,
    isError,
    error,
    refetch,
  } = trpc.alert.list.useQuery({}, { refetchInterval: paused ? false : 10000 });
  const { data: unreadAlerts } = trpc.alert.unread.useQuery(undefined, {
    refetchInterval: paused ? false : 10000,
  });

  const displayedAlerts = useMemo(
    () =>
      activeTab === "unread"
        ? unreadAlerts ?? []
        : activeTab === "critical"
        ? allAlerts?.filter((a) => a.severity === "critical") ?? []
        : allAlerts ?? [],
    [activeTab, unreadAlerts, allAlerts]
  );

  useEffect(() => {
    if (displayedAlerts.length === 0) {
      setSelectedId(null);
      return;
    }
    if (selectedId === null || !displayedAlerts.some((a) => a.id === selectedId)) {
      setSelectedId(displayedAlerts[0].id);
    }
  }, [displayedAlerts, selectedId]);

  const selectedAlert = useMemo(
    () => displayedAlerts.find((a) => a.id === selectedId) ?? null,
    [displayedAlerts, selectedId]
  );

  const markReadMutation = trpc.alert.markRead.useMutation({
    onSuccess: () => {
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const markAllReadMutation = trpc.alert.markAllRead.useMutation({
    onSuccess: () => {
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
      toast.success("All visible alerts marked as read");
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = trpc.alert.delete.useMutation({
    onSuccess: () => {
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
      setDeleteTargetId(null);
      toast.success("Alert deleted");
    },
    onError: (err) => toast.error(err.message),
  });

  if (isError) {
    return (
      <QueryError
        title="Failed to load security alerts"
        message={error?.message}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Security Alerts Workbench</h2>
          <p className="text-muted-foreground text-sm mt-0.5">
            Real-time SSE alert stream, broadcast notifications, and linked threat drill-down
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={togglePaused}>
            {paused ? <Play className="h-3.5 w-3.5 mr-1.5" /> : <Pause className="h-3.5 w-3.5 mr-1.5" />}
            {paused ? "Resume" : "Pause"} ({secondsAgo}s ago)
          </Button>
          {unreadAlerts && unreadAlerts.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={markAllReadMutation.isPending}
              onClick={() => markAllReadMutation.mutate()}
            >
              <Check className="h-4 w-4 mr-1.5" />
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
          <div className="rounded-lg border bg-card overflow-hidden">
            <ResizablePanelGroup orientation="horizontal" className="min-h-[540px]">
              <ResizablePanel defaultSize="52%" minSize="34%">
                <div className="h-full max-h-[600px] overflow-y-auto divide-y">
                  {isLoading ? (
                    <div className="p-6 space-y-3">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="h-14 bg-muted rounded animate-pulse" />
                      ))}
                    </div>
                  ) : displayedAlerts.length > 0 ? (
                    displayedAlerts.map((alert) => {
                      const isSelected = alert.id === selectedAlert?.id;
                      return (
                        <button
                          key={alert.id}
                          type="button"
                          onClick={() => setSelectedId(alert.id)}
                          className={`w-full text-left flex items-start gap-3 p-3.5 transition-colors ${
                            isSelected
                              ? "bg-primary/10"
                              : alert.isRead
                              ? "hover:bg-muted/40"
                              : "bg-primary/5 hover:bg-muted/40"
                          }`}
                        >
                          <div className="mt-0.5 shrink-0">
                            <AlertIcon severity={alert.severity} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs truncate ${
                                  alert.isRead ? "font-normal" : "font-semibold"
                                }`}
                              >
                                {alert.title}
                              </span>
                              {!alert.isRead && (
                                <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                              {alert.message}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1.5">
                              <Badge
                                variant={
                                  alert.severity === "critical" ? "destructive" : "outline"
                                }
                                className="text-[10px] capitalize"
                              >
                                {alert.severity}
                              </Badge>
                              {alert.userId === null && (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] border-primary/30 text-primary"
                                >
                                  <Radio className="h-2.5 w-2.5 mr-1" />
                                  Broadcast
                                </Badge>
                              )}
                              <span className="text-[10px] text-muted-foreground ml-auto">
                                {new Date(alert.createdAt).toLocaleTimeString()}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  ) : (
                    <div className="py-16 text-center px-4">
                      <Bell className="h-10 w-10 mx-auto mb-3 text-muted-foreground opacity-40" />
                      <p className="text-muted-foreground font-medium text-sm">
                        No alerts to display
                      </p>
                    </div>
                  )}
                </div>
              </ResizablePanel>

              <ResizableHandle withHandle />

              <ResizablePanel defaultSize="48%" minSize="30%">
                <div className="p-5 h-full max-h-[600px] overflow-y-auto">
                  {selectedAlert ? (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <AlertIcon severity={selectedAlert.severity} />
                          <Badge
                            variant={
                              selectedAlert.severity === "critical" ? "destructive" : "default"
                            }
                            className="capitalize text-xs"
                          >
                            {selectedAlert.severity}
                          </Badge>
                          <Badge variant="outline" className="capitalize text-xs">
                            {selectedAlert.alertType.replace(/_/g, " ")}
                          </Badge>
                          {selectedAlert.userId === null && (
                            <Badge variant="outline" className="text-xs border-primary/30 text-primary">
                              Broadcast Alert
                            </Badge>
                          )}
                        </div>
                        <span className="font-mono text-xs text-muted-foreground">
                          #{selectedAlert.id}
                        </span>
                      </div>

                      <h3 className="text-lg font-semibold leading-snug">
                        {selectedAlert.title}
                      </h3>

                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {selectedAlert.message}
                      </p>

                      <Separator />

                      <div className="text-xs text-muted-foreground space-y-1">
                        <p>Triggered: {new Date(selectedAlert.createdAt).toLocaleString()}</p>
                        <p>Status: {selectedAlert.isRead ? "Read" : "Unread"}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        {selectedAlert.threatId && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => navigate(`/threats?id=${selectedAlert.threatId}`)}
                          >
                            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                            Inspect Threat #{selectedAlert.threatId}
                          </Button>
                        )}
                        {!selectedAlert.isRead && (
                          <Button
                            size="sm"
                            onClick={() => markReadMutation.mutate({ id: selectedAlert.id })}
                            disabled={markReadMutation.isPending}
                          >
                            <Check className="h-3.5 w-3.5 mr-1.5" />
                            Mark as Read
                          </Button>
                        )}
                        {isAdmin && (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setDeleteTargetId(selectedAlert.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                            Delete
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-20 text-center text-xs text-muted-foreground">
                      Select an alert from the stream to view full context and linked threat actions.
                    </div>
                  )}
                </div>
              </ResizablePanel>
            </ResizablePanelGroup>
          </div>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={deleteTargetId !== null}
        onOpenChange={(open) => !open && setDeleteTargetId(null)}
        title="Delete Alert?"
        description={`Are you sure you want to permanently delete Alert #${deleteTargetId}?`}
        confirmLabel="Delete Alert"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTargetId !== null) {
            deleteMutation.mutate({ id: deleteTargetId });
          }
        }}
      />
    </div>
  );
}
