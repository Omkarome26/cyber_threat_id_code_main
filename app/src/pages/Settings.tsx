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
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { CopyButton } from "@/components/CopyButton";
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
  KeyRound,
  ShieldCheck,
} from "lucide-react";

export default function Settings() {
  const { user, isAdmin, isResponder, role, refresh } = useAuth();
  const [webhookInput, setWebhookInput] = useState("");

  const [totpSetup, setTotpSetup] = useState<{
    secret: string;
    otpAuthUri: string;
    qrSvg: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [disableCode, setDisableCode] = useState("");

  const { data: webhookConfig } = trpc.admin.getWebhookConfig.useQuery(undefined, {
    enabled: isAdmin,
  });

  useEffect(() => {
    if (webhookConfig?.webhookUrl !== undefined) {
      setWebhookInput(webhookConfig.webhookUrl);
    }
  }, [webhookConfig]);

  const setupTotpMutation = trpc.auth.setupTotp.useMutation({
    onSuccess: (res) => {
      setTotpSetup(res);
      setTotpCode("");
      toast.info("Scan the QR code in your authenticator app and enter the 6-digit code.");
    },
    onError: (err) => toast.error(err.message),
  });

  const confirmTotpMutation = trpc.auth.confirmTotp.useMutation({
    onSuccess: () => {
      setTotpSetup(null);
      setTotpCode("");
      void refresh();
      toast.success("Two-factor authentication (TOTP) enabled");
    },
    onError: (err) => toast.error(err.message),
  });

  const disableTotpMutation = trpc.auth.disableTotp.useMutation({
    onSuccess: () => {
      setDisableCode("");
      void refresh();
      toast.success("Two-factor authentication disabled");
    },
    onError: (err) => toast.error(err.message),
  });

  const saveWebhook = trpc.admin.saveWebhookConfig.useMutation({
    onSuccess: () => toast.success("Webhook configuration saved"),
    onError: (err) => toast.error(err.message),
  });

  const testWebhook = trpc.admin.testWebhook.useMutation({
    onSuccess: () => toast.success("Test notification delivered to webhook"),
    onError: (err) => toast.error(err.message),
  });

  const roleDisplay =
    role === "admin"
      ? "Administrator (Tier-3)"
      : role === "responder"
      ? "Responder (Tier-2)"
      : "Analyst (Tier-1)";

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Settings &amp; Security</h2>
        <p className="text-muted-foreground text-sm mt-1">
          Manage your account profile, TOTP two-factor authentication, and SOC integrations
        </p>
      </div>

      {/* Profile Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5 text-primary" />
            Profile Information
          </CardTitle>
          <CardDescription>Your account details and SOC RBAC tier</CardDescription>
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
                  {isAdmin && <Crown className="h-3 w-3 mr-1" />}
                  {roleDisplay}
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

      {/* TOTP Two-Factor Authentication Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Two-Factor Authentication (TOTP)
            </span>
            <Badge
              variant={user?.totpEnabled ? "outline" : "secondary"}
              className={
                user?.totpEnabled
                  ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10"
                  : ""
              }
            >
              {user?.totpEnabled ? "Enabled" : "Disabled"}
            </Badge>
          </CardTitle>
          <CardDescription>
            Protect username/password sign-in with an RFC-6238 6-digit authenticator code
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {user?.totpEnabled ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-emerald-400">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>TOTP 2FA is active on your account.</span>
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Enter current 6-digit code to disable 2FA</Label>
                <div className="flex flex-wrap items-center gap-3">
                  <InputOTP maxLength={6} value={disableCode} onChange={setDisableCode}>
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={disableTotpMutation.isPending || disableCode.length !== 6}
                    onClick={() => disableTotpMutation.mutate({ code: disableCode })}
                  >
                    {disableTotpMutation.isPending ? "Disabling..." : "Disable 2FA"}
                  </Button>
                </div>
              </div>
            </div>
          ) : totpSetup ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 items-center rounded-lg border p-4 bg-muted/25">
                <div
                  className="h-36 w-36 rounded-lg overflow-hidden border bg-white p-1.5 shrink-0"
                  dangerouslySetInnerHTML={{ __html: totpSetup.qrSvg }}
                />
                <div className="space-y-2 text-xs min-w-0">
                  <p className="font-semibold">1. Scan with Authenticator App</p>
                  <p className="text-muted-foreground">
                    Use Google Authenticator, Authy, or 1Password to scan this QR code, or enter the Base32 secret manually:
                  </p>
                  <div className="flex items-center gap-1.5 font-mono text-[11px] rounded border bg-background/80 px-2.5 py-1.5">
                    <span className="truncate">{totpSetup.secret}</span>
                    <CopyButton value={totpSetup.secret} label="TOTP secret" />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">2. Enter 6-digit code to activate 2FA</Label>
                <div className="flex flex-wrap items-center gap-3">
                  <InputOTP maxLength={6} value={totpCode} onChange={setTotpCode}>
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                  <Button
                    size="sm"
                    disabled={confirmTotpMutation.isPending || totpCode.length !== 6}
                    onClick={() => confirmTotpMutation.mutate({ code: totpCode })}
                  >
                    {confirmTotpMutation.isPending ? "Verifying..." : "Verify & Enable"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setTotpSetup(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <Button
              size="sm"
              disabled={setupTotpMutation.isPending}
              onClick={() => setupTotpMutation.mutate()}
            >
              <KeyRound className="h-4 w-4 mr-2" />
              {setupTotpMutation.isPending ? "Generating Secret..." : "Enable TOTP 2FA"}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Tiered SOC Permissions Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            SOC Tier Permissions
          </CardTitle>
          <CardDescription>
            Capabilities granted to your role ({roleDisplay})
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[
              { label: "View Telemetry, KEV Feed & Alerts", allowed: true, description: "Analyst (Tier-1): Monitor dashboards and alerts" },
              { label: "Run URL, Hash & Email Scanners", allowed: true, description: "Analyst (Tier-1): Execute threat verification tools" },
              { label: "Report Threats & Issues", allowed: true, description: "Analyst (Tier-1): Escalate findings to the queue" },
              { label: "Update Threat Status & Complete Playbooks", allowed: isResponder, description: "Responder (Tier-2): Contain, mitigate, and resolve threats" },
              { label: "Resolve User Issues", allowed: isResponder, description: "Responder (Tier-2): Triage and close reported issues" },
              { label: "Delete Records & Simulate Incidents", allowed: isAdmin, description: "Admin (Tier-3): Full destructive & simulator controls" },
              { label: "Manage User Roles, API Keys & Webhooks", allowed: isAdmin, description: "Admin (Tier-3): Governance and collector key lifecycle" },
            ].map((perm) => (
              <div
                key={perm.label}
                className={`flex items-center justify-between py-2 px-3 rounded-lg ${
                  perm.allowed ? "bg-emerald-500/10" : "bg-muted/30"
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
                      ? "border-emerald-500/30 text-emerald-500 bg-emerald-500/10"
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
