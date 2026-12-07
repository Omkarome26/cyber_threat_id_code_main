import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { trpc } from "@/providers/trpc";
import { Shield, Lock, Sparkles, Terminal, KeyRound } from "lucide-react";

function getOAuthUrl() {
  const authUrl = import.meta.env.VITE_AUTH_URL;
  const appID = import.meta.env.VITE_APP_ID;
  const redirectUri = `${window.location.origin}/api/oauth/callback`;
  const state = btoa(redirectUri);

  const url = new URL(`${authUrl}/api/oauth/authorize`);
  url.searchParams.set("client_id", appID);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "profile");
  url.searchParams.set("state", state);

  return url.toString();
}

function ParticleNetworkCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const particleCount = Math.min(72, Math.max(28, Math.floor((width * height) / 22000)));
    const particles = Array.from({ length: particleCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.45,
      radius: 1.4 + Math.random() * 1.6,
      isAccent: i % 4 === 0,
    }));

    let rafId = 0;
    let paused = document.hidden;

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reducedMotion && !paused) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > width) p.vx *= -1;
          if (p.y < 0 || p.y > height) p.vy *= -1;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.isAccent ? "rgba(139, 92, 246, 0.75)" : "rgba(34, 211, 238, 0.75)";
        ctx.fill();

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 135) {
            const alpha = (1 - dist / 135) * 0.24;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = p.isAccent || q.isAccent
              ? `rgba(139, 92, 246, ${alpha})`
              : `rgba(34, 211, 238, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
    };

    const loop = () => {
      if (paused || reducedMotion) return;
      drawFrame();
      rafId = requestAnimationFrame(loop);
    };

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      drawFrame();
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (paused) {
        cancelAnimationFrame(rafId);
      } else if (!reducedMotion) {
        loop();
      }
    };

    window.addEventListener("resize", handleResize);
    document.addEventListener("visibilitychange", handleVisibility);

    drawFrame();
    if (!reducedMotion && !paused) {
      loop();
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0"
      aria-hidden="true"
    />
  );
}

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data: capabilities } = trpc.auth.capabilities.useQuery();

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: () => {
      window.location.href = "/";
    },
    onError: (err) => {
      setError(err.message || "Invalid username or password");
    },
  });

  const demoMutation = trpc.auth.demoLogin.useMutation({
    onSuccess: () => {
      window.location.href = "/";
    },
    onError: (err) => {
      setError(err.message || "Demo login failed");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    loginMutation.mutate({ username, password });
  };

  const oauthEnabled = capabilities?.oauthEnabled ?? false;
  const demoLoginEnabled = capabilities?.demoLoginEnabled ?? false;

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-background p-4">
      {/* Animated Mesh Gradient */}
      <div className="fixed inset-0 pointer-events-none soc-mesh-bg" aria-hidden="true">
        <div className="absolute -top-32 -left-32 h-[480px] w-[480px] rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-[520px] w-[520px] rounded-full bg-violet-500/15 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[380px] w-[380px] rounded-full bg-sky-500/10 blur-3xl" />
      </div>

      {/* Subtle Cyber Grid */}
      <div className="fixed inset-0 pointer-events-none soc-grid-overlay" aria-hidden="true" />

      {/* Floating Geometric Shapes */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div className="soc-float absolute top-[14%] left-[12%] h-14 w-14 rounded-xl border border-cyan-400/20 bg-cyan-500/5 rotate-12" />
        <div
          className="soc-float absolute bottom-[18%] left-[18%] h-10 w-10 rounded-full border border-violet-400/25 bg-violet-500/5"
          style={{ animationDelay: "2s" }}
        />
        <div
          className="soc-float absolute top-[20%] right-[14%] h-16 w-16 rounded-2xl border border-violet-400/20 bg-violet-500/5 -rotate-12"
          style={{ animationDelay: "3.5s" }}
        />
        <div
          className="soc-float absolute bottom-[14%] right-[18%] h-12 w-12 rotate-45 border border-cyan-400/20 bg-cyan-500/5"
          style={{ animationDelay: "1.2s" }}
        />
      </div>

      {/* Interactive Canvas Particle Network */}
      <ParticleNetworkCanvas />

      {/* Glassmorphic Auth Card */}
      <Card className="relative z-10 w-full max-w-md border-primary/25 bg-card/75 backdrop-blur-xl shadow-2xl animate-card-reveal">
        <CardHeader className="text-center space-y-3 pb-4">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 border border-primary/30 flex items-center justify-center shadow-inner">
            <Shield className="h-7 w-7 text-primary" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2">
              <Badge variant="outline" className="text-[10px] border-primary/30 text-primary font-mono uppercase tracking-wider">
                SOC Command Center
              </Badge>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">
              Cyber Threat Intelligence
            </CardTitle>
            <CardDescription className="text-xs">
              Authenticate to access real-time threat monitoring, heuristic analysis, and incident alerts
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {oauthEnabled && (
            <Button
              className="w-full shadow-lg shadow-primary/20"
              size="lg"
              onClick={() => {
                window.location.href = getOAuthUrl();
              }}
            >
              <KeyRound className="h-4 w-4 mr-2" />
              Sign In with Kimi OAuth
            </Button>
          )}

          {oauthEnabled && demoLoginEnabled && (
            <div className="relative flex items-center py-1">
              <Separator className="flex-1" />
              <span className="px-3 text-[10px] uppercase tracking-wider text-muted-foreground font-mono">
                or local demo
              </span>
              <Separator className="flex-1" />
            </div>
          )}

          {demoLoginEnabled && (
            <div className="space-y-4">
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="username" className="text-xs">
                    Username
                  </Label>
                  <Input
                    id="username"
                    type="text"
                    placeholder="admin"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="bg-background/60"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password" className="text-xs">
                    Password
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="bg-background/60"
                    required
                  />
                </div>
                {error && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md px-3 py-2 text-center">
                    {error}
                  </p>
                )}
                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={loginMutation.isPending || demoMutation.isPending}
                >
                  <Lock className="h-4 w-4 mr-2" />
                  {loginMutation.isPending ? "Authenticating..." : "Sign In"}
                </Button>
              </form>

              <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Terminal className="h-3.5 w-3.5 text-primary" />
                    Demo Mode Active
                  </span>
                  <span className="font-mono text-[10px]">ENABLE_DEMO_LOGIN=true</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    disabled={demoMutation.isPending}
                    onClick={() => demoMutation.mutate({ role: "admin" })}
                  >
                    <Sparkles className="h-3 w-3 mr-1.5 text-primary" />
                    Demo Admin
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    disabled={demoMutation.isPending}
                    onClick={() => demoMutation.mutate({ role: "user" })}
                  >
                    Demo Analyst
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground font-mono text-center">
                  admin / admin123 &bull; analyst / analyst123
                </p>
              </div>
            </div>
          )}

          {!oauthEnabled && !demoLoginEnabled && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-center space-y-1.5">
              <p className="text-sm font-medium text-amber-400">
                Authentication Not Configured
              </p>
              <p className="text-xs text-muted-foreground">
                Configure Kimi OAuth (<code className="font-mono">KIMI_AUTH_URL</code>) or enable local demo mode (<code className="font-mono">ENABLE_DEMO_LOGIN=true</code>).
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
