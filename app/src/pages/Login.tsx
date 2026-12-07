import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { trpc } from "@/providers/trpc";
import { Shield, Lock, Sparkles, Terminal, KeyRound } from "lucide-react";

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
            ctx.strokeStyle =
              p.isAccent || q.isAccent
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
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data: capabilities } = trpc.auth.capabilities.useQuery();

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: (res) => {
      if (res.requiresTotp && res.challengeToken) {
        setChallengeToken(res.challengeToken);
        setError(null);
        return;
      }
      window.location.href = "/";
    },
    onError: (err) => {
      setError(err.message || "Invalid username or password");
    },
  });

  const verifyTotpMutation = trpc.auth.verifyTotpLogin.useMutation({
    onSuccess: () => {
      window.location.href = "/";
    },
    onError: (err) => {
      setError(err.message || "Invalid 6-digit authenticator code");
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

  const handleTotpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken || totpCode.length !== 6) return;
    setError(null);
    verifyTotpMutation.mutate({ challengeToken, code: totpCode });
  };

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
              Sign in to access threat monitoring, heuristic analysis, URL scanning, and incident alerts
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {challengeToken ? (
            <form onSubmit={handleTotpSubmit} className="space-y-4">
              <div className="text-center space-y-1">
                <div className="mx-auto h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <KeyRound className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold">Two-Factor Verification</p>
                <p className="text-xs text-muted-foreground">
                  Enter the 6-digit code from your authenticator app
                </p>
              </div>
              <div className="flex justify-center">
                <InputOTP
                  maxLength={6}
                  value={totpCode}
                  onChange={setTotpCode}
                >
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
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
                disabled={verifyTotpMutation.isPending || totpCode.length !== 6}
              >
                {verifyTotpMutation.isPending ? "Verifying..." : "Verify & Sign In"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-xs"
                onClick={() => {
                  setChallengeToken(null);
                  setTotpCode("");
                  setError(null);
                }}
              >
                Back to password login
              </Button>
            </form>
          ) : (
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
                className="w-full shadow-lg shadow-primary/20"
                size="lg"
                disabled={loginMutation.isPending || demoMutation.isPending}
              >
                <Lock className="h-4 w-4 mr-2" />
                {loginMutation.isPending ? "Authenticating..." : "Sign In"}
              </Button>
            </form>
          )}

          {demoLoginEnabled && (
            <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5 font-medium">
                  <Terminal className="h-3.5 w-3.5 text-primary" />
                  Quick Dev Access (Bypasses 2FA)
                </span>
                <span className="font-mono text-[10px]">ENABLE_DEMO_LOGIN=true</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs px-2"
                  disabled={demoMutation.isPending}
                  onClick={() => demoMutation.mutate({ role: "admin" })}
                >
                  <Sparkles className="h-3 w-3 mr-1 text-primary" />
                  Admin
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs px-2"
                  disabled={demoMutation.isPending}
                  onClick={() => demoMutation.mutate({ role: "responder" })}
                >
                  Responder
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs px-2"
                  disabled={demoMutation.isPending}
                  onClick={() => demoMutation.mutate({ role: "analyst" })}
                >
                  Analyst
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground font-mono text-center">
                admin / admin123 &bull; responder / responder123 &bull; analyst / analyst123
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
