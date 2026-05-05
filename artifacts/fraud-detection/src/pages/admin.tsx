import { useState } from "react";
import { useLocation } from "wouter";
import {
  Shield, LogOut, BarChart2, AlertTriangle, Map, Ban, Settings, Zap, Activity,
  CheckCircle, Clock, Globe, Monitor, RefreshCw, Trash2, Play, ChevronLeft,
} from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useGetAdminStats, useGetIncidents, useGetThreatMap, useGetRules, useUpdateRules,
  useGetBlockedIps, useUnblockIp, useSimulateAttack, useGetActivityFeed,
  useLogout,
  getGetAdminStatsQueryKey, getGetIncidentsQueryKey, getGetBlockedIpsQueryKey,
  getGetActivityFeedQueryKey, getGetThreatMapQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { clearToken } from "@/lib/auth";

const TABS = [
  { id: "overview", label: "Overview", Icon: BarChart2 },
  { id: "incidents", label: "Incidents", Icon: AlertTriangle },
  { id: "threatmap", label: "Threat Map", Icon: Map },
  { id: "blocked", label: "Blocked IPs", Icon: Ban },
  { id: "rules", label: "Rules", Icon: Settings },
  { id: "simulate", label: "Simulate", Icon: Zap },
  { id: "feed", label: "Activity Feed", Icon: Activity },
];

const RISK_COLORS = { safe: "#16a34a", warning: "#d97706", critical: "#dc2626" };
const OUTCOME_COLORS = { allowed: "#16a34a", otp_challenged: "#d97706", blocked: "#dc2626" };

function RiskBadge({ level }: { level: string }) {
  const styles: Record<string, string> = {
    safe: "bg-green-50 text-green-700 border-green-200",
    warning: "bg-yellow-50 text-yellow-700 border-yellow-200",
    critical: "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${styles[level] ?? "bg-muted text-muted-foreground"}`}>
      {level?.toUpperCase()}
    </span>
  );
}

function OutcomeBadge({ outcome }: { outcome: string }) {
  const styles: Record<string, string> = {
    allowed: "bg-green-50 text-green-700 border-green-200",
    otp_challenged: "bg-yellow-50 text-yellow-700 border-yellow-200",
    blocked: "bg-red-50 text-red-700 border-red-200",
  };
  const labels: Record<string, string> = {
    allowed: "ALLOWED", otp_challenged: "OTP", blocked: "BLOCKED",
  };
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${styles[outcome] ?? "bg-muted text-muted-foreground"}`}>
      {labels[outcome] ?? outcome?.toUpperCase()}
    </span>
  );
}

function StatCard({ label, value, color, icon: Icon }: { label: string; value: number | string; color?: string; icon?: any }) {
  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-muted-foreground">{label}</span>
        {Icon && <Icon className="w-4 h-4 text-muted-foreground" />}
      </div>
      <div className="text-2xl font-bold" style={{ color: color || "hsl(222 47% 11%)" }}>{value}</div>
    </div>
  );
}

function OverviewTab() {
  const stats = useGetAdminStats({ query: { queryKey: getGetAdminStatsQueryKey() } });
  const d = stats.data;

  if (stats.isLoading) return <div className="flex justify-center py-16"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard label="Total Attempts" value={d?.totalAttempts ?? 0} />
        <StatCard label="Safe" value={d?.safeAttempts ?? 0} color="#16a34a" />
        <StatCard label="Warning" value={d?.warningAttempts ?? 0} color="#d97706" />
        <StatCard label="Critical" value={d?.criticalAttempts ?? 0} color="#dc2626" />
        <StatCard label="Blocked IPs" value={d?.blockedIps ?? 0} color="#7c3aed" icon={Ban} />
        <StatCard label="OTP Active" value={d?.activeOtpChallenges ?? 0} color="#0284c7" icon={Shield} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-card border border-border rounded-xl p-5">
          <h3 className="font-semibold text-foreground mb-4 text-sm">Login Attempts — Last 24 Hours</h3>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={d?.hourlyTrend ?? []}>
              <defs>
                <linearGradient id="colorSafe" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#16a34a" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#16a34a" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorWarn" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#d97706" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#d97706" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorCrit" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#dc2626" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#dc2626" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 13% 92%)" />
              <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "hsl(215 16% 47%)" }} />
              <YAxis tick={{ fontSize: 10, fill: "hsl(215 16% 47%)" }} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid hsl(214 13% 88%)" }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="safe" stroke="#16a34a" fill="url(#colorSafe)" strokeWidth={2} />
              <Area type="monotone" dataKey="warning" stroke="#d97706" fill="url(#colorWarn)" strokeWidth={2} />
              <Area type="monotone" dataKey="critical" stroke="#dc2626" fill="url(#colorCrit)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="font-semibold text-foreground mb-4 text-sm">Risk Distribution</h3>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie data={d?.riskDistribution ?? []} dataKey="value" nameKey="label" cx="50%" cy="50%" outerRadius={70} innerRadius={40}>
                {(d?.riskDistribution ?? []).map((entry, index) => (
                  <Cell key={index} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="font-semibold text-foreground mb-4 text-sm">Top Threat Origins</h3>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={(d?.topThreatCountries ?? []).slice(0, 8)} layout="vertical" margin={{ left: 60 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 13% 92%)" />
            <XAxis type="number" tick={{ fontSize: 10, fill: "hsl(215 16% 47%)" }} />
            <YAxis dataKey="country" type="category" tick={{ fontSize: 11, fill: "hsl(222 47% 11%)" }} width={60} />
            <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
            <Bar dataKey="count" radius={[0, 4, 4, 0]}>
              {(d?.topThreatCountries ?? []).slice(0, 8).map((entry, index) => (
                <Cell key={index} fill={RISK_COLORS[entry.riskLevel as keyof typeof RISK_COLORS] ?? "#6b7280"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function IncidentsTab() {
  const [page, setPage] = useState(1);
  const [filterLevel, setFilterLevel] = useState<"safe" | "warning" | "critical" | "all">("all");

  const query = useGetIncidents(
    filterLevel !== "all" ? { page, limit: 20, riskLevel: filterLevel } : { page, limit: 20 },
    { query: { queryKey: getGetIncidentsQueryKey({ page, limit: 20, riskLevel: filterLevel !== "all" ? filterLevel : undefined }) } }
  );

  const data = query.data;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        {(["all", "safe", "warning", "critical"] as const).map((level) => (
          <button
            key={level}
            onClick={() => { setFilterLevel(level); setPage(1); }}
            className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
              filterLevel === level
                ? level === "all" ? "bg-primary text-white border-primary" : level === "safe" ? "bg-green-600 text-white border-green-600" : level === "warning" ? "bg-yellow-500 text-white border-yellow-500" : "bg-red-600 text-white border-red-600"
                : "bg-card text-muted-foreground border-border hover:bg-accent"
            }`}
          >
            {level.toUpperCase()}
          </button>
        ))}
        <span className="text-sm text-muted-foreground ml-auto">{data?.total ?? 0} total</span>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        {query.isLoading ? (
          <div className="flex justify-center py-12"><div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs">USER / IP</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs">LOCATION</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs">DEVICE</th>
                  <th className="text-center px-4 py-3 font-medium text-muted-foreground text-xs">SCORE</th>
                  <th className="text-center px-4 py-3 font-medium text-muted-foreground text-xs">RISK</th>
                  <th className="text-center px-4 py-3 font-medium text-muted-foreground text-xs">OUTCOME</th>
                  <th className="text-right px-4 py-3 font-medium text-muted-foreground text-xs">TIME</th>
                </tr>
              </thead>
              <tbody>
                {(data?.data ?? []).map((incident) => (
                  <tr key={incident.id} className="border-b border-border hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{incident.username}</div>
                      <div className="text-xs text-muted-foreground font-mono">{incident.ip}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">{getFlagEmoji(incident.countryCode)}</span>
                        <div>
                          <div className="text-foreground text-xs font-medium">{incident.country}</div>
                          <div className="text-muted-foreground text-xs">{incident.city}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs text-foreground">{incident.device}</div>
                      <div className="text-xs text-muted-foreground">{incident.browser}</div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="font-bold text-sm" style={{ color: RISK_COLORS[incident.riskLevel as keyof typeof RISK_COLORS] }}>
                        {incident.riskScore}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <RiskBadge level={incident.riskLevel} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <OutcomeBadge outcome={incident.outcome} />
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                      {new Date(incident.timestamp).toLocaleTimeString()}
                      <div className="text-xs">{new Date(incident.timestamp).toLocaleDateString()}</div>
                    </td>
                  </tr>
                ))}
                {(data?.data ?? []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground text-sm">No incidents found</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(data?.total ?? 0) > 20 && (
        <div className="flex justify-between items-center">
          <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {page} of {Math.ceil((data?.total ?? 0) / 20)}</span>
          <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)} disabled={page >= Math.ceil((data?.total ?? 0) / 20)}>Next</Button>
        </div>
      )}
    </div>
  );
}

function getFlagEmoji(countryCode: string): string {
  if (!countryCode || countryCode.length !== 2 || countryCode === "XX" || countryCode === "LO") return "🌐";
  const codePoints = [...countryCode.toUpperCase()].map((c) => 127397 + c.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

function ThreatMapTab() {
  const threatMapQuery = useGetThreatMap({ query: { queryKey: getGetThreatMapQueryKey() } });
  const points = threatMapQuery.data?.points ?? [];

  const grouped = {
    safe: points.filter((p) => p.riskLevel === "safe"),
    warning: points.filter((p) => p.riskLevel === "warning"),
    critical: points.filter((p) => p.riskLevel === "critical"),
  };

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-foreground text-sm">Login Attempt Origins</h3>
          <div className="flex items-center gap-4">
            {Object.entries(RISK_COLORS).map(([level, color]) => (
              <div key={level} className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                <span className="text-xs text-muted-foreground capitalize">{level}</span>
              </div>
            ))}
          </div>
        </div>

        {threatMapQuery.isLoading ? (
          <div className="flex justify-center py-16"><div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <div className="relative bg-gradient-to-b from-blue-50 to-blue-100/30 rounded-lg overflow-hidden" style={{ height: 360 }}>
            <svg viewBox="0 0 800 400" className="w-full h-full" style={{ background: "linear-gradient(180deg, #e0f2fe 0%, #f0f9ff 100%)" }}>
              {points.map((pt, i) => {
                const x = ((pt.lng + 180) / 360) * 800;
                const latRad = (pt.lat * Math.PI) / 180;
                const y = (0.5 - Math.log(Math.tan(Math.PI / 4 + latRad / 2)) / (2 * Math.PI)) * 400;
                const color = RISK_COLORS[pt.riskLevel as keyof typeof RISK_COLORS] ?? "#6b7280";
                const r = Math.min(4 + Math.log2(pt.count + 1) * 3, 20);
                return (
                  <g key={i}>
                    <circle cx={x} cy={y} r={r + 4} fill={color} opacity={0.15} />
                    <circle cx={x} cy={y} r={r} fill={color} opacity={0.85}>
                      <title>{pt.city}, {pt.country} — {pt.count} attempt(s) ({pt.riskLevel})</title>
                    </circle>
                  </g>
                );
              })}
            </svg>
            {points.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center">
                <p className="text-sm text-muted-foreground">No threat data available. Run simulations to populate the map.</p>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4">
        {Object.entries(grouped).map(([level, pts]) => (
          <div key={level} className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: RISK_COLORS[level as keyof typeof RISK_COLORS] }} />
              <span className="text-xs font-semibold uppercase text-muted-foreground">{level}</span>
            </div>
            <div className="text-2xl font-bold text-foreground">{pts.length}</div>
            <div className="text-xs text-muted-foreground mt-0.5">unique locations</div>
            <div className="mt-2 space-y-1">
              {pts.slice(0, 3).map((p, i) => (
                <div key={i} className="text-xs text-muted-foreground truncate">{getFlagEmoji("")} {p.city}, {p.country}</div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BlockedIpsTab() {
  const qc = useQueryClient();
  const query = useGetBlockedIps({ query: { queryKey: getGetBlockedIpsQueryKey() } });
  const unblockMutation = useUnblockIp({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetBlockedIpsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
      },
    },
  });

  const blocked = query.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-foreground text-sm">{blocked.length} IP(s) currently blocked</h3>
        <Button variant="outline" size="sm" onClick={() => qc.invalidateQueries({ queryKey: getGetBlockedIpsQueryKey() })}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />Refresh
        </Button>
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-12"><div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : blocked.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 text-center">
          <CheckCircle className="w-10 h-10 text-green-500 mx-auto mb-3" />
          <p className="font-medium text-foreground">No blocked IPs</p>
          <p className="text-sm text-muted-foreground mt-1">All clear — no IPs are currently blocked.</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs">IP ADDRESS</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs">REASON</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs">BLOCKED AT</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs">UNBLOCK AT</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground text-xs">ACTION</th>
              </tr>
            </thead>
            <tbody>
              {blocked.map((ip) => (
                <tr key={ip.ip} className="border-b border-border hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3 font-mono text-sm font-medium text-foreground">{ip.ip}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground max-w-[200px] truncate">{ip.reason}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(ip.blockedAt).toLocaleString()}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(ip.unblockAt).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => unblockMutation.mutate({ data: { ip: ip.ip } })}
                      disabled={unblockMutation.isPending}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1" />Unblock
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function RulesTab() {
  const qc = useQueryClient();
  const rulesQuery = useGetRules({ query: { queryKey: ["getRules"] } });
  const updateMutation = useUpdateRules({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["getRules"] });
      },
    },
  });

  const [form, setForm] = useState<Record<string, number>>({});
  const data = rulesQuery.data;

  const effectiveValues = data ? {
    bruteForceThreshold: form.bruteForceThreshold ?? data.bruteForceThreshold,
    bruteForceWindowSeconds: form.bruteForceWindowSeconds ?? data.bruteForceWindowSeconds,
    blockDurationMinutes: form.blockDurationMinutes ?? data.blockDurationMinutes,
    newDeviceScoreIncrease: form.newDeviceScoreIncrease ?? data.newDeviceScoreIncrease,
    newLocationScoreIncrease: form.newLocationScoreIncrease ?? data.newLocationScoreIncrease,
    impossibleTravelScoreIncrease: form.impossibleTravelScoreIncrease ?? data.impossibleTravelScoreIncrease,
    velocityScoreIncrease: form.velocityScoreIncrease ?? data.velocityScoreIncrease,
    warningThreshold: form.warningThreshold ?? data.warningThreshold,
    criticalThreshold: form.criticalThreshold ?? data.criticalThreshold,
  } : null;

  const fields = [
    { key: "bruteForceThreshold", label: "Brute Force Threshold", desc: "Failed attempts before blocking IP" },
    { key: "bruteForceWindowSeconds", label: "Brute Force Window (seconds)", desc: "Time window for velocity check" },
    { key: "blockDurationMinutes", label: "Block Duration (minutes)", desc: "How long to block an IP" },
    { key: "newDeviceScoreIncrease", label: "New Device Score +", desc: "Risk added for unknown device" },
    { key: "newLocationScoreIncrease", label: "New Location Score +", desc: "Risk added for new country" },
    { key: "impossibleTravelScoreIncrease", label: "Impossible Travel Score +", desc: "Risk added for impossible travel" },
    { key: "velocityScoreIncrease", label: "Velocity Score + (per excess attempt)", desc: "Risk per excess attempt in window" },
    { key: "warningThreshold", label: "Warning Threshold (OTP trigger)", desc: "Score at which OTP is required" },
    { key: "criticalThreshold", label: "Critical Threshold (block trigger)", desc: "Score at which login is blocked" },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveValues) return;
    updateMutation.mutate({ data: effectiveValues });
  };

  if (rulesQuery.isLoading) return <div className="flex justify-center py-12"><div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-card border border-border rounded-xl p-6">
        <h3 className="font-semibold text-foreground text-sm mb-4">Detection Thresholds</h3>
        <div className="grid md:grid-cols-2 gap-5">
          {fields.map(({ key, label, desc }) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={key} className="text-sm font-medium">{label}</Label>
              <p className="text-xs text-muted-foreground">{desc}</p>
              <Input
                id={key}
                type="number"
                value={form[key] ?? (effectiveValues ? (effectiveValues as any)[key] : "")}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                min={0}
                max={key.includes("Threshold") ? 100 : undefined}
                data-testid={`input-rule-${key}`}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
        <Shield className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
        <div className="text-sm text-blue-800">
          Score 0-{(effectiveValues?.warningThreshold ?? 31) - 1}: Safe — instant login.
          Score {effectiveValues?.warningThreshold ?? 31}-{(effectiveValues?.criticalThreshold ?? 71) - 1}: Warning — OTP required.
          Score {effectiveValues?.criticalThreshold ?? 71}-100: Critical — login blocked.
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={updateMutation.isPending} data-testid="btn-save-rules">
          {updateMutation.isPending ? "Saving..." : "Save Configuration"}
        </Button>
      </div>
    </form>
  );
}

const SCENARIOS = [
  { id: "brute_force", label: "Brute Force", desc: "Rapid repeated login attempts from an IP", color: "#dc2626" },
  { id: "new_location", label: "New Location", desc: "Login from a never-before-seen country", color: "#d97706" },
  { id: "impossible_travel", label: "Impossible Travel", desc: "Login from two distant locations within minutes", color: "#7c3aed" },
  { id: "botnet", label: "Botnet", desc: "Distributed attack from multiple IP ranges", color: "#0284c7" },
];

function SimulateTab() {
  const qc = useQueryClient();
  const [targetUsername, setTargetUsername] = useState("alice");
  const [lastResult, setLastResult] = useState<any>(null);

  const simulateMutation = useSimulateAttack({
    mutation: {
      onSuccess: (data) => {
        setLastResult(data);
        qc.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetIncidentsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetBlockedIpsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetThreatMapQueryKey() });
        qc.invalidateQueries({ queryKey: getGetActivityFeedQueryKey() });
      },
    },
  });

  const handleSimulate = (scenario: string) => {
    simulateMutation.mutate({
      data: { scenario: scenario as any, targetUsername },
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-yellow-800">
            Attack simulations generate realistic threat data to demonstrate the risk engine. All simulated attempts are logged and will appear in the incidents tab and threat map.
          </p>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <Label htmlFor="target-username">Target Username</Label>
        <div className="flex gap-2">
          <select
            id="target-username"
            value={targetUsername}
            onChange={(e) => setTargetUsername(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors"
            data-testid="select-target-username"
          >
            <option value="alice">alice (admin)</option>
            <option value="bob">bob (user)</option>
            <option value="charlie">charlie (user)</option>
          </select>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {SCENARIOS.map((s) => (
          <div key={s.id} className="bg-card border border-border rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="font-semibold text-foreground">{s.label}</h4>
                <p className="text-xs text-muted-foreground mt-0.5">{s.desc}</p>
              </div>
              <div className="w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0" style={{ backgroundColor: s.color }} />
            </div>
            <Button
              onClick={() => handleSimulate(s.id)}
              disabled={simulateMutation.isPending}
              variant="outline"
              size="sm"
              className="w-full"
              data-testid={`btn-simulate-${s.id}`}
            >
              <Play className="w-3.5 h-3.5 mr-1.5" />
              {simulateMutation.isPending ? "Simulating..." : `Run ${s.label}`}
            </Button>
          </div>
        ))}
      </div>

      {lastResult && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-2">
          <h4 className="font-semibold text-foreground text-sm">Simulation Result</h4>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-xs text-muted-foreground">Scenario</span>
              <div className="font-medium text-sm mt-0.5">{lastResult.scenario?.replace("_", " ")}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Attempts Generated</span>
              <div className="font-medium text-sm mt-0.5">{lastResult.attemptsGenerated}</div>
            </div>
            <div className="col-span-2">
              <span className="text-xs text-muted-foreground">Outcome</span>
              <div className="font-medium text-sm mt-0.5">{lastResult.outcome}</div>
            </div>
            <div className="col-span-2">
              <span className="text-xs text-muted-foreground">Details</span>
              <div className="text-sm mt-0.5 text-muted-foreground">{lastResult.details}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const EVENT_ICONS: Record<string, any> = {
  login_safe: CheckCircle,
  login_otp: Lock,
  login_blocked: Ban,
  ip_blocked: Ban,
  ip_unblocked: CheckCircle,
  simulation: Zap,
};

const EVENT_COLORS: Record<string, string> = {
  login_safe: "#16a34a",
  login_otp: "#d97706",
  login_blocked: "#dc2626",
  ip_blocked: "#7c3aed",
  ip_unblocked: "#16a34a",
  simulation: "#0284c7",
};

import { Lock } from "lucide-react";

function ActivityFeedTab() {
  const qc = useQueryClient();
  const feedQuery = useGetActivityFeed({ query: { queryKey: getGetActivityFeedQueryKey() } });
  const events = feedQuery.data?.events ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-foreground text-sm">Recent Login Events</h3>
        <Button variant="outline" size="sm" onClick={() => qc.invalidateQueries({ queryKey: getGetActivityFeedQueryKey() })}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />Refresh
        </Button>
      </div>

      {feedQuery.isLoading ? (
        <div className="flex justify-center py-12"><div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : events.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 text-center">
          <Activity className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">No activity yet. Login attempts will appear here.</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          {events.map((event, i) => {
            const Icon = EVENT_ICONS[event.type] ?? Activity;
            const color = EVENT_COLORS[event.type] ?? "#6b7280";
            return (
              <div key={event.id} className={`flex items-start gap-3 px-5 py-3.5 ${i < events.length - 1 ? "border-b border-border" : ""} hover:bg-muted/20 transition-colors`}>
                <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5" style={{ backgroundColor: color + "15" }}>
                  <Icon className="w-4 h-4" style={{ color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground">{event.message}</p>
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="text-xs text-muted-foreground font-mono">{event.ip}</span>
                    <span className="text-xs text-muted-foreground">Score: {event.riskScore}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Clock className="w-3 h-3 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">{new Date(event.timestamp).toLocaleTimeString()}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [, navigate] = useLocation();
  const qc = useQueryClient();

  const logoutMutation = useLogout({
    mutation: {
      onSuccess: () => {
        clearToken();
        navigate("/");
      },
    },
  });

  const TabContent = {
    overview: <OverviewTab />,
    incidents: <IncidentsTab />,
    threatmap: <ThreatMapTab />,
    blocked: <BlockedIpsTab />,
    rules: <RulesTab />,
    simulate: <SimulateTab />,
    feed: <ActivityFeedTab />,
  }[activeTab] ?? <OverviewTab />;

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border px-6 py-3.5 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/dashboard")} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors text-sm">
            <ChevronLeft className="w-4 h-4" />
            Dashboard
          </button>
          <div className="w-px h-4 bg-border" />
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            <span className="font-bold text-foreground text-sm">Security Operations</span>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={() => logoutMutation.mutate(undefined as any)}>
          <LogOut className="w-4 h-4" />
        </Button>
      </header>

      <div className="flex">
        <aside className="w-52 flex-shrink-0 bg-card border-r border-border min-h-[calc(100vh-57px)] sticky top-[57px] h-[calc(100vh-57px)] overflow-y-auto">
          <nav className="py-3">
            {TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-2.5 px-4 py-2.5 text-sm transition-colors text-left ${
                  activeTab === id
                    ? "bg-primary/10 text-primary font-medium border-r-2 border-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent"
                }`}
                data-testid={`tab-${id}`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                {label}
              </button>
            ))}
          </nav>
        </aside>

        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-5xl mx-auto">
            {TabContent}
          </div>
        </main>
      </div>
    </div>
  );
}
