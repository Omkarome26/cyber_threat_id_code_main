import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { LOGIN_PATH } from "@/const";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  LayoutDashboard,
  LogOut,
  PanelLeft,
  Shield,
  Bell,
  FileWarning,
  Bug,
  BarChart3,
  Users,
  Settings,
  Sun,
  Moon,
  Wrench,
  GlobeLock,
  FileKey2,
  MailWarning,
  Pause,
  Play,
} from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { AuthLayoutSkeleton } from "./AuthLayoutSkeleton";
import { ErrorBoundary } from "./ErrorBoundary";
import { CommandPalette } from "./CommandPalette";
import { LiveStreamProvider, useLiveStream, useSecondsAgo } from "./LiveStreamContext";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";

const SIDEBAR_WIDTH_KEY = "sidebar-width";
const THEME_STORAGE_KEY = "soc-theme";
const DEFAULT_WIDTH = 260;
const MIN_WIDTH = 200;
const MAX_WIDTH = 400;

function getMenuGroups(isAdmin: boolean) {
  const coreItems = [
    { icon: LayoutDashboard, label: "Dashboard", path: "/" },
    { icon: Shield, label: "Threats", path: "/threats" },
    { icon: Wrench, label: "Resolutions", path: "/resolutions" },
    { icon: Bell, label: "Alerts", path: "/alerts" },
    { icon: BarChart3, label: "Analytics", path: "/analytics" },
  ];

  const toolItems = [
    { icon: GlobeLock, label: "URL Scanner", path: "/url-scanner" },
    { icon: FileKey2, label: "Hash Checker", path: "/hash-checker" },
    { icon: MailWarning, label: "Email Analyzer", path: "/email-analyzer" },
  ];

  const opsItems = [
    { icon: FileWarning, label: "Report Issue", path: "/report-issue" },
    { icon: Bug, label: "Issues", path: "/issues" },
    ...(isAdmin ? [{ icon: Users, label: "Admin Panel", path: "/admin" }] : []),
    { icon: Settings, label: "Settings", path: "/settings" },
  ];

  return { coreItems, toolItems, opsItems };
}

export default function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });
  const { isLoading, user } = useAuth();

  useEffect(() => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, sidebarWidth.toString());
  }, [sidebarWidth]);

  if (isLoading) {
    return <AuthLayoutSkeleton />;
  }

  if (!user) {
    return (
      <div className="relative flex items-center justify-center min-h-screen bg-background soc-grid-overlay p-4">
        <div className="flex flex-col items-center gap-8 p-8 max-w-md w-full rounded-2xl border border-primary/20 bg-card/80 backdrop-blur-xl shadow-2xl animate-card-reveal">
          <div className="flex flex-col items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center">
              <Shield className="h-8 w-8 text-primary" />
            </div>
            <div className="flex flex-col items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-center">
                Cyber Threat Intelligence
              </h1>
              <p className="text-sm text-muted-foreground text-center max-w-sm">
                Sign in to access the SOC command center, threat monitoring, and security analytics.
              </p>
            </div>
          </div>
          <Button
            onClick={() => {
              window.location.href = LOGIN_PATH;
            }}
            size="lg"
            className="w-full shadow-lg hover:shadow-xl transition-all"
          >
            Sign in
          </Button>
        </div>
      </div>
    );
  }

  return (
    <LiveStreamProvider>
      <SidebarProvider
        style={
          {
            "--sidebar-width": `${sidebarWidth}px`,
          } as CSSProperties
        }
      >
        <AuthLayoutContent setSidebarWidth={setSidebarWidth}>
          {children}
        </AuthLayoutContent>
      </SidebarProvider>
    </LiveStreamProvider>
  );
}

function SecondsAgoPill() {
  const secondsAgo = useSecondsAgo();
  return (
    <span className="text-[10px] font-mono tabular-nums text-muted-foreground border-l border-border/60 pl-1.5 min-w-[3.25rem] text-right">
      {secondsAgo}s ago
    </span>
  );
}

type AuthLayoutContentProps = {
  children: ReactNode;
  setSidebarWidth: (width: number) => void;
};

function AuthLayoutContent({
  children,
  setSidebarWidth,
}: AuthLayoutContentProps) {
  const { user, logout, isAdmin, role } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === "collapsed";
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : true
  );
  const utils = trpc.useUtils();
  const { paused, togglePaused, sseConnected, setSseConnected, markUpdated } =
    useLiveStream();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem(THEME_STORAGE_KEY, "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem(THEME_STORAGE_KEY, "light");
    }
  };

  // Real-time SSE stream (/api/events) with automatic fallback polling
  useEffect(() => {
    if (paused) {
      setSseConnected(false);
      return;
    }

    const es = new EventSource("/api/events", { withCredentials: true });

    const refreshSocCaches = () => {
      markUpdated();
      void utils.alert.unread.invalidate();
      void utils.alert.list.invalidate();
      void utils.alert.stats.invalidate();
      void utils.threat.list.invalidate();
      void utils.threat.stats.invalidate();
      void utils.analytics.heuristicSummary.invalidate();
      void utils.analytics.detectionFeed.invalidate();
    };

    es.addEventListener("connected", () => {
      setSseConnected(true);
      markUpdated();
    });

    es.addEventListener("ping", () => {
      setSseConnected(true);
    });

    es.addEventListener("critical_alert", (ev) => {
      refreshSocCaches();
      try {
        const parsed = JSON.parse(ev.data) as {
          id?: string;
          payload?: { alertId?: number; title?: string; sourceIp?: string };
        };
        const alertId = parsed.payload?.alertId;
        if (alertId) seenCriticalIdsRef.current.add(alertId);
        toast.error(parsed.payload?.title || "Critical Threat Detected", {
          description: parsed.payload?.sourceIp
            ? `Source IP: ${parsed.payload.sourceIp}`
            : "Immediate triage recommended",
          action: {
            label: "View Alerts",
            onClick: () => navigateRef.current("/alerts"),
          },
        });
      } catch {
        // Ignore parse failures
      }
    });

    es.addEventListener("threat_ingested", () => {
      refreshSocCaches();
    });

    es.addEventListener("status_changed", () => {
      refreshSocCaches();
    });

    es.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [paused, utils, setSseConnected, markUpdated]);

  // Fallback polling when SSE is unavailable or paused=false
  const { data: unreadAlerts } = trpc.alert.unread.useQuery(undefined, {
    refetchInterval: paused ? false : sseConnected ? 30000 : 10000,
    refetchIntervalInBackground: false,
  });

  const unreadCount = unreadAlerts?.length ?? 0;
  const initializedRef = useRef(false);
  const seenCriticalIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (!unreadAlerts) return;
    markUpdated();
    const criticalAlerts = unreadAlerts.filter((a) => a.severity === "critical");

    if (!initializedRef.current) {
      for (const a of criticalAlerts) {
        seenCriticalIdsRef.current.add(a.id);
      }
      initializedRef.current = true;
      return;
    }

    for (const a of criticalAlerts) {
      if (!seenCriticalIdsRef.current.has(a.id)) {
        seenCriticalIdsRef.current.add(a.id);
        toast.error(a.title, {
          description: a.message,
          action: {
            label: "View Alerts",
            onClick: () => navigate("/alerts"),
          },
        });
      }
    }
  }, [unreadAlerts, navigate]);

  const { coreItems, toolItems, opsItems } = getMenuGroups(isAdmin || false);
  const allMenuItems = [...coreItems, ...toolItems, ...opsItems];
  const activeMenuItem = allMenuItems.find((item) => item.path === location.pathname);

  useEffect(() => {
    if (isCollapsed) {
      setIsResizing(false);
    }
  }, [isCollapsed]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      const sidebarLeft = sidebarRef.current?.getBoundingClientRect().left ?? 0;
      const newWidth = e.clientX - sidebarLeft;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
        setSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, setSidebarWidth]);

  return (
    <>
      <div className="relative" ref={sidebarRef}>
        <Sidebar collapsible="icon" className="border-r border-border/60">
          <SidebarHeader className="h-14 justify-center border-b border-border/40">
            <div className="flex items-center gap-3 px-2 transition-all w-full">
              <button
                type="button"
                onClick={toggleSidebar}
                className="h-8 w-8 flex items-center justify-center hover:bg-accent/20 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
                aria-label="Toggle navigation"
                title="Toggle sidebar"
              >
                <PanelLeft className="h-4 w-4 text-muted-foreground" />
              </button>
              {!isCollapsed ? (
                <div className="flex items-center gap-2 min-w-0">
                  <Shield className="h-5 w-5 text-primary shrink-0" />
                  <span className="font-semibold tracking-tight truncate text-sm">
                    CTI Command
                  </span>
                </div>
              ) : null}
            </div>
          </SidebarHeader>

          <SidebarContent className="gap-0 pt-2">
            <SidebarGroup className="py-1">
              <SidebarGroupContent>
                <SidebarMenu className="space-y-0.5">
                  {coreItems.map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                      <SidebarMenuItem key={item.path}>
                        <SidebarMenuButton
                          isActive={isActive}
                          onClick={() => navigate(item.path)}
                          tooltip={item.label}
                          className="h-9 transition-all font-normal"
                        >
                          <item.icon className={`h-4 w-4 ${isActive ? "text-primary" : ""}`} />
                          <span>{item.label}</span>
                          {item.label === "Alerts" && unreadCount > 0 && (
                            <Badge
                              variant="destructive"
                              className="ml-auto text-[10px] min-w-5 h-5 px-1.5 flex items-center justify-center tabular-nums"
                            >
                              {unreadCount > 99 ? "99+" : unreadCount}
                            </Badge>
                          )}
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup className="py-1">
              <SidebarGroupLabel className="text-[10px] uppercase tracking-wider text-muted-foreground/80">
                Threat Tools
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="space-y-0.5">
                  {toolItems.map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                      <SidebarMenuItem key={item.path}>
                        <SidebarMenuButton
                          isActive={isActive}
                          onClick={() => navigate(item.path)}
                          tooltip={item.label}
                          className="h-9 transition-all font-normal"
                        >
                          <item.icon className={`h-4 w-4 ${isActive ? "text-primary" : ""}`} />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup className="py-1">
              <SidebarGroupLabel className="text-[10px] uppercase tracking-wider text-muted-foreground/80">
                Operations
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="space-y-0.5">
                  {opsItems.map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                      <SidebarMenuItem key={item.path}>
                        <SidebarMenuButton
                          isActive={isActive}
                          onClick={() => navigate(item.path)}
                          tooltip={item.label}
                          className="h-9 transition-all font-normal"
                        >
                          <item.icon className={`h-4 w-4 ${isActive ? "text-primary" : ""}`} />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter className="p-3 border-t border-border/40">
            <div className="px-2 py-1 mb-1">
              {!isCollapsed && (
                <div className="flex items-center gap-2">
                  <Badge
                    variant={isAdmin ? "default" : "secondary"}
                    className="text-[10px] capitalize"
                  >
                    {role}
                  </Badge>
                </div>
              )}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-3 rounded-lg px-1 py-1 hover:bg-accent/15 transition-colors w-full text-left group-data-[collapsible=icon]:justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Avatar className="h-9 w-9 border border-primary/30 shrink-0">
                    <AvatarFallback className="text-xs font-medium bg-primary/10 text-primary">
                      {user?.name?.charAt(0).toUpperCase() || "U"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
                    <p className="text-sm font-medium truncate leading-none">
                      {user?.name || "User"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate mt-1.5">
                      {user?.email || "-"}
                    </p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  onClick={logout}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarFooter>
        </Sidebar>
        <div
          className={`absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/30 transition-colors ${isCollapsed ? "hidden" : ""}`}
          onMouseDown={() => {
            if (isCollapsed) return;
            setIsResizing(true);
          }}
          style={{ zIndex: 50 }}
        />
      </div>

      <SidebarInset className="min-w-0 flex-1 h-screen overflow-y-auto soc-grid-overlay">
        <header className="flex h-14 items-center justify-between border-b border-border/60 bg-background/90 px-4 sm:px-6 backdrop-blur-md sticky top-0 z-40 shrink-0">
          <div className="flex items-center gap-3">
            {isMobile && (
              <button
                type="button"
                onClick={toggleSidebar}
                className="h-8 w-8 flex items-center justify-center hover:bg-accent/20 rounded-lg transition-colors"
                aria-label="Toggle navigation"
              >
                <PanelLeft className="h-4 w-4 text-muted-foreground" />
              </button>
            )}
            <h1 className="text-base sm:text-lg font-semibold tracking-tight">
              {activeMenuItem?.label ?? "Dashboard"}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <CommandPalette isDark={isDark} onToggleTheme={toggleTheme} />

            <button
              type="button"
              onClick={togglePaused}
              className={`hidden sm:flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                paused
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-400"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
              }`}
              title={
                paused
                  ? "Live stream paused — click to resume"
                  : sseConnected
                  ? "SSE live stream active — click to pause"
                  : "Polling fallback active — click to pause"
              }
            >
              {!paused && (
                <span className="relative flex h-2 w-2">
                  <span className="live-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
              )}
              {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              <span className="font-mono uppercase tracking-wider text-[10px]">
                {paused ? "Paused" : sseConnected ? "SSE Live" : "Polling"}
              </span>
              <SecondsAgoPill />
            </button>

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title={isDark ? "Switch to light mode" : "Switch to dark SOC mode"}
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" />
              )}
            </Button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6">
          <ErrorBoundary>
            <div key={location.pathname} className="animate-page-enter space-y-6">
              {children}
            </div>
          </ErrorBoundary>
        </main>
      </SidebarInset>
    </>
  );
}
