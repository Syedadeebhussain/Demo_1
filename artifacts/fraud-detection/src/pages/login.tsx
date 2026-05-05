import { useState } from "react";
import { useLocation } from "wouter";
import { Shield, Lock, Eye, EyeOff, AlertTriangle, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLogin, useVerifyOtp } from "@workspace/api-client-react";
import { RiskGauge } from "@/components/RiskGauge";
import { setToken } from "@/lib/auth";

type LoginPhase = "form" | "result" | "otp" | "blocked" | "success";

interface LoginResult {
  status: "success" | "otp_required" | "blocked";
  riskScore: number;
  riskLevel: "safe" | "warning" | "critical";
  riskFactors: string[];
  sessionToken?: string;
  message: string;
  blockedUntil?: string;
}

export default function LoginPage() {
  const [, navigate] = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [phase, setPhase] = useState<LoginPhase>("form");
  const [result, setResult] = useState<LoginResult | null>(null);
  const [sessionToken, setSessionToken] = useState("");

  const loginMutation = useLogin({
    mutation: {
      onSuccess: (data) => {
        const res = data as LoginResult;
        setResult(res);
        if (res.status === "success") {
          if (res.sessionToken) {
            setToken(res.sessionToken);
          }
          setPhase("success");
          setTimeout(() => navigate("/dashboard"), 1500);
        } else if (res.status === "otp_required") {
          setSessionToken(res.sessionToken ?? "");
          setPhase("otp");
        } else {
          setPhase("blocked");
        }
      },
      onError: (err: any) => {
        const errData = err?.data as LoginResult | undefined;
        if (errData) {
          setResult(errData);
          setPhase("blocked");
        }
      },
    },
  });

  const otpMutation = useVerifyOtp({
    mutation: {
      onSuccess: (data) => {
        const res = data as LoginResult;
        if (res.sessionToken) {
          setToken(res.sessionToken);
        }
        setResult(res);
        setPhase("success");
        setTimeout(() => navigate("/dashboard"), 1500);
      },
      onError: (err: any) => {
        const errData = err?.data as LoginResult | undefined;
        if (errData) {
          setResult(errData);
          setPhase("result");
        }
      },
    },
  });

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    loginMutation.mutate({ data: { username, password } });
    setPhase("result");
    setResult({ status: "success", riskScore: 0, riskLevel: "safe", riskFactors: [], message: "Analyzing..." });
  };

  const handleOtp = (e: React.FormEvent) => {
    e.preventDefault();
    otpMutation.mutate({ data: { sessionToken, otp } });
  };

  const handleRetry = () => {
    setPhase("form");
    setResult(null);
    setOtp("");
    setPassword("");
  };

  const levelColors = {
    safe: { bg: "#f0fdf4", border: "#86efac", text: "#16a34a" },
    warning: { bg: "#fffbeb", border: "#fcd34d", text: "#d97706" },
    critical: { bg: "#fef2f2", border: "#fca5a5", text: "#dc2626" },
  };

  return (
    <div className="min-h-screen bg-background flex">
      <div className="hidden lg:flex flex-col justify-between w-[420px] bg-[hsl(213_94%_48%)] p-10 text-white flex-shrink-0">
        <div className="flex items-center gap-3">
          <Shield className="w-8 h-8" />
          <span className="text-xl font-bold tracking-tight">SentinelGuard</span>
        </div>
        <div className="space-y-6">
          <h2 className="text-3xl font-bold leading-tight">
            Intelligent fraud detection for every login
          </h2>
          <p className="text-blue-100 text-sm leading-relaxed">
            Real-time risk scoring using behavioral context, geolocation, and device fingerprinting — stopping attackers at the gate while keeping genuine users moving.
          </p>
          <div className="space-y-3">
            {[
              "Risk Engine: 0-100 score, 3-tier response",
              "Velocity checks and brute force prevention",
              "Impossible travel detection",
              "Live admin threat map and incident log",
            ].map((item) => (
              <div key={item} className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 mt-0.5 text-blue-200 flex-shrink-0" />
                <span className="text-blue-100 text-sm">{item}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="text-blue-200 text-xs">
          Demo credentials: alice / password (admin) &nbsp;|&nbsp; bob / password (user)
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="text-center mb-8 lg:hidden">
            <div className="flex items-center justify-center gap-2 mb-2">
              <Shield className="w-7 h-7 text-primary" />
              <span className="text-xl font-bold">SentinelGuard</span>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl shadow-md p-8">
            {phase === "form" && (
              <>
                <div className="mb-6">
                  <h1 className="text-xl font-bold text-foreground">Sign in to your account</h1>
                  <p className="text-muted-foreground text-sm mt-1">Risk analysis runs on every attempt</p>
                </div>
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="username">Username</Label>
                    <Input
                      id="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your username"
                      required
                      data-testid="input-username"
                      autoComplete="username"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="password">Password</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        required
                        data-testid="input-password"
                        autoComplete="current-password"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" className="w-full" disabled={loginMutation.isPending} data-testid="btn-login">
                    {loginMutation.isPending ? "Analyzing risk..." : "Sign in"}
                  </Button>
                </form>
                <p className="text-center text-xs text-muted-foreground mt-4">
                  Demo: alice / password &nbsp;|&nbsp; bob / password
                </p>
              </>
            )}

            {phase === "result" && !result?.riskLevel && (
              <div className="text-center py-8 space-y-4">
                <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-muted-foreground text-sm">Analyzing login context...</p>
              </div>
            )}

            {result && result.riskLevel && (phase === "result" || phase === "blocked") && (
              <div className="space-y-4">
                <div className="flex justify-center">
                  <RiskGauge score={result.riskScore} level={result.riskLevel} size={140} />
                </div>
                <div
                  className="rounded-lg border p-4 space-y-2"
                  style={{
                    backgroundColor: levelColors[result.riskLevel].bg,
                    borderColor: levelColors[result.riskLevel].border,
                  }}
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: levelColors[result.riskLevel].text }} />
                    <div className="space-y-1">
                      <p className="text-sm font-medium" style={{ color: levelColors[result.riskLevel].text }}>
                        {result.message}
                      </p>
                      {result.riskFactors.length > 0 && (
                        <ul className="space-y-0.5">
                          {result.riskFactors.map((f, i) => (
                            <li key={i} className="text-xs text-muted-foreground">- {f}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
                <Button variant="outline" onClick={handleRetry} className="w-full">
                  Try Again
                </Button>
              </div>
            )}

            {phase === "otp" && (
              <div className="space-y-5">
                <div className="text-center space-y-2">
                  <div className="flex justify-center">
                    <div className="w-12 h-12 rounded-full bg-yellow-50 border border-yellow-200 flex items-center justify-center">
                      <Lock className="w-6 h-6 text-yellow-600" />
                    </div>
                  </div>
                  <h2 className="font-bold text-foreground">Verification Required</h2>
                  <p className="text-sm text-muted-foreground">
                    Suspicious activity detected. Check your message for the OTP.
                  </p>
                </div>
                {result && (
                  <div className="flex justify-center">
                    <RiskGauge score={result.riskScore} level={result.riskLevel} size={110} />
                  </div>
                )}
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <p className="text-xs text-yellow-800">{result?.message}</p>
                </div>
                <form onSubmit={handleOtp} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="otp">One-Time Password</Label>
                    <Input
                      id="otp"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      maxLength={6}
                      required
                      data-testid="input-otp"
                      className="text-center tracking-[0.5em] text-lg font-mono"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={otpMutation.isPending}>
                    {otpMutation.isPending ? "Verifying..." : "Verify OTP"}
                  </Button>
                </form>
                <button onClick={handleRetry} className="w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors">
                  Back to login
                </button>
              </div>
            )}

            {phase === "success" && (
              <div className="text-center py-8 space-y-4">
                <div className="flex justify-center">
                  <div className="w-16 h-16 rounded-full bg-green-50 border-2 border-green-200 flex items-center justify-center">
                    <CheckCircle className="w-9 h-9 text-green-600" />
                  </div>
                </div>
                <div>
                  <h2 className="font-bold text-foreground">Login Successful</h2>
                  <p className="text-sm text-muted-foreground mt-1">Redirecting to dashboard...</p>
                </div>
                {result && (
                  <div className="flex justify-center">
                    <RiskGauge score={result.riskScore} level={result.riskLevel} size={100} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
