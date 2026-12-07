import { useState } from "react";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Bug, Filter, MessageSquare } from "lucide-react";

const statusColors: Record<string, string> = {
  open: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20",
  in_progress: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20",
  resolved: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20",
  closed: "bg-gray-50 text-gray-700 border-gray-200 dark:bg-gray-950/20",
};

const priorityColors: Record<string, string> = {
  urgent: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20",
  high: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/20",
  medium: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20",
  low: "bg-gray-50 text-gray-700 border-gray-200 dark:bg-gray-950/20",
};

export default function Issues() {
  const { isAdmin } = useAuth();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedIssue, setSelectedIssue] = useState<any>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const utils = trpc.useUtils();
  const { data: issues, isLoading } = trpc.issue.list.useQuery(
    statusFilter !== "all" ? { status: statusFilter } : {}
  );

  const updateIssue = trpc.issue.update.useMutation({
    onSuccess: () => {
      utils.issue.list.invalidate();
      utils.issue.stats.invalidate();
      setDetailOpen(false);
    },
  });

  const handleViewDetail = (issue: any) => {
    setSelectedIssue(issue);
    setDetailOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {isAdmin ? "All Reported Issues" : "My Reported Issues"}
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            {isAdmin
              ? "Review and manage all user-reported issues"
              : "Track the status of your reported issues"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[140px]">
              <Filter className="h-4 w-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left py-3 px-4 font-medium">ID</th>
                  <th className="text-left py-3 px-4 font-medium">Title</th>
                  <th className="text-left py-3 px-4 font-medium">Type</th>
                  <th className="text-left py-3 px-4 font-medium">Priority</th>
                  <th className="text-left py-3 px-4 font-medium">Status</th>
                  {isAdmin && <th className="text-left py-3 px-4 font-medium">Reporter</th>}
                  <th className="text-left py-3 px-4 font-medium">Date</th>
                  <th className="text-left py-3 px-4 font-medium w-24">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="border-b">
                      <td colSpan={isAdmin ? 8 : 7} className="py-4 px-4">
                        <div className="h-4 bg-muted rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : issues && issues.length > 0 ? (
                  issues.map((issue) => (
                    <tr
                      key={issue.id}
                      className="border-b last:border-0 hover:bg-muted/30 transition-colors cursor-pointer"
                      onClick={() => handleViewDetail(issue)}
                    >
                      <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                        #{issue.id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium max-w-[250px] truncate">{issue.title}</div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {issue.issueType.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className={`text-[10px] capitalize ${priorityColors[issue.priority]}`}>
                          {issue.priority}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className={`text-[10px] capitalize ${statusColors[issue.status]}`}>
                          {issue.status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-xs text-muted-foreground">
                          #{issue.reportedBy}
                        </td>
                      )}
                      <td className="py-3 px-4 text-xs text-muted-foreground">
                        {issue.createdAt ? new Date(issue.createdAt).toLocaleDateString() : "-"}
                      </td>
                      <td className="py-3 px-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleViewDetail(issue);
                          }}
                        >
                          <MessageSquare className="h-3.5 w-3.5 mr-1" />
                          View
                        </Button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center">
                      <Bug className="h-8 w-8 mx-auto mb-3 text-muted-foreground opacity-40" />
                      <p className="text-muted-foreground">
                        {isAdmin ? "No issues reported yet." : "You haven't reported any issues yet."}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {isAdmin
                          ? "Issues will appear here when users submit them."
                          : 'Use "Report Issue" to submit your first report.'}
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Issue Details</DialogTitle>
          </DialogHeader>
          {selectedIssue && (
            <div className="space-y-4 pt-2">
              <div>
                <h4 className="font-semibold text-sm">{selectedIssue.title}</h4>
                <p className="text-sm text-muted-foreground mt-1">{selectedIssue.description}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className="capitalize">
                  {selectedIssue.issueType.replace(/_/g, " ")}
                </Badge>
                <Badge variant="outline" className={`capitalize ${priorityColors[selectedIssue.priority]}`}>
                  {selectedIssue.priority}
                </Badge>
                <Badge variant="outline" className={`capitalize ${statusColors[selectedIssue.status]}`}>
                  {selectedIssue.status.replace(/_/g, " ")}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                <p>Reported: {selectedIssue.createdAt ? new Date(selectedIssue.createdAt).toLocaleString() : "-"}</p>
                {selectedIssue.resolution && (
                  <div className="mt-2 p-3 bg-muted rounded-md">
                    <p className="font-medium mb-1">Resolution:</p>
                    <p>{selectedIssue.resolution}</p>
                  </div>
                )}
              </div>
              {isAdmin && selectedIssue.status !== "resolved" && selectedIssue.status !== "closed" && (
                <div className="flex gap-2 pt-2">
                  {selectedIssue.status === "open" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateIssue.mutate({ id: selectedIssue.id, status: "in_progress" })
                      }
                    >
                      Mark In Progress
                    </Button>
                  )}
                  <Button
                    size="sm"
                    onClick={() =>
                      updateIssue.mutate({
                        id: selectedIssue.id,
                        status: "resolved",
                        resolution: "Issue reviewed and resolved by admin.",
                      })
                    }
                  >
                    Resolve
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
