import { useEffect, useMemo, useState } from "react";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { buildResolutionPlaybook } from "@contracts/resolutions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryError } from "@/components/QueryError";
import { CopyButton } from "@/components/CopyButton";
import { toast } from "sonner";
import {
  Wrench,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Terminal,
  ShieldCheck,
  AlertTriangle,
  ListChecks,
} from "lucide-react";

const phaseStyles: Record<string, string> = {
  Triage: "bg-sky-500/10 text-sky-400 border-sky-500/30",
  Containment: "bg-rose-500/10 text-rose-400 border-rose-500/30",
  Eradication: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  Recovery: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
};

export default function Resolutions() {
  const { isResponder } = useAuth();
  const utils = trpc.useUtils();
  const [statusFilter, setStatusFilter] = useState<"active" | "open_all">("active");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const {
    data: allThreats,
    isLoading,
    isError,
    error,
    refetch,
  } = trpc.threat.list.useQuery({}, { refetchInterval: 15000 });

  const actionThreats = useMemo(() => {
    if (!allThreats) return [];
    if (statusFilter === "active") {
      return allThreats.filter((t) => t.status === "active");
    }
    return allThreats.filter((t) => t.status === "active" || t.status === "investigating");
  }, [allThreats, statusFilter]);

  useEffect(() => {
    if (actionThreats.length === 0) {
      setSelectedId(null);
      return;
    }
    if (selectedId === null || !actionThreats.some((t) => t.id === selectedId)) {
      setSelectedId(actionThreats[0].id);
    }
  }, [actionThreats, selectedId]);

  const selectedThreat = useMemo(
    () => actionThreats.find((t) => t.id === selectedId) ?? null,
    [actionThreats, selectedId]
  );

  const playbook = useMemo(
    () => (selectedThreat ? buildResolutionPlaybook(selectedThreat) : null),
    [selectedThreat]
  );

  const { data: remediationRows } = trpc.threat.remediationProgress.useQuery(
    { threatId: selectedThreat?.id ?? 0 },
    { enabled: Boolean(selectedThreat?.id) }
  );

  const toggleStepMutation = trpc.threat.toggleRemediationStep.useMutation({
    onSuccess: () => {
      if (selectedThreat) {
        void utils.threat.remediationProgress.invalidate({ threatId: selectedThreat.id });
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const updateStatusMutation = trpc.threat.update.useMutation({
    onSuccess: (updated) => {
      utils.threat.list.invalidate();
      utils.threat.stats.invalidate();
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
      if (updated) {
        toast.success(`Threat #${updated.id} marked as "${updated.status}"`);
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const toggleStep = (threatId: number, stepNum: number, nextCompleted: boolean) => {
    toggleStepMutation.mutate({
      threatId,
      stepNumber: stepNum,
      completed: nextCompleted,
    });
  };

  if (isError) {
    return (
      <QueryError
        title="Failed to load active threats for resolution"
        message={error?.message}
        onRetry={() => refetch()}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-[420px] lg:col-span-4 rounded-lg" />
        <Skeleton className="h-[520px] lg:col-span-8 rounded-lg" />
      </div>
    );
  }

  const checkedForSelected = useMemo(() => {
    return (remediationRows ?? []).filter((r) => r.completed).map((r) => r.stepNumber);
  }, [remediationRows]);
  const totalSteps = playbook?.steps.length ?? 0;
  const progressPct = totalSteps > 0 ? Math.round((checkedForSelected.length / totalSteps) * 100) : 0;

  const firewallCommands = selectedThreat?.sourceIp
    ? [
        `sudo ufw deny from ${selectedThreat.sourceIp} comment "CTI-${selectedThreat.id}"`,
        `sudo iptables -A INPUT -s ${selectedThreat.sourceIp} -j DROP`,
        `sudo nft add rule inet filter input ip saddr ${selectedThreat.sourceIp} drop`,
      ].join("\n")
    : "# No source IP recorded for this threat indicator";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Wrench className="h-6 w-6 text-primary" />
            Threat Resolutions &amp; Playbooks
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            Select an active threat to follow tailored step-by-step containment, eradication, and recovery actions
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={statusFilter === "active" ? "default" : "outline"}
            size="sm"
            onClick={() => setStatusFilter("active")}
          >
            Active Only
          </Button>
          <Button
            variant={statusFilter === "open_all" ? "default" : "outline"}
            size="sm"
            onClick={() => setStatusFilter("open_all")}
          >
            Active + Investigating
          </Button>
        </div>
      </div>

      {actionThreats.length === 0 ? (
        <Card className="animate-card-reveal">
          <CardContent className="py-16 text-center space-y-2">
            <ShieldCheck className="h-12 w-12 mx-auto text-emerald-500 opacity-80" />
            <h3 className="text-lg font-semibold">No Active Threats Pending Resolution</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              All detected threats are currently mitigated or resolved. New active threats or simulated incidents will appear here automatically.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Left Column: Active Threat Selector */}
          <Card className="lg:col-span-4 animate-card-reveal stagger-1">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center justify-between">
                <span>Active Threats ({actionThreats.length})</span>
                <Badge variant="destructive" className="text-[10px]">
                  Action Needed
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                Click a threat to open its resolution guide
              </CardDescription>
            </CardHeader>
            <CardContent className="p-2 space-y-1.5 max-h-[640px] overflow-y-auto">
              {actionThreats.map((threat) => {
                const isSelected = threat.id === selectedThreat?.id;
                return (
                  <button
                    key={threat.id}
                    type="button"
                    onClick={() => setSelectedId(threat.id)}
                    className={`w-full text-left rounded-lg border p-3 transition-all ${
                      isSelected
                        ? "border-primary bg-primary/10 shadow-sm"
                        : "border-border/60 hover:bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        #{threat.id}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant={
                            threat.severity === "critical"
                              ? "destructive"
                              : threat.severity === "high"
                              ? "default"
                              : "secondary"
                          }
                          className="text-[10px] capitalize"
                        >
                          {threat.severity}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {threat.status}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-sm font-medium line-clamp-2">{threat.title}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="capitalize">
                        {threat.threatType.replace(/_/g, " ")}
                      </span>
                      <span className="font-mono">{threat.sourceIp || "-"}</span>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Right Column: Step-by-Step Resolution Playbook */}
          {selectedThreat && playbook && (
            <div className="lg:col-span-8 space-y-5 animate-card-reveal stagger-2">
              <Card className="border-primary/25">
                <CardHeader className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="font-mono text-xs">
                        #{selectedThreat.id}
                      </Badge>
                      <Badge
                        variant={selectedThreat.severity === "critical" ? "destructive" : "default"}
                        className="capitalize"
                      >
                        {selectedThreat.severity}
                      </Badge>
                      {selectedThreat.mitreTechnique && (
                        <Badge variant="outline" className="font-mono text-xs border-accent/40 text-accent">
                          MITRE {selectedThreat.mitreTechnique}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      Est. {playbook.estimatedTime}
                    </div>
                  </div>

                  <div>
                    <CardTitle className="text-xl">{selectedThreat.title}</CardTitle>
                    <CardDescription className="mt-1">{playbook.summary}</CardDescription>
                  </div>

                  {/* Priority Action Banner */}
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 flex items-start gap-2.5">
                    <ShieldAlert className="h-4 w-4 text-rose-500 mt-0.5 shrink-0" />
                    <div className="text-xs">
                      <span className="font-semibold text-rose-400 block">
                        Immediate Priority Action
                      </span>
                      <span className="text-foreground/90">{playbook.priorityAction}</span>
                    </div>
                  </div>

                  {/* Indicator Telemetry Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
                    <div className="rounded-md border bg-muted/30 p-2">
                      <span className="text-muted-foreground block text-[10px]">Source IP</span>
                      <span className="font-mono font-medium">{selectedThreat.sourceIp || "-"}</span>
                    </div>
                    <div className="rounded-md border bg-muted/30 p-2">
                      <span className="text-muted-foreground block text-[10px]">Target IP</span>
                      <span className="font-mono font-medium">{selectedThreat.targetIp || "-"}</span>
                    </div>
                    <div className="rounded-md border bg-muted/30 p-2">
                      <span className="text-muted-foreground block text-[10px]">Port / Proto</span>
                      <span className="font-mono font-medium">
                        {selectedThreat.port ?? "-"} / {selectedThreat.protocol || "-"}
                      </span>
                    </div>
                    <div className="rounded-md border bg-muted/30 p-2">
                      <span className="text-muted-foreground block text-[10px]">MITRE Tactic</span>
                      <span className="font-medium">{selectedThreat.mitreTactic || "-"}</span>
                    </div>
                  </div>
                </CardHeader>
              </Card>

              {/* Step-by-Step Guide */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-4">
                    <CardTitle className="text-base flex items-center gap-2">
                      <ListChecks className="h-4 w-4 text-primary" />
                      Step-by-Step Resolution Procedure
                    </CardTitle>
                    <span className="text-xs font-mono text-muted-foreground tabular-nums">
                      {checkedForSelected.length} / {totalSteps} completed ({progressPct}%)
                    </span>
                  </div>
                  <Progress value={progressPct} className="h-2 mt-2" />
                </CardHeader>

                <CardContent className="space-y-4">
                  {playbook.steps.map((step) => {
                    const isChecked = checkedForSelected.includes(step.stepNumber);
                    return (
                      <div
                        key={step.stepNumber}
                        className={`rounded-lg border p-4 transition-colors ${
                          isChecked
                            ? "border-emerald-500/30 bg-emerald-500/5"
                            : "border-border/70 bg-card/60"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <Checkbox
                            id={`step-${selectedThreat.id}-${step.stepNumber}`}
                            checked={isChecked}
                            disabled={!isResponder}
                            onCheckedChange={(next) =>
                              toggleStep(selectedThreat.id, step.stepNumber, Boolean(next))
                            }
                            className="mt-1"
                          />
                          <div className="flex-1 space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <label
                                htmlFor={`step-${selectedThreat.id}-${step.stepNumber}`}
                                className={`text-sm font-semibold cursor-pointer ${
                                  isChecked ? "line-through text-muted-foreground" : ""
                                }`}
                              >
                                Step {step.stepNumber}: {step.title}
                              </label>
                              <Badge
                                variant="outline"
                                className={`text-[10px] ${phaseStyles[step.phase] ?? ""}`}
                              >
                                {step.phase}
                              </Badge>
                            </div>

                            <p className="text-xs text-muted-foreground leading-relaxed">
                              {step.description}
                            </p>

                            {step.actionHint && (
                              <div className="flex items-start gap-2 rounded bg-muted/50 px-2.5 py-1.5 text-[11px] font-mono text-foreground/90">
                                <Terminal className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                                <span>{step.actionHint}</span>
                              </div>
                            )}

                            <div className="flex items-center gap-1.5 text-[11px] text-emerald-500">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Verify: {step.verification}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <Separator />

                  {/* Copyable Firewall Containment Commands */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Terminal className="h-3.5 w-3.5 text-primary" />
                        Copyable Firewall Rules
                      </h4>
                      <CopyButton value={firewallCommands} label="firewall commands" />
                    </div>
                    <pre className="rounded-lg border bg-background/80 p-3 font-mono text-xs text-cyan-300 overflow-x-auto leading-relaxed">
                      {firewallCommands}
                    </pre>
                  </div>

                  <Separator />

                  {/* Long-term Hardening */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Preventive Hardening Recommendations
                    </h4>
                    <ul className="space-y-1.5 text-xs text-muted-foreground">
                      {playbook.hardening.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Responder / Admin Status Transition Controls */}
                  <Separator />
                  {isResponder ? (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                      <p className="text-xs text-muted-foreground">
                        Update threat lifecycle status after executing remediation steps:
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {selectedThreat.status !== "investigating" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={updateStatusMutation.isPending}
                            onClick={() =>
                              updateStatusMutation.mutate({
                                id: selectedThreat.id,
                                status: "investigating",
                              })
                            }
                          >
                            Mark Investigating
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={updateStatusMutation.isPending}
                          onClick={() =>
                            updateStatusMutation.mutate({
                              id: selectedThreat.id,
                              status: "mitigated",
                            })
                          }
                        >
                          Mark Mitigated
                        </Button>
                        <Button
                          size="sm"
                          disabled={updateStatusMutation.isPending}
                          onClick={() =>
                            updateStatusMutation.mutate({
                              id: selectedThreat.id,
                              status: "resolved",
                            })
                          }
                        >
                          <ShieldCheck className="h-4 w-4 mr-1.5" />
                          Mark Resolved
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                      <span>
                        Complete the remediation checklist above and notify an administrator to transition the threat to Mitigated or Resolved.
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
