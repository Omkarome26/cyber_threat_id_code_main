import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  LayoutDashboard,
  Shield,
  Wrench,
  Bell,
  BarChart3,
  Bug,
  FileWarning,
  Users,
  Settings,
  Sun,
  Moon,
  Flame,
  Search,
  GlobeLock,
  FileKey2,
  MailWarning,
} from "lucide-react";

export function CommandPalette({
  isDark,
  onToggleTheme,
}: {
  isDark: boolean;
  onToggleTheme: () => void;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const utils = trpc.useUtils();

  const { data: threats } = trpc.threat.list.useQuery({}, { enabled: open });

  const simulateIncident = trpc.admin.simulateIncident.useMutation({
    onSuccess: ({ threat }) => {
      utils.threat.list.invalidate();
      utils.threat.stats.invalidate();
      utils.alert.list.invalidate();
      utils.alert.unread.invalidate();
      utils.alert.stats.invalidate();
      utils.admin.dashboardStats.invalidate();
      toast.warning(`Simulated incident: ${threat.title}`);
    },
    onError: (err) => toast.error(err.message),
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const runAction = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden md:flex items-center gap-2 rounded-lg border border-border/70 bg-muted/40 hover:bg-muted/70 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors"
      >
        <Search className="h-3.5 w-3.5" />
        <span>Search threats, IPs, MITRE...</span>
        <kbd className="ml-2 rounded border bg-background px-1.5 py-0.5 font-mono text-[10px] text-foreground">
          Ctrl+K
        </kbd>
      </button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="SOC Command Palette"
        description="Search threats by IP, title, or MITRE ID, navigate pages, or execute SOC actions"
      >
        <CommandInput placeholder="Type threat title, IP (e.g. 185.220), MITRE ID (T1486), or command..." />
        <CommandList>
          <CommandEmpty>No matching threats or commands found.</CommandEmpty>

          {threats && threats.length > 0 && (
            <CommandGroup heading="Threats (Title / IP / MITRE)">
              {threats.slice(0, 12).map((t) => (
                <CommandItem
                  key={t.id}
                  value={`${t.title} ${t.sourceIp ?? ""} ${t.targetIp ?? ""} ${t.mitreTechnique ?? ""} ${t.mitreTactic ?? ""}`}
                  onSelect={() => runAction(() => navigate(`/threats?id=${t.id}`))}
                >
                  <Shield className="mr-2 h-4 w-4 text-primary shrink-0" />
                  <div className="flex-1 min-w-0">
                    <span className="truncate block text-xs font-medium">{t.title}</span>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {t.sourceIp || "-"} {t.mitreTechnique ? `• ${t.mitreTechnique}` : ""}
                    </span>
                  </div>
                  <Badge
                    variant={t.severity === "critical" ? "destructive" : "outline"}
                    className="ml-2 text-[10px] capitalize"
                  >
                    {t.severity}
                  </Badge>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          <CommandSeparator />

          <CommandGroup heading="Navigation">
            <CommandItem onSelect={() => runAction(() => navigate("/"))}>
              <LayoutDashboard className="mr-2 h-4 w-4" />
              <span>Dashboard</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate("/threats"))}>
              <Shield className="mr-2 h-4 w-4" />
              <span>Threats Workbench</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate("/resolutions"))}>
              <Wrench className="mr-2 h-4 w-4" />
              <span>Resolutions &amp; Playbooks</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate("/url-scanner"))}>
              <GlobeLock className="mr-2 h-4 w-4" />
              <span>Website / URL Threat Scanner</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate("/hash-checker"))}>
              <FileKey2 className="mr-2 h-4 w-4" />
              <span>Zero-Upload File Hash Checker</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate("/email-analyzer"))}>
              <MailWarning className="mr-2 h-4 w-4" />
              <span>Email Header Phishing Analyzer</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate("/alerts"))}>
              <Bell className="mr-2 h-4 w-4" />
              <span>Alerts Stream</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate("/analytics"))}>
              <BarChart3 className="mr-2 h-4 w-4" />
              <span>Heuristic Analytics</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate("/issues"))}>
              <Bug className="mr-2 h-4 w-4" />
              <span>Issues</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate("/report-issue"))}>
              <FileWarning className="mr-2 h-4 w-4" />
              <span>Report Issue</span>
            </CommandItem>
            {isAdmin && (
              <CommandItem onSelect={() => runAction(() => navigate("/admin"))}>
                <Users className="mr-2 h-4 w-4" />
                <span>Admin Panel</span>
              </CommandItem>
            )}
            <CommandItem onSelect={() => runAction(() => navigate("/settings"))}>
              <Settings className="mr-2 h-4 w-4" />
              <span>Settings, 2FA &amp; Webhooks</span>
            </CommandItem>
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup heading="Quick Actions">
            <CommandItem onSelect={() => runAction(onToggleTheme)}>
              {isDark ? (
                <Sun className="mr-2 h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="mr-2 h-4 w-4" />
              )}
              <span>{isDark ? "Switch to Light Mode" : "Switch to Dark SOC Mode"}</span>
              <CommandShortcut>Theme</CommandShortcut>
            </CommandItem>
            {isAdmin && (
              <CommandItem onSelect={() => runAction(() => simulateIncident.mutate())}>
                <Flame className="mr-2 h-4 w-4 text-rose-500" />
                <span>Simulate Critical SOC Incident</span>
                <CommandShortcut>Admin</CommandShortcut>
              </CommandItem>
            )}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
