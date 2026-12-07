import { useState } from "react";
import { trpc } from "@/providers/trpc";
import { Card, CardContent } from "@/components/ui/card";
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
import { useAuth } from "@/hooks/useAuth";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Shield,
  Search,
  Filter,
  Plus,
  Trash2,
} from "lucide-react";

const threatTypes = [
  "ddos", "malware", "phishing", "unauthorized_access",
  "ransomware", "sql_injection", "xss", "data_exfiltration",
  "botnet", "insider_threat",
];

const severities = ["critical", "high", "medium", "low"];
const statuses = ["active", "mitigated", "investigating", "resolved"];
const mlPredictions = ["malicious", "suspicious", "benign"];

export default function Threats() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<{
    severity?: string;
    status?: string;
    threatType?: string;
    mlPrediction?: string;
  }>({});
  const [showFilters, setShowFilters] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newThreat, setNewThreat] = useState({
    title: "",
    description: "",
    threatType: "malware" as const,
    severity: "medium" as const,
    sourceIp: "",
    targetIp: "",
    port: undefined as number | undefined,
    protocol: "",
    status: "active" as const,
    mlPrediction: "suspicious" as const,
    confidence: 0.5,
    mitreTactic: "",
    mitreTechnique: "",
  });

  const utils = trpc.useUtils();
  const { data: threats, isLoading } = trpc.threat.list.useQuery(filters);
  const createMutation = trpc.threat.create.useMutation({
    onSuccess: () => {
      utils.threat.list.invalidate();
      utils.threat.stats.invalidate();
      setCreateOpen(false);
      setNewThreat({
        title: "",
        description: "",
        threatType: "malware",
        severity: "medium",
        sourceIp: "",
        targetIp: "",
        port: undefined,
        protocol: "",
        status: "active",
        mlPrediction: "suspicious",
        confidence: 0.5,
        mitreTactic: "",
        mitreTechnique: "",
      });
    },
  });
  const deleteMutation = trpc.threat.delete.useMutation({
    onSuccess: () => {
      utils.threat.list.invalidate();
      utils.threat.stats.invalidate();
    },
  });

  const filtered = threats?.filter((t) =>
    search === "" ||
    t.title.toLowerCase().includes(search.toLowerCase()) ||
    t.description?.toLowerCase().includes(search.toLowerCase()) ||
    t.sourceIp?.includes(search) ||
    t.targetIp?.includes(search)
  );

  const handleCreate = () => {
    createMutation.mutate(newThreat);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Threat Intelligence</h2>
          <p className="text-muted-foreground text-sm mt-1">
            View and manage detected cyber threats
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="h-4 w-4 mr-2" />
            Filters
          </Button>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-2" />
                Report Threat
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Report New Threat</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label>Title *</Label>
                  <Input
                    value={newThreat.title}
                    onChange={(e) => setNewThreat({ ...newThreat, title: e.target.value })}
                    placeholder="Threat title"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Description</Label>
                  <Textarea
                    value={newThreat.description}
                    onChange={(e) => setNewThreat({ ...newThreat, description: e.target.value })}
                    placeholder="Describe the threat..."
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
                  <div className="space-y-2">
                    <Label>Severity</Label>
                    <Select
                      value={newThreat.severity}
                      onValueChange={(v) => setNewThreat({ ...newThreat, severity: v as any })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {severities.map((s) => (
                          <SelectItem key={s} value={s} className="capitalize">
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Source IP</Label>
                    <Input
                      value={newThreat.sourceIp}
                      onChange={(e) => setNewThreat({ ...newThreat, sourceIp: e.target.value })}
                      placeholder="e.g. 192.168.1.1"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Target IP</Label>
                    <Input
                      value={newThreat.targetIp}
                      onChange={(e) => setNewThreat({ ...newThreat, targetIp: e.target.value })}
                      placeholder="e.g. 10.0.0.1"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>MITRE ATT&CK Tactic</Label>
                  <Input
                    value={newThreat.mitreTactic}
                    onChange={(e) => setNewThreat({ ...newThreat, mitreTactic: e.target.value })}
                    placeholder="e.g. Initial Access"
                  />
                </div>
                <Button
                  className="w-full"
                  onClick={handleCreate}
                  disabled={!newThreat.title || createMutation.isPending}
                >
                  {createMutation.isPending ? "Creating..." : "Submit Threat Report"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filters */}
      {showFilters && (
        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Search</label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search threats..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Severity</label>
                <Select
                  value={filters.severity || "all"}
                  onValueChange={(v) => setFilters({ ...filters, severity: v === "all" ? undefined : v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {severities.map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Status</label>
                <Select
                  value={filters.status || "all"}
                  onValueChange={(v) => setFilters({ ...filters, status: v === "all" ? undefined : v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {statuses.map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Type</label>
                <Select
                  value={filters.threatType || "all"}
                  onValueChange={(v) => setFilters({ ...filters, threatType: v === "all" ? undefined : v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {threatTypes.map((t) => (
                      <SelectItem key={t} value={t} className="capitalize">{t.replace(/_/g, " ")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">ML Prediction</label>
                <Select
                  value={filters.mlPrediction || "all"}
                  onValueChange={(v) => setFilters({ ...filters, mlPrediction: v === "all" ? undefined : v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {mlPredictions.map((m) => (
                      <SelectItem key={m} value={m} className="capitalize">{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left py-3 px-4 font-medium">ID</th>
                  <th className="text-left py-3 px-4 font-medium">Threat</th>
                  <th className="text-left py-3 px-4 font-medium">Type</th>
                  <th className="text-left py-3 px-4 font-medium">Severity</th>
                  <th className="text-left py-3 px-4 font-medium">Status</th>
                  <th className="text-left py-3 px-4 font-medium">Source</th>
                  <th className="text-left py-3 px-4 font-medium">Target</th>
                  <th className="text-left py-3 px-4 font-medium">ML</th>
                  <th className="text-left py-3 px-4 font-medium">MITRE</th>
                  {isAdmin && <th className="text-left py-3 px-4 font-medium w-20">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b">
                      <td colSpan={isAdmin ? 10 : 9} className="py-4 px-4">
                        <div className="h-4 bg-muted rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : filtered && filtered.length > 0 ? (
                  filtered.map((threat) => (
                    <tr key={threat.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-muted-foreground">#{threat.id}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium max-w-[200px] truncate">{threat.title}</div>
                        {threat.description && (
                          <div className="text-xs text-muted-foreground max-w-[200px] truncate">
                            {threat.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className="text-xs capitalize">
                          {threat.threatType.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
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
                      <td className="py-3 px-4">
                        <span className="flex items-center gap-1.5 text-xs capitalize">
                          <span className={`h-2 w-2 rounded-full ${
                            threat.status === "active" ? "bg-red-500" :
                            threat.status === "mitigated" ? "bg-emerald-500" :
                            threat.status === "investigating" ? "bg-amber-500" :
                            "bg-blue-500"
                          }`} />
                          {threat.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{threat.sourceIp || "-"}</td>
                      <td className="py-3 px-4 font-mono text-xs">{threat.targetIp || "-"}</td>
                      <td className="py-3 px-4">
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
                      <td className="py-3 px-4">
                        {threat.mitreTactic && (
                          <span className="text-xs text-muted-foreground">
                            {threat.mitreTactic}
                            {threat.mitreTechnique && ` (${threat.mitreTechnique})`}
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => deleteMutation.mutate({ id: threat.id })}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={isAdmin ? 10 : 9} className="py-12 text-center text-muted-foreground">
                      <Shield className="h-8 w-8 mx-auto mb-3 opacity-40" />
                      <p>No threats found matching your criteria.</p>
                      <p className="text-xs mt-1">Try adjusting your filters or report a new threat.</p>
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
