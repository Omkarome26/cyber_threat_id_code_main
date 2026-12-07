import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import type { HashScanReport } from "../../api/lib/hash-checker";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CopyButton } from "@/components/CopyButton";
import { QueryError } from "@/components/QueryError";
import { toast } from "sonner";
import {
  FileKey2,
  UploadCloud,
  Search,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  PlusCircle,
  Lock,
  Wrench,
} from "lucide-react";

async function computeSha256InBrowser(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function HashVerdictBadge({ verdict }: { verdict: string }) {
  if (verdict === "malicious") {
    return <Badge variant="destructive" className="capitalize">Malicious</Badge>;
  }
  if (verdict === "suspicious") {
    return (
      <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 capitalize">
        Suspicious
      </Badge>
    );
  }
  if (verdict === "clean") {
    return (
      <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 capitalize">
        Clean
      </Badge>
    );
  }
  return <Badge variant="secondary" className="capitalize">{verdict}</Badge>;
}

export default function HashChecker() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [hashInput, setHashInput] = useState("");
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number } | null>(null);
  const [isHashing, setIsHashing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [activeScanId, setActiveScanId] = useState<number | null>(null);
  const [activeReport, setActiveReport] = useState<HashScanReport | null>(null);

  const {
    data: history,
    isLoading: historyLoading,
    isError: historyError,
    error: historyErrObj,
    refetch: refetchHistory,
  } = trpc.hash.history.useQuery();

  const checkMutation = trpc.hash.check.useMutation({
    onSuccess: (res) => {
      setActiveScanId(res.scanId);
      setActiveReport(res.report);
      void utils.hash.history.invalidate();
      toast.success(
        `Hash verified (${res.report.hashType.toUpperCase()}): ${res.report.verdict.toUpperCase()}`
      );
    },
    onError: (err) => toast.error(err.message),
  });

  const logThreatMutation = trpc.hash.logAsThreat.useMutation({
    onSuccess: (threat) => {
      void utils.threat.list.invalidate();
      void utils.threat.stats.invalidate();
      void utils.alert.list.invalidate();
      void utils.alert.unread.invalidate();
      toast.success(`Logged "${threat?.title}" as an active threat`, {
        action: threat
          ? { label: "Inspect", onClick: () => navigate(`/threats?id=${threat.id}`) }
          : undefined,
      });
    },
    onError: (err) => toast.error(err.message),
  });

  const handleFile = async (file: File) => {
    setIsHashing(true);
    try {
      const sha256 = await computeSha256InBrowser(file);
      setHashInput(sha256);
      setFileMeta({ name: file.name, size: file.size });
      checkMutation.mutate({
        hash: sha256,
        fileName: file.name,
        fileSize: file.size,
      });
    } catch {
      toast.error("Failed to compute SHA-256 in browser");
    } finally {
      setIsHashing(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hashInput.trim()) return;
    checkMutation.mutate({
      hash: hashInput.trim(),
      fileName: fileMeta?.name,
      fileSize: fileMeta?.size,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <FileKey2 className="h-6 w-6 text-primary" />
          Zero-Upload File Hash &amp; Malware Checker
        </h2>
        <p className="text-muted-foreground text-sm mt-1">
          Compute SHA-256 locally in your browser via Web Crypto API — files never leave your device
        </p>
      </div>

      {/* Zero-Upload Dropzone + Hash Input */}
      <Card className="border-primary/30 bg-card/80 backdrop-blur-md animate-card-reveal">
        <CardContent className="pt-6 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${
              dragging
                ? "border-primary bg-primary/10"
                : "border-border/70 hover:border-primary/50 hover:bg-muted/30"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
              }}
            />
            <UploadCloud className="h-10 w-10 mx-auto mb-3 text-primary opacity-80" />
            <p className="text-sm font-semibold">
              {isHashing
                ? "Computing SHA-256 locally via crypto.subtle..."
                : "Drag & drop any file here, or click to select"}
            </p>
            <p className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1.5">
              <Lock className="h-3 w-3 text-emerald-500" />
              Zero-upload guarantee: only the resulting cryptographic hash is sent to the server
            </p>
            {fileMeta && (
              <Badge variant="outline" className="mt-3 font-mono text-xs">
                {fileMeta.name} ({(fileMeta.size / 1024).toFixed(1)} KB)
              </Badge>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={hashInput}
                onChange={(e) => {
                  setHashInput(e.target.value);
                  setFileMeta(null);
                }}
                placeholder="Paste MD5, SHA-1, or SHA-256 hex digest..."
                className="pl-9 h-10 font-mono text-xs"
                required
              />
            </div>
            <Button
              type="submit"
              className="h-10 px-6"
              disabled={checkMutation.isPending || isHashing || !hashInput.trim()}
            >
              {checkMutation.isPending ? "Checking..." : "Verify Hash"}
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Test EICAR SHA-256:</span>
            <button
              type="button"
              onClick={() => {
                setFileMeta({ name: "eicar.com.txt", size: 68 });
                setHashInput("275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f");
              }}
              className="rounded-full border px-2.5 py-0.5 font-mono text-[11px] hover:border-rose-500/50 hover:text-rose-400 transition-colors"
            >
              275a021bbfb6489e... (EICAR Test)
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Active Result */}
      {activeReport && (
        <div className="space-y-4 animate-card-reveal">
          <Card
            className={
              activeReport.verdict === "malicious"
                ? "border-rose-500/40 bg-rose-500/5"
                : activeReport.verdict === "suspicious"
                ? "border-amber-500/40 bg-amber-500/5"
                : "border-emerald-500/40 bg-emerald-500/5"
            }
          >
            <CardContent className="pt-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <HashVerdictBadge verdict={activeReport.verdict} />
                    <Badge variant="outline" className="font-mono text-xs uppercase">
                      {activeReport.hashType}
                    </Badge>
                    <Badge variant="outline" className="font-mono text-xs">
                      Risk: {activeReport.riskScore}/100
                    </Badge>
                    {activeReport.family && (
                      <Badge variant="destructive" className="text-xs">
                        {activeReport.family}
                      </Badge>
                    )}
                    {activeReport.cached && (
                      <Badge variant="secondary" className="text-[10px]">Cached</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-xs break-all">
                    <span>{activeReport.hash}</span>
                    <CopyButton value={activeReport.hash} label="hash" />
                  </div>
                </div>

                {activeScanId && (
                  <Button
                    size="sm"
                    variant={activeReport.verdict === "malicious" ? "destructive" : "outline"}
                    disabled={logThreatMutation.isPending}
                    onClick={() => logThreatMutation.mutate({ scanId: activeScanId })}
                  >
                    <PlusCircle className="h-3.5 w-3.5 mr-1.5" />
                    {logThreatMutation.isPending ? "Logging..." : "Log as Threat"}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-primary" />
                  Threat Intelligence &amp; Local Cache Lookups
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {activeReport.vendors.map((v) => (
                  <div
                    key={v.provider}
                    className="flex items-start justify-between gap-3 rounded-lg border p-2.5 text-xs"
                  >
                    <div>
                      <span className="font-medium block">{v.provider}</span>
                      <span className="text-[11px] text-muted-foreground">{v.details}</span>
                    </div>
                    <Badge
                      variant={
                        v.verdict === "malicious"
                          ? "destructive"
                          : v.status === "queried"
                          ? "outline"
                          : "secondary"
                      }
                      className="text-[10px] capitalize shrink-0"
                    >
                      {v.status === "queried" ? v.verdict : v.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-primary" />
                  Remediation Guidance
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-xs">
                  {activeReport.remediation.map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      {activeReport.verdict === "malicious" ? (
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-500 mt-0.5 shrink-0" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                      )}
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* History */}
      {historyError ? (
        <QueryError
          title="Failed to load hash scan history"
          message={historyErrObj?.message}
          onRetry={() => refetchHistory()}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Hash Verifications</CardTitle>
            <CardDescription className="text-xs">Cached local SHA-256 / SHA-1 / MD5 checks</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs">
                    <th className="text-left py-2.5 px-4 font-medium">Digest</th>
                    <th className="text-left py-2.5 px-4 font-medium">Type</th>
                    <th className="text-left py-2.5 px-4 font-medium">File</th>
                    <th className="text-left py-2.5 px-4 font-medium">Verdict</th>
                    <th className="text-left py-2.5 px-4 font-medium">Family</th>
                    <th className="text-left py-2.5 px-4 font-medium">Checked</th>
                  </tr>
                </thead>
                <tbody>
                  {historyLoading ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs text-muted-foreground">
                        Loading history...
                      </td>
                    </tr>
                  ) : history && history.length > 0 ? (
                    history.map((row) => (
                      <tr key={row.id} className="border-b last:border-0 text-xs hover:bg-muted/30">
                        <td className="py-2.5 px-4 font-mono">
                          <div className="inline-flex items-center gap-1">
                            <span>{row.hash.slice(0, 20)}...</span>
                            <CopyButton value={row.hash} label="hash" />
                          </div>
                        </td>
                        <td className="py-2.5 px-4 uppercase font-mono">{row.hashType}</td>
                        <td className="py-2.5 px-4 text-muted-foreground">{row.fileName || "-"}</td>
                        <td className="py-2.5 px-4"><HashVerdictBadge verdict={row.verdict} /></td>
                        <td className="py-2.5 px-4">{row.family || "-"}</td>
                        <td className="py-2.5 px-4 text-muted-foreground whitespace-nowrap">
                          {new Date(row.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                        No file hashes checked yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
