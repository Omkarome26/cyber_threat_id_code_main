import { trpc } from "@/providers/trpc";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Brain,
  Target,
  TrendingUp,
  Zap,
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from "lucide-react";

function ConfidenceBar({ value, label }: { value: number; label: string }) {
  const color = value > 0.9 ? "bg-red-500" : value > 0.7 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-medium">{(value * 100).toFixed(0)}%</span>
      </div>
      <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${value * 100}%` }} />
      </div>
    </div>
  );
}

function MlMetricCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: string;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-lg border bg-card">
      <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${color}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-lg font-bold">{value}</p>
      </div>
    </div>
  );
}

export default function Analytics() {
  const { data: mlData, isLoading: mlLoading } = trpc.analytics.mlPredictions.useQuery();
  const { data: detectionFeed } = trpc.analytics.detectionFeed.useQuery();
  const { data: overview } = trpc.analytics.overview.useQuery();

  if (mlLoading) {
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">AI Threat Analytics</h2>
        <p className="text-muted-foreground text-sm mt-1">
          Machine learning model performance and threat detection insights
        </p>
      </div>

      {/* Model Performance */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MlMetricCard
          label="Model Accuracy"
          value={`${((mlData?.accuracy || 0) * 100).toFixed(1)}%`}
          icon={Target}
          color="bg-primary/10 text-primary"
        />
        <MlMetricCard
          label="Precision"
          value={`${((mlData?.precision || 0) * 100).toFixed(1)}%`}
          icon={Brain}
          color="bg-blue-50 text-blue-600 dark:bg-blue-950/20"
        />
        <MlMetricCard
          label="Recall"
          value={`${((mlData?.recall || 0) * 100).toFixed(1)}%`}
          icon={TrendingUp}
          color="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20"
        />
        <MlMetricCard
          label="F1 Score"
          value={`${((mlData?.f1Score || 0) * 100).toFixed(1)}%`}
          icon={Zap}
          color="bg-amber-50 text-amber-600 dark:bg-amber-950/20"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Prediction Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Brain className="h-4 w-4 text-primary" />
              ML Prediction Distribution
            </CardTitle>
            <CardDescription>
              Model: {mlData?.modelVersion} | Last trained: {mlData?.lastTrainingDate ? new Date(mlData.lastTrainingDate).toLocaleDateString() : "N/A"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {overview && (
              <>
                <ConfidenceBar
                  value={overview.total > 0 ? overview.malicious / overview.total : 0}
                  label={`Malicious (${overview.malicious})`}
                />
                <ConfidenceBar
                  value={overview.total > 0 ? overview.suspicious / overview.total : 0}
                  label={`Suspicious (${overview.suspicious})`}
                />
                <ConfidenceBar
                  value={overview.total > 0 ? (overview.total - overview.malicious - overview.suspicious) / overview.total : 0}
                  label={`Benign (${overview.total - overview.malicious - overview.suspicious})`}
                />
              </>
            )}
            <Separator />
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Severity Breakdown</p>
              {overview?.severityDistribution && (
                <div className="grid grid-cols-4 gap-2 text-center">
                  {Object.entries(overview.severityDistribution).map(([key, val]) => (
                    <div key={key} className="p-2 rounded-lg bg-muted/50">
                      <p className="text-lg font-bold">{val as number}</p>
                      <p className="text-[10px] text-muted-foreground capitalize">{key}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Type Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              Threat Type Distribution
            </CardTitle>
            <CardDescription>
              Breakdown of detected threats by category
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {mlData?.typeDistribution &&
              Object.entries(mlData.typeDistribution)
                .sort(([, a], [, b]) => (b as number) - (a as number))
                .map(([type, count]) => (
                  <ConfidenceBar
                    key={type}
                    value={mlData.totalAnalyzed > 0 ? (count as number) / mlData.totalAnalyzed : 0}
                    label={`${type.replace(/_/g, " ")} (${count})`}
                  />
                ))}
          </CardContent>
        </Card>
      </div>

      {/* Real-time Detection Feed */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-amber-500" />
            Real-Time Detection Feed
          </CardTitle>
          <CardDescription>
            Recent ML-based threat detections with confidence scores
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
                  <th className="text-left py-3 px-4 font-medium">Severity</th>
                  <th className="text-left py-3 px-4 font-medium">Prediction</th>
                  <th className="text-left py-3 px-4 font-medium">Confidence</th>
                  <th className="text-left py-3 px-4 font-medium">Time</th>
                </tr>
              </thead>
              <tbody>
                {detectionFeed && detectionFeed.length > 0 ? (
                  detectionFeed.map((det) => (
                    <tr key={det.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-medium">{det.label}</td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {det.type.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{det.sourceIp}</td>
                      <td className="py-3 px-4 font-mono text-xs">{det.targetIp}</td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={det.severity === "critical" ? "destructive" : det.severity === "high" ? "default" : "secondary"}
                          className="text-[10px] capitalize"
                        >
                          {det.severity}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <span className="flex items-center gap-1.5">
                          {det.prediction === "malicious" ? (
                            <XCircle className="h-3.5 w-3.5 text-red-500" />
                          ) : det.prediction === "suspicious" ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          )}
                          <span className="capitalize text-xs">{det.prediction}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-12 bg-muted rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                det.confidence > 0.9 ? "bg-red-500" : det.confidence > 0.7 ? "bg-amber-500" : "bg-emerald-500"
                              }`}
                              style={{ width: `${det.confidence * 100}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {Math.round(det.confidence * 100)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground">
                        {new Date(det.timestamp).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-muted-foreground">
                      No detection feed available.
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
