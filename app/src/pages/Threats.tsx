import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { trpc } from "@/providers/trpc";
import { isValidIpOrCidr } from "@contracts/validation";
import { buildResolutionPlaybook } from "@contracts/resolutions";
import { evaluateThreatSla } from "@contracts/sla";
import { buildStixBundle } from "@contracts/stix";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { QueryError } from "@/components/QueryError";
import { CopyButton } from "@/components/CopyButton";
import { useLiveStream, useSecondsAgo } from "@/components/LiveStreamContext";
import { toast } from "sonner";
import {
  Shield,
  Search,
  Filter,
  Plus,
  Trash2,
  Download,
  ChevronLeft,
  ChevronRight,
  Globe,
  RefreshCw,
  Terminal,
  ListChecks,
  Pause,
  Play,
  Rows3,
  Rows4,
  Clock,
  FileJson,
  Printer,
} from "lucide-react";

const threatTypes = [
  "ddos", "malware", "phishing", "unauthorized_access",
  "ransomware", "sql_injection", "xss", "data_exfiltration",
  "botnet", "insider_threat",
] as const;

const severities = ["critical", "high", "medium", "low"] as const;
const statuses = ["active", "investigating", "mitigated", "resolved"] as const;
const heuristicClasses = ["malicious", "suspicious", "benign"] as const;
const PAGE_SIZE = 10;

function escapeCsv(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function Threats() {
  const { isAdmin, isResponder } = useAuth();
  const { paused, togglePaused } = useLiveStream();
  const secondsAgo = useSecondsAgo();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const [search, setSearch] = useState(() => searchParams.get("search") || "");
  const [filters, setFilters] = useState<{
    severity?: string;
    status?: string;
    threatType?: string;
    mlPrediction?: string;
  }>(() => ({
    severity: searchParams.get("severity") || undefined,
    status: searchParams.get("status") || undefined,
    threatType: searchParams.get("threatType") || undefined,
    mlPrediction: searchParams.get("mlPrediction") || undefined,
  }));
  const [preset, setPreset] = useState<string>("all");
  const [density, setDensity] = useState<"compact" | "comfortable">("compact");
  const [showFilters, setShowFilters] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const idParam = searchParams.get("id");
    return idParam ? Number(idParam) : null;
  });
  const [inspectorStatus, setInspectorStatus] = useState<string>("active");
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [forceOsintRefresh, setForceOsintRefresh] = useState(false);

  const [newThreat, setNewThreat] = useState({
    title: "",
    description: "",
    threatType: "malware" as (typeof threatTypes)[number],
    severity: "medium" as (typeof severities)[number],
    sourceIp: "",
    targetIp: "",
    port: "",
    protocol: "",
    status: "active" as (typeof statuses)[number],
    mitreTactic: "",
    mitreTechnique: "",
  });

  useEffect(() => {
    const sev = searchParams.get("severity") || undefined;
    const type = searchParams.get("threatType") || undefined;
    const q = searchParams.get("search") || "";
    const idParam = searchParams.get("id");
    if (sev || type) {
      setFilters((prev) => ({
        ...prev,
        severity: sev ?? prev.severity,
        threatType: type ?? prev.threatType,
      }));
    }
    if (q) setSearch(q);
    if (idParam) setSelectedId(Number(idParam));
  }, [searchParams]);

  const utils = trpc.useUtils();
  const {
    data: threats,
    isLoading,
    isError,
    error,
    refetch,
  } = trpc.threat.list.useQuery(filters, {
    refetchInterval: paused ? false : 15000,
  });

  const filtered = useMemo(() => {
    const base = threats ?? [];
    return base.filter((t) => {
      if (preset === "active_critical" && !(t.status === "active" && t.severity === "critical")) {
        return false;
      }
      if (preset === "unmitigated" && (t.status === "mitigated" || t.status === "resolved")) {
        return false;
      }
      if (preset === "malicious" && t.mlPrediction !== "malicious") {
        return false;
      }
      if (search.trim() === "") return true;
      const needle = search.toLowerCase();
      return (
        t.title.toLowerCase().includes(needle) ||
        t.description?.toLowerCase().includes(needle) ||
        t.sourceIp?.toLowerCase().includes(needle) ||
        t.targetIp?.toLowerCase().includes(needle) ||
        t.mitreTactic?.toLowerCase().includes(needle) ||
        t.mitreTechnique?.toLowerCase().includes(needle)
      );
    });
  }, [threats, preset, search]);

  useEffect(() => {
    if (filtered.length === 0) {
      setSelectedId(null);
      return;
    }
    if (selectedId === null || !filtered.some((t) => t.id === selectedId)) {
      setSelectedId(filtered[0].id);
    }
  }, [filtered, selectedId]);

  const selectedThreat = useMemo(
    () => filtered.find((t) => t.id === selectedId) ?? null,
    [filtered, selectedId]
  );

  useEffect(() => {
    if (selectedThreat) {
      setInspectorStatus(selectedThreat.status);
      setForceOsintRefresh(false);
    }
  }, [selectedThreat]);

  const { data: osintData, isFetching: osintLoading } = trpc.threat.enrichIp.useQuery(
    {
      ip: selectedThreat?.sourceIp || "",
      forceRefresh: forceOsintRefresh,
    },
    {
      enabled: Boolean(selectedThreat?.sourceIp && isValidIpOrCidr(selectedThreat.sourceIp)),
    }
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

  const createMutation = trpc.threat.create.useMutation({
    onSuccess: (created) => {
      utils.threat.list.invalidate();
      utils.threat.stats.invalidate();
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
      toast.success("Threat reported and scored by heuristic engine");
      if (created) setSelectedId(created.id);
      setCreateOpen(false);
      setFormError(null);
      setNewThreat({
        title: "",
        description: "",
        threatType: "malware",
        severity: "medium",
        sourceIp: "",
        targetIp: "",
        port: "",
        protocol: "",
        status: "active",
        mitreTactic: "",
        mitreTechnique: "",
      });
    },
    onError: (err) => {
      setFormError(err.message);
      toast.error(err.message);
    },
  });

  const updateMutation = trpc.threat.update.useMutation({
    onSuccess: () => {
      utils.threat.list.invalidate();
      utils.threat.stats.invalidate();
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
      toast.success("Threat status updated");
    },
    onError: (err) => toast.error(err.message || "Failed to update threat"),
  });

  const deleteMutation = trpc.threat.delete.useMutation({
    onSuccess: () => {
      utils.threat.list.invalidate();
      utils.threat.stats.invalidate();
      setDeleteTargetId(null);
      toast.success("Threat record deleted");
    },
    onError: (err) => toast.error(err.message || "Failed to delete threat"),
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const handleCreate = () => {
    setFormError(null);
    if (!newThreat.title.trim()) {
      setFormError("Title is required.");
      return;
    }
    if (newThreat.sourceIp.trim() && !isValidIpOrCidr(newThreat.sourceIp)) {
      setFormError("Invalid Source IP / CIDR format (e.g. 192.168.1.10).");
      return;
    }
    if (newThreat.targetIp.trim() && !isValidIpOrCidr(newThreat.targetIp)) {
      setFormError("Invalid Target IP / CIDR format (e.g. 10.0.0.5).");
      return;
    }
    let parsedPort: number | undefined;
    if (newThreat.port.trim() !== "") {
      const p = Number(newThreat.port);
      if (!Number.isInteger(p) || p < 1 || p > 65535) {
        setFormError("Port must be a whole number between 1 and 65535.");
        return;
      }
      parsedPort = p;
    }

    createMutation.mutate({
      title: newThreat.title.trim(),
      description: newThreat.description.trim() || undefined,
      threatType: newThreat.threatType,
      severity: newThreat.severity,
      sourceIp: newThreat.sourceIp.trim() || undefined,
      targetIp: newThreat.targetIp.trim() || undefined,
      port: parsedPort,
      protocol: newThreat.protocol.trim() || undefined,
      status: newThreat.status,
      mitreTactic: newThreat.mitreTactic.trim() || undefined,
      mitreTechnique: newThreat.mitreTechnique.trim() || undefined,
    });
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.info("No threats to export");
      return;
    }
    const headers = [
      "ID", "Title", "Type", "Severity", "Status", "Source IP", "Target IP",
      "Port", "Protocol", "Heuristic", "Confidence", "MITRE Tactic", "MITRE Technique", "Created At",
    ];
    const rows = filtered.map((t) =>
      [
        t.id, t.title, t.threatType, t.severity, t.status, t.sourceIp, t.targetIp,
        t.port, t.protocol, t.mlPrediction, t.confidence, t.mitreTactic, t.mitreTechnique,
        new Date(t.createdAt).toISOString(),
      ]
        .map(escapeCsv)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `threats-export-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} threat records`);
  };

  const applyPreset = (nextPreset: string) => {
    setPreset(nextPreset);
    setPage(1);
    if (nextPreset === "all") {
      setFilters({});
      setSearch("");
      setSearchParams({});
    }
  };

  const playbook = useMemo(
    () => (selectedThreat ? buildResolutionPlaybook(selectedThreat) : null),
    [selectedThreat]
  );

  const completedMap = useMemo(() => {
    const map = new Map<number, boolean>();
    for (const row of remediationRows ?? []) {
      map.set(row.stepNumber, row.completed);
    }
    return map;
  }, [remediationRows]);

  const completedCount = playbook
    ? playbook.steps.filter((s) => completedMap.get(s.stepNumber)).length
    : 0;
  const totalSteps = playbook?.steps.length ?? 0;
  const progressPct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;

  const cellPad = density === "compact" ? "py-2 px-3" : "py-3.5 px-4";

  const firewallCommands = selectedThreat?.sourceIp
    ? [
        `sudo ufw deny from ${selectedThreat.sourceIp} comment "CTI-${selectedThreat.id}"`,
        `sudo iptables -A INPUT -s ${selectedThreat.sourceIp} -j DROP`,
        `sudo nft add rule inet filter input ip saddr ${selectedThreat.sourceIp} drop`,
      ].join("\n")
    : "# No source IP recorded for this threat indicator";

  const handleDownloadStix = () => {
    if (!selectedThreat) return;
    const bundle = buildStixBundle(selectedThreat);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/stix+json;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stix-2.1-threat-${selectedThreat.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported STIX 2.1 bundle for Threat #${selectedThreat.id}`);
  };

  const handleExportPdfReport = () => {
    if (!selectedThreat || !playbook) return;
    const sla = evaluateThreatSla(selectedThreat, nowMs);
    const printWin = window.open("", "_blank", "width=900,height=800");
    if (!printWin) {
      toast.error("Allow popups to export the print-ready PDF report");
      return;
    }
    const esc = (s: unknown) =>
      String(s ?? "-")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    const stepsHtml = playbook.steps
      .map((s) => {
        const done = Boolean(completedMap.get(s.stepNumber));
        return `<li><strong>[${done ? "DONE" : "PENDING"}] Step ${s.stepNumber} (${esc(
          s.phase
        )}): ${esc(s.title)}</strong><br/><span>${esc(
          s.description
        )}</span><br/><em>Verify: ${esc(s.verification)}</em></li>`;
      })
      .join("");

    printWin.document.write(`<!doctype html><html><head><title>Incident Report #${selectedThreat.id}</title>
      <style>
        body { font-family: Inter, Arial, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
        h1 { margin: 0 0 6px; font-size: 22px; }
        h2 { margin-top: 22px; font-size: 15px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
        .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; background: #f8fafc; padding: 12px; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 12px; }
        .mono { font-family: "JetBrains Mono", monospace; }
        .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; background: #e2e8f0; text-transform: uppercase; }
        ul, ol { padding-left: 20px; font-size: 13px; }
        li { margin-bottom: 8px; }
        pre { background: #0f172a; color: #38bdf8; padding: 10px; border-radius: 6px; font-size: 11px; }
      </style></head><body>
      <div><span class="badge">${esc(selectedThreat.severity)}</span> <span class="badge">${esc(selectedThreat.status)}</span> <span class="badge">SLA: ${esc(sla.label)}</span></div>
      <h1>Incident Report #${selectedThreat.id}: ${esc(selectedThreat.title)}</h1>
      <p>${esc(selectedThreat.description || "No description provided.")}</p>
      <h2>Threat Metadata &amp; Network IOCs</h2>
      <div class="meta">
        <div><strong>Category:</strong> ${esc(selectedThreat.threatType)}</div>
        <div><strong>Source IP:</strong> <span class="mono">${esc(selectedThreat.sourceIp)}</span></div>
        <div><strong>Target IP:</strong> <span class="mono">${esc(selectedThreat.targetIp)}</span></div>
        <div><strong>Port / Protocol:</strong> <span class="mono">${esc(selectedThreat.port)} / ${esc(selectedThreat.protocol)}</span></div>
        <div><strong>Heuristic Verdict:</strong> ${esc(selectedThreat.mlPrediction)} (${Math.round((selectedThreat.confidence ?? 0) * 100)}%)</div>
        <div><strong>MITRE ATT&amp;CK:</strong> ${esc(selectedThreat.mitreTactic)} (${esc(selectedThreat.mitreTechnique)})</div>
        <div><strong>Detected:</strong> ${esc(new Date(selectedThreat.createdAt).toLocaleString())}</div>
        <div><strong>Updated:</strong> ${esc(new Date(selectedThreat.updatedAt).toLocaleString())}</div>
        <div><strong>OSINT Reputation:</strong> ${osintData ? `${esc(osintData.country)} | Abuse ${osintData.abuseScore}/100` : "N/A"}</div>
      </div>
      <h2>How to Overcome &amp; What to Apply</h2>
      <p><strong>Immediate Priority:</strong> ${esc(playbook.priorityAction)}</p>
      <ol>${stepsHtml}</ol>
      <h2>Firewall Containment Commands</h2>
      <pre>${esc(firewallCommands)}</pre>
      <h2>Long-Term Hardening</h2>
      <ul>${playbook.hardening.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>
      <script>window.onload = function () { window.print(); };</script>
    </body></html>`);
    printWin.document.close();
  };

  const selectedSla = selectedThreat ? evaluateThreatSla(selectedThreat, nowMs) : null;

  const inspectorContent = selectedThreat ? (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className="font-mono text-xs">
              #{selectedThreat.id}
            </Badge>
            <Badge
              variant={selectedThreat.severity === "critical" ? "destructive" : "default"}
              className="capitalize text-xs"
            >
              {selectedThreat.severity}
            </Badge>
            <Badge variant="outline" className="capitalize text-xs">
              {selectedThreat.threatType.replace(/_/g, " ")}
            </Badge>
            {selectedSla && selectedThreat.status === "active" && (
              <Badge
                variant={selectedSla.breached ? "destructive" : "outline"}
                className="font-mono text-[10px]"
              >
                <Clock className="h-2.5 w-2.5 mr-1" />
                {selectedSla.label}
              </Badge>
            )}
          </div>
          <h3 className="text-base font-semibold leading-snug">{selectedThreat.title}</h3>
        </div>
        {isAdmin && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive hover:text-destructive shrink-0"
            onClick={() => setDeleteTargetId(selectedThreat.id)}
            aria-label="Delete threat"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Threat Sharing & Executive Exports */}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleDownloadStix}>
          <FileJson className="h-3.5 w-3.5 mr-1.5 text-primary" />
          Download STIX 2.1
        </Button>
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleExportPdfReport}>
          <Printer className="h-3.5 w-3.5 mr-1.5 text-primary" />
          Export Incident Report (PDF)
        </Button>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        {selectedThreat.description || "No description provided."}
      </p>

      {/* Indicators & MITRE */}
      <div className="grid grid-cols-2 gap-2.5 rounded-lg border p-3 bg-muted/25 text-xs">
        <div>
          <span className="text-[10px] text-muted-foreground block">Source IP</span>
          <div className="inline-flex items-center gap-1 font-mono mt-0.5">
            <span>{selectedThreat.sourceIp || "-"}</span>
            {selectedThreat.sourceIp && <CopyButton value={selectedThreat.sourceIp} label="Source IP" />}
          </div>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block">Target IP</span>
          <div className="inline-flex items-center gap-1 font-mono mt-0.5">
            <span>{selectedThreat.targetIp || "-"}</span>
            {selectedThreat.targetIp && <CopyButton value={selectedThreat.targetIp} label="Target IP" />}
          </div>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block">Port / Protocol</span>
          <span className="font-mono mt-0.5 block">
            {selectedThreat.port ?? "-"} / {selectedThreat.protocol || "-"}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block">Heuristic Confidence</span>
          <span className="font-mono mt-0.5 block capitalize">
            {selectedThreat.mlPrediction} ({Math.round((selectedThreat.confidence ?? 0) * 100)}%)
          </span>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block">MITRE Tactic</span>
          <span className="mt-0.5 block">{selectedThreat.mitreTactic || "-"}</span>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block">MITRE Technique</span>
          <div className="inline-flex items-center gap-1 font-mono mt-0.5">
            <span>{selectedThreat.mitreTechnique || "-"}</span>
            {selectedThreat.mitreTechnique && (
              <CopyButton value={selectedThreat.mitreTechnique} label="MITRE ID" />
            )}
          </div>
        </div>
      </div>

      {/* OSINT IP Enrichment Card */}
      {selectedThreat.sourceIp && isValidIpOrCidr(selectedThreat.sourceIp) && (
        <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 text-primary" />
              OSINT IP Reputation
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              disabled={osintLoading}
              onClick={() => setForceOsintRefresh(true)}
            >
              <RefreshCw className={`h-3 w-3 mr-1 ${osintLoading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
          {osintData ? (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[10px] text-muted-foreground block">Country / Geo</span>
                <span>
                  {osintData.country} ({osintData.countryCode})
                </span>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block">Abuse Score</span>
                <span
                  className={`font-mono font-bold ${
                    osintData.abuseScore >= 70
                      ? "text-rose-500"
                      : osintData.abuseScore >= 35
                      ? "text-amber-500"
                      : "text-emerald-500"
                  }`}
                >
                  {osintData.abuseScore}/100
                </span>
              </div>
              <div className="col-span-2">
                <span className="text-[10px] text-muted-foreground block">ASN / ISP</span>
                <span className="font-mono text-[11px] truncate block">
                  {osintData.asn} • {osintData.isp}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              {osintLoading ? "Querying OSINT reputation cache..." : "No cached OSINT data yet."}
            </p>
          )}
        </div>
      )}

      {/* Responder / Admin Status Editor */}
      {isResponder && (
        <div className="space-y-2">
          <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Incident Status Editor
          </Label>
          <div className="flex items-center gap-2">
            <Select value={inspectorStatus} onValueChange={setInspectorStatus}>
              <SelectTrigger className="flex-1 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statuses.map((s) => (
                  <SelectItem key={s} value={s} className="capitalize text-xs">
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={() =>
                updateMutation.mutate({
                  id: selectedThreat.id,
                  status: inspectorStatus as any,
                })
              }
              disabled={updateMutation.isPending || inspectorStatus === selectedThreat.status}
            >
              {updateMutation.isPending ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      )}

      {/* Copyable Firewall Rules */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Terminal className="h-3.5 w-3.5 text-primary" />
            Firewall Containment Commands
          </span>
          <CopyButton value={firewallCommands} label="firewall rules" />
        </div>
        <pre className="rounded-lg border bg-background/80 p-2.5 font-mono text-[11px] text-cyan-300 overflow-x-auto leading-relaxed">
          {firewallCommands}
        </pre>
      </div>

      <Separator />

      {/* Persistent Remediation Playbook */}
      {playbook && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <ListChecks className="h-3.5 w-3.5 text-primary" />
              Remediation Checklist
            </span>
            <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
              {completedCount}/{totalSteps} ({progressPct}%)
            </span>
          </div>
          <Progress value={progressPct} className="h-1.5" />
          <div className="space-y-2">
            {playbook.steps.map((step) => {
              const checked = Boolean(completedMap.get(step.stepNumber));
              return (
                <div
                  key={step.stepNumber}
                  className={`rounded-md border p-2.5 text-xs transition-colors ${
                    checked ? "border-emerald-500/30 bg-emerald-500/5" : "border-border/60"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id={`wb-step-${selectedThreat.id}-${step.stepNumber}`}
                      checked={checked}
                      disabled={!isResponder}
                      onCheckedChange={(next) =>
                        toggleStepMutation.mutate({
                          threatId: selectedThreat.id,
                          stepNumber: step.stepNumber,
                          completed: Boolean(next),
                        })
                      }
                      className="mt-0.5"
                    />
                    <div className="flex-1 min-w-0">
                      <label
                        htmlFor={`wb-step-${selectedThreat.id}-${step.stepNumber}`}
                        className={`font-medium cursor-pointer block ${
                          checked ? "line-through text-muted-foreground" : ""
                        }`}
                      >
                        {step.stepNumber}. {step.title}
                      </label>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{step.description}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  ) : (
    <div className="py-16 text-center text-xs text-muted-foreground">
      Select a threat from the list to inspect OSINT reputation, firewall blocks, and remediation steps.
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Threats Workbench</h2>
          <p className="text-muted-foreground text-sm mt-0.5">
            Split-pane indicator triage, OSINT enrichment, and persistent remediation checklists
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={togglePaused}
            title="Pause or resume live updates"
          >
            {paused ? <Play className="h-3.5 w-3.5 mr-1.5" /> : <Pause className="h-3.5 w-3.5 mr-1.5" />}
            {paused ? "Resume" : "Pause"} ({secondsAgo}s ago)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDensity((d) => (d === "compact" ? "comfortable" : "compact"))}
            title="Toggle table density"
          >
            {density === "compact" ? (
              <Rows4 className="h-3.5 w-3.5 mr-1.5" />
            ) : (
              <Rows3 className="h-3.5 w-3.5 mr-1.5" />
            )}
            {density === "compact" ? "Compact" : "Comfortable"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="h-3.5 w-3.5 mr-1.5" />
            Filters
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            CSV
          </Button>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                Report Threat
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Report New Threat Indicator</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label>Title *</Label>
                  <Input
                    value={newThreat.title}
                    onChange={(e) => setNewThreat({ ...newThreat, title: e.target.value })}
                    placeholder="e.g. Suspicious SMB lateral movement"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Description</Label>
                  <Textarea
                    value={newThreat.description}
                    onChange={(e) => setNewThreat({ ...newThreat, description: e.target.value })}
                    placeholder="Describe observed behavior, payload, or telemetry..."
                    rows={3}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Threat Type</Label>
                    <Select
                      value={newThreat.threatType}
                      onValueChange={(v) => setNewThreat({ ...newThreat, threatType: v as any })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {threatTypes.map((t) => (
                          <SelectItem key={t} value={t} className="capitalize">
                            {t.replace(/_/g, " ")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Severity</Label>
                    <Select
                      value={newThreat.severity}
                      onValueChange={(v) => setNewThreat({ ...newThreat, severity: v as any })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {severities.map((s) => (
                          <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Source IP / CIDR</Label>
                    <Input
                      value={newThreat.sourceIp}
                      onChange={(e) => setNewThreat({ ...newThreat, sourceIp: e.target.value })}
                      placeholder="185.220.101.42"
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Target IP / CIDR</Label>
                    <Input
                      value={newThreat.targetIp}
                      onChange={(e) => setNewThreat({ ...newThreat, targetIp: e.target.value })}
                      placeholder="10.0.0.15"
                      className="font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Port (1-65535)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={65535}
                      value={newThreat.port}
                      onChange={(e) => setNewThreat({ ...newThreat, port: e.target.value })}
                      placeholder="445"
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Protocol</Label>
                    <Input
                      value={newThreat.protocol}
                      onChange={(e) => setNewThreat({ ...newThreat, protocol: e.target.value })}
                      placeholder="TCP / SMB / HTTPS"
                    />
                  </div>
                </div>
                {formError && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md px-3 py-2">
                    {formError}
                  </p>
                )}
                <Button
                  className="w-full"
                  onClick={handleCreate}
                  disabled={!newThreat.title.trim() || createMutation.isPending}
                >
                  {createMutation.isPending ? "Analyzing & Submitting..." : "Submit Threat Report"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filter Preset Chips + Quick Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "all", label: "All Threats" },
            { key: "active_critical", label: "Active Critical" },
            { key: "unmitigated", label: "Unmitigated" },
            { key: "malicious", label: "Malicious Only" },
          ].map((chip) => (
            <Button
              key={chip.key}
              variant={preset === chip.key ? "default" : "outline"}
              size="sm"
              className="h-7 text-xs rounded-full"
              onClick={() => applyPreset(chip.key)}
            >
              {chip.label}
            </Button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Filter title, IP, MITRE..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-8 h-8 text-xs"
          />
        </div>
      </div>

      {/* Expanded Filters */}
      {showFilters && (
        <Card className="animate-card-reveal">
          <CardContent className="pt-4 pb-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Severity</label>
                <Select
                  value={filters.severity || "all"}
                  onValueChange={(v) => {
                    setFilters({ ...filters, severity: v === "all" ? undefined : v });
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {severities.map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Status</label>
                <Select
                  value={filters.status || "all"}
                  onValueChange={(v) => {
                    setFilters({ ...filters, status: v === "all" ? undefined : v });
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {statuses.map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Category</label>
                <Select
                  value={filters.threatType || "all"}
                  onValueChange={(v) => {
                    setFilters({ ...filters, threatType: v === "all" ? undefined : v });
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {threatTypes.map((t) => (
                      <SelectItem key={t} value={t} className="capitalize">{t.replace(/_/g, " ")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Heuristic Class</label>
                <Select
                  value={filters.mlPrediction || "all"}
                  onValueChange={(v) => {
                    setFilters({ ...filters, mlPrediction: v === "all" ? undefined : v });
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {heuristicClasses.map((m) => (
                      <SelectItem key={m} value={m} className="capitalize">{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {isError ? (
        <QueryError
          title="Failed to load threats"
          message={error?.message}
          onRetry={() => refetch()}
        />
      ) : (
        <div className="rounded-lg border bg-card overflow-hidden">
          <ResizablePanelGroup orientation="horizontal" className="min-h-[620px]">
            {/* Left Panel: Compact Threat List */}
            <ResizablePanel defaultSize="54%" minSize="34%">
              <div className="flex flex-col h-full">
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-xs">
                        <th className={`text-left font-medium ${cellPad}`}>Threat</th>
                        <th className={`text-left font-medium ${cellPad}`}>Severity</th>
                        <th className={`text-left font-medium ${cellPad}`}>Status / SLA</th>
                        <th className={`text-left font-medium ${cellPad}`}>Source IP</th>
                        <th className={`text-left font-medium ${cellPad}`}>MITRE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoading ? (
                        Array.from({ length: 6 }).map((_, i) => (
                          <tr key={i} className="border-b">
                            <td colSpan={5} className="py-3 px-3">
                              <div className="h-4 bg-muted rounded animate-pulse" />
                            </td>
                          </tr>
                        ))
                      ) : paginated.length > 0 ? (
                        paginated.map((threat) => {
                          const isSelected = threat.id === selectedThreat?.id;
                          const sla = evaluateThreatSla(threat, nowMs);
                          return (
                            <tr
                              key={threat.id}
                              onClick={() => setSelectedId(threat.id)}
                              className={`border-b last:border-0 transition-colors cursor-pointer ${
                                isSelected ? "bg-primary/10" : "hover:bg-muted/35"
                              }`}
                            >
                              <td className={cellPad}>
                                <div className="font-medium text-xs max-w-[200px] truncate">
                                  <span className="font-mono text-muted-foreground mr-1.5">
                                    #{threat.id}
                                  </span>
                                  {threat.title}
                                </div>
                              </td>
                              <td className={cellPad}>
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
                              </td>
                              <td className={cellPad}>
                                <div className="flex flex-col gap-1">
                                  <span className="inline-flex items-center gap-1.5 text-xs capitalize">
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
                                  {threat.status === "active" && (
                                    <span
                                      className={`text-[10px] font-mono ${
                                        sla.breached ? "text-rose-500 font-semibold" : "text-muted-foreground"
                                      }`}
                                    >
                                      {sla.label}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className={`${cellPad} font-mono text-xs`}>
                                <div className="inline-flex items-center gap-1">
                                  <span>{threat.sourceIp || "-"}</span>
                                  {threat.sourceIp && <CopyButton value={threat.sourceIp} label="IP" />}
                                </div>
                              </td>
                              <td className={`${cellPad} font-mono text-xs text-muted-foreground`}>
                                <div className="inline-flex items-center gap-1">
                                  <span>{threat.mitreTechnique || "-"}</span>
                                  {threat.mitreTechnique && (
                                    <CopyButton value={threat.mitreTechnique} label="MITRE" />
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-muted-foreground">
                            <Shield className="h-8 w-8 mx-auto mb-3 opacity-40" />
                            <p className="text-sm">No threats found matching your criteria.</p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {filtered.length > 0 && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-t text-xs text-muted-foreground bg-muted/20">
                    <span>
                      {(currentPage - 1) * PAGE_SIZE + 1}–
                      {Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={currentPage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <span className="font-mono px-1">
                        {currentPage}/{totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={currentPage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </ResizablePanel>

            <ResizableHandle withHandle />

            {/* Right Panel: Live Inspector */}
            <ResizablePanel defaultSize="46%" minSize="30%">
              <div className="p-4 h-full max-h-[680px] overflow-y-auto">
                <CardHeader className="p-0 pb-3">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Threat Inspector &amp; Playbook
                  </CardTitle>
                </CardHeader>
                {inspectorContent}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteTargetId !== null}
        onOpenChange={(open) => !open && setDeleteTargetId(null)}
        title="Delete Threat Record?"
        description={`This will permanently remove Threat #${deleteTargetId}. This action cannot be undone.`}
        confirmLabel="Delete Threat"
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
