import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  Shield,
  User,
  Mail,
  Crown,
  Clock,
  Fingerprint,
  Webhook,
  Send,
} from "lucide-react";

export default function Settings() {
  const { user, isAdmin } = useAuth();
  const [webhookInput, setWebhookInput] = useState("");

  const { data: webhookConfig } = trpc.admin.getWebhookConfig.useQuery(undefined, {
    enabled: isAdmin,
  });

  useEffect(() => {
    if (webhookConfig?.webhookUrl !== undefined) {
      setWebhookInput(webhookConfig.webhookUrl);
    }
  }, [webhookConfig]);

  const saveWebhook = trpc.admin.saveWebhookConfig.useMutation({
    onSuccess: () => toast.success("Webhook configuration saved"),
    onError: (err) => toast.error(err.message),
  });

  const testWebhook = trpc.admin.testWebhook.useMutation({
    onSuccess: () => toast.success("Test notification delivered to webhook"),
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Settings</h2>
        <p className="text-muted-foreground text-sm mt-1">
          View your account information and system details
        </p>
      </div>

      {/* Profile Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5 text-primary" />
            Profile Information
          </CardTitle>
          <CardDescription>Your account details and role</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16 border-2 border-primary/20">
              <AvatarFallback className="text-lg font-medium bg-primary/10 text-primary">
                {user?.name?.charAt(0).toUpperCase() || "U"}
              </AvatarFallback>
            </Avatar>
            <div>
              <h3 className="text-lg font-semibold">{user?.name || "User"}</h3>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant={isAdmin ? "default" : "secondary"} className="text-xs">
                  {isAdmin ? (
                    <>
                      <Crown className="h-3 w-3 mr-1" />
                      Administrator
                    </>
                  ) : (
                    "Standard User"
                  )}
                </Badge>
              </div>
            </div>
          </div>

          <Separator />

          <div className="space-y-4">
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <Fingerprint className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">User ID</span>
              </div>
              <span className="text-sm font-mono">{user?.id}</span>
            </div>
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Email</span>
              </div>
              <span className="text-sm">{user?.email || "-"}</span>
            </div>
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Last Sign In</span>
              </div>
              <span className="text-sm">
                {user?.lastSignInAt
                  ? new Date(user.lastSignInAt).toLocaleString()
                  : "Never"}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <Shield className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Role</span>
              </div>
              <Badge variant={isAdmin ? "default" : "outline"} className="text-xs capitalize">
                {user?.role}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Permissions Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Your Permissions
          </CardTitle>
          <CardDescription>
            What you can do based on your role
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[
              { label: "View Dashboard", allowed: true, description: "Access the main dashboard and KPIs" },
              { label: "View Threats", allowed: true, description: "Browse and search all threat records" },
              { label: "Report Threats", allowed: true, description: "Submit new threat reports" },
              { label: "View Alerts", allowed: true, description: "Access security alerts and notifications" },
              { label: "View Analytics", allowed: true, description: "Access heuristic analytics and detection feeds" },
              { label: "Report Issues", allowed: true, description: "Submit bug reports and feedback" },
              { label: "View Own Issues", allowed: true, description: "Track your reported issues" },
              { label: "Manage All Issues", allowed: isAdmin, description: "View and manage all user issues" },
              { label: "Edit Threats", allowed: isAdmin, description: "Modify and delete threat records" },
              { label: "Manage Users", allowed: isAdmin, description: "Promote/demote user roles" },
              { label: "Access Admin Panel", allowed: isAdmin, description: "Full administrative access" },
            ].map((perm) => (
              <div
                key={perm.label}
                className={`flex items-center justify-between py-2 px-3 rounded-lg ${
                  perm.allowed ? "bg-emerald-50/50 dark:bg-emerald-950/10" : "bg-muted/30"
                }`}
              >
                <div>
                  <p className={`text-sm ${perm.allowed ? "font-medium" : "text-muted-foreground"}`}>
                    {perm.label}
                  </p>
                  <p className="text-xs text-muted-foreground">{perm.description}</p>
                </div>
                <Badge
                  variant={perm.allowed ? "outline" : "secondary"}
                  className={`text-[10px] ${
                    perm.allowed
                      ? "border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/20"
                      : ""
                  }`}
                >
                  {perm.allowed ? "Allowed" : "Restricted"}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Webhook className="h-5 w-5 text-primary" />
              Slack / Discord Critical Alert Webhook
            </CardTitle>
            <CardDescription>
              Dispatch real-time notifications to Slack or Discord whenever a critical threat is ingested or reported
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="webhook-url" className="text-xs">
                WEBHOOK_URL
              </Label>
              <Input
                id="webhook-url"
                type="url"
                placeholder="https://hooks.slack.com/services/... or https://discord.com/api/webhooks/..."
                value={webhookInput}
                onChange={(e) => setWebhookInput(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={saveWebhook.isPending}
                onClick={() => saveWebhook.mutate({ webhookUrl: webhookInput })}
              >
                {saveWebhook.isPending ? "Saving..." : "Save Webhook"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={testWebhook.isPending || !webhookInput.trim()}
                onClick={() => testWebhook.mutate()}
              >
                <Send className="h-3.5 w-3.5 mr-1.5" />
                {testWebhook.isPending ? "Sending..." : "Send Test Alert"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
