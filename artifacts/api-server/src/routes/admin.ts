import { Router, type IRouter } from "express";
import { db, loginAttemptsTable, blockedIpsTable, ruleConfigTable } from "@workspace/db";
import { eq, desc, gte, count, and, sql } from "drizzle-orm";
import {
  GetIncidentsQueryParams,
  UpdateRulesBody,
  UnblockIpBody,
  SimulateAttackBody,
} from "@workspace/api-zod";
import { blockIp } from "../lib/risk-engine";
import { getGeoInfo, randomGeoLocation } from "../lib/geo";
import { logger } from "../lib/logger";
import crypto from "crypto";

const router: IRouter = Router();

router.get("/admin/stats", async (req, res): Promise<void> => {
  const attempts = await db.select().from(loginAttemptsTable);
  const totalAttempts = attempts.length;
  const safeAttempts = attempts.filter((a) => a.riskLevel === "safe").length;
  const warningAttempts = attempts.filter((a) => a.riskLevel === "warning").length;
  const criticalAttempts = attempts.filter((a) => a.riskLevel === "critical").length;

  const now = new Date();
  const blockedIps = await db
    .select()
    .from(blockedIpsTable)
    .where(gte(blockedIpsTable.unblockAt, now));

  const otpCount = attempts.filter((a) => a.outcome === "otp_challenged").length;

  const countryMap = new Map<string, { country: string; countryCode: string; count: number; riskLevel: "safe" | "warning" | "critical" }>();
  for (const a of attempts) {
    if (!countryMap.has(a.countryCode)) {
      countryMap.set(a.countryCode, { country: a.country, countryCode: a.countryCode, count: 0, riskLevel: "safe" });
    }
    const entry = countryMap.get(a.countryCode)!;
    entry.count++;
    if (a.riskLevel === "critical") entry.riskLevel = "critical";
    else if (a.riskLevel === "warning" && entry.riskLevel === "safe") entry.riskLevel = "warning";
  }
  const topThreatCountries = Array.from(countryMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const hourlyMap = new Map<string, { safe: number; warning: number; critical: number }>();
  for (let i = 23; i >= 0; i--) {
    const d = new Date();
    d.setHours(d.getHours() - i, 0, 0, 0);
    const key = d.toISOString().slice(0, 13);
    hourlyMap.set(key, { safe: 0, warning: 0, critical: 0 });
  }
  for (const a of attempts) {
    const key = a.timestamp.toISOString().slice(0, 13);
    if (hourlyMap.has(key)) {
      const entry = hourlyMap.get(key)!;
      if (a.riskLevel === "safe") entry.safe++;
      else if (a.riskLevel === "warning") entry.warning++;
      else entry.critical++;
    }
  }
  const hourlyTrend = Array.from(hourlyMap.entries()).map(([k, v]) => ({
    hour: k.slice(11) + ":00",
    safe: v.safe,
    warning: v.warning,
    critical: v.critical,
  }));

  const riskDistribution = [
    { label: "Safe", value: safeAttempts, color: "#22c55e" },
    { label: "Warning", value: warningAttempts, color: "#f59e0b" },
    { label: "Critical", value: criticalAttempts, color: "#ef4444" },
  ];

  res.json({
    totalAttempts,
    safeAttempts,
    warningAttempts,
    criticalAttempts,
    blockedIps: blockedIps.length,
    activeOtpChallenges: otpCount,
    topThreatCountries,
    hourlyTrend,
    riskDistribution,
  });
});

router.get("/admin/incidents", async (req, res): Promise<void> => {
  const params = GetIncidentsQueryParams.safeParse(req.query);
  const page = params.success ? (params.data.page ?? 1) : 1;
  const limit = params.success ? (params.data.limit ?? 20) : 20;
  const riskLevelFilter = params.success ? params.data.riskLevel : undefined;
  const offset = (page - 1) * limit;

  const all = await db
    .select()
    .from(loginAttemptsTable)
    .orderBy(desc(loginAttemptsTable.timestamp));

  const filtered = riskLevelFilter ? all.filter((a) => a.riskLevel === riskLevelFilter) : all;
  const paginated = filtered.slice(offset, offset + limit);

  res.json({
    data: paginated.map((a) => ({
      id: a.id,
      username: a.username,
      ip: a.ip,
      country: a.country,
      countryCode: a.countryCode,
      city: a.city,
      device: a.device,
      browser: a.browser,
      riskScore: a.riskScore,
      riskLevel: a.riskLevel,
      riskFactors: a.riskFactors as string[],
      outcome: a.outcome,
      timestamp: a.timestamp.toISOString(),
      latitude: a.latitude,
      longitude: a.longitude,
    })),
    total: filtered.length,
    page,
    limit,
  });
});

router.get("/admin/threat-map", async (req, res): Promise<void> => {
  const attempts = await db.select().from(loginAttemptsTable);

  type ThreatMapPoint = {
    lat: number;
    lng: number;
    country: string;
    city: string;
    count: number;
    riskLevel: "safe" | "warning" | "critical";
  };

  const pointMap = new Map<string, ThreatMapPoint>();
  for (const a of attempts) {
    const key = `${a.latitude.toFixed(1)},${a.longitude.toFixed(1)}`;
    if (!pointMap.has(key)) {
      pointMap.set(key, {
        lat: a.latitude,
        lng: a.longitude,
        country: a.country,
        city: a.city,
        count: 0,
        riskLevel: "safe",
      });
    }
    const pt = pointMap.get(key)!;
    pt.count++;
    if (a.riskLevel === "critical") pt.riskLevel = "critical";
    else if (a.riskLevel === "warning" && pt.riskLevel === "safe") pt.riskLevel = "warning";
  }

  res.json({ points: Array.from(pointMap.values()) });
});

router.get("/admin/rules", async (req, res): Promise<void> => {
  const [cfg] = await db.select().from(ruleConfigTable).where(eq(ruleConfigTable.id, 1));
  if (!cfg) {
    const defaults = {
      bruteForceThreshold: 5,
      bruteForceWindowSeconds: 300,
      blockDurationMinutes: 30,
      newDeviceScoreIncrease: 20,
      newLocationScoreIncrease: 25,
      impossibleTravelScoreIncrease: 40,
      velocityScoreIncrease: 15,
      warningThreshold: 31,
      criticalThreshold: 71,
    };
    await db.insert(ruleConfigTable).values({ id: 1, ...defaults });
    res.json(defaults);
    return;
  }
  res.json({
    bruteForceThreshold: cfg.bruteForceThreshold,
    bruteForceWindowSeconds: cfg.bruteForceWindowSeconds,
    blockDurationMinutes: cfg.blockDurationMinutes,
    newDeviceScoreIncrease: cfg.newDeviceScoreIncrease,
    newLocationScoreIncrease: cfg.newLocationScoreIncrease,
    impossibleTravelScoreIncrease: cfg.impossibleTravelScoreIncrease,
    velocityScoreIncrease: cfg.velocityScoreIncrease,
    warningThreshold: cfg.warningThreshold,
    criticalThreshold: cfg.criticalThreshold,
  });
});

router.put("/admin/rules", async (req, res): Promise<void> => {
  const parsed = UpdateRulesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  await db
    .insert(ruleConfigTable)
    .values({ id: 1, ...parsed.data, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: ruleConfigTable.id,
      set: { ...parsed.data, updatedAt: new Date() },
    });
  res.json(parsed.data);
});

router.get("/admin/blocked-ips", async (req, res): Promise<void> => {
  const now = new Date();
  const blocked = await db
    .select()
    .from(blockedIpsTable)
    .where(gte(blockedIpsTable.unblockAt, now))
    .orderBy(desc(blockedIpsTable.blockedAt));

  res.json({
    data: blocked.map((b) => ({
      ip: b.ip,
      blockedAt: b.blockedAt.toISOString(),
      unblockAt: b.unblockAt.toISOString(),
      reason: b.reason,
      attemptCount: b.attemptCount,
    })),
    total: blocked.length,
  });
});

router.post("/admin/unblock-ip", async (req, res): Promise<void> => {
  const parsed = UnblockIpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  await db.delete(blockedIpsTable).where(eq(blockedIpsTable.ip, parsed.data.ip));
  req.log.info({ ip: parsed.data.ip }, "IP unblocked by admin");
  res.json({ message: `IP ${parsed.data.ip} has been unblocked.` });
});

router.post("/admin/simulate", async (req, res): Promise<void> => {
  const parsed = SimulateAttackBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { scenario, targetUsername } = parsed.data;
  const count = scenario === "brute_force" ? 10 : 5;

  const generateIp = () => `${Math.floor(10 + Math.random() * 240)}.${Math.floor(1 + Math.random() * 254)}.${Math.floor(1 + Math.random() * 254)}.${Math.floor(1 + Math.random() * 254)}`;

  const browsers = ["Chrome 120", "Firefox 121", "Safari 17", "Edge 120"];
  const devices = ["Desktop", "Mobile", "Tablet"];

  for (let i = 0; i < count; i++) {
    const ip = scenario === "brute_force" ? generateIp() : generateIp();
    const geo = randomGeoLocation(scenario !== "brute_force");
    const browser = browsers[Math.floor(Math.random() * browsers.length)];
    const device = devices[Math.floor(Math.random() * devices.length)];

    let riskScore = 0;
    let riskLevel: "safe" | "warning" | "critical" = "safe";
    let riskFactors: string[] = [];
    let outcome: "allowed" | "otp_challenged" | "blocked" = "allowed";

    if (scenario === "brute_force") {
      riskScore = 85 + Math.floor(Math.random() * 15);
      riskLevel = "critical";
      riskFactors = ["High request velocity: rapid-fire login attempts", "Brute force pattern detected"];
      outcome = "blocked";
    } else if (scenario === "new_location") {
      riskScore = 45 + Math.floor(Math.random() * 25);
      riskLevel = "warning";
      riskFactors = [`New country detected: ${geo.country}`, "Login from unfamiliar location"];
      outcome = "otp_challenged";
    } else if (scenario === "impossible_travel") {
      riskScore = 75 + Math.floor(Math.random() * 20);
      riskLevel = "critical";
      riskFactors = [`Impossible travel: 8,432km in 12min`, `New country: ${geo.country}`];
      outcome = "blocked";
    } else if (scenario === "botnet") {
      riskScore = 60 + Math.floor(Math.random() * 30);
      riskLevel = riskScore >= 71 ? "critical" : "warning";
      riskFactors = ["Botnet IP signature detected", "Known malicious IP range", `Multiple countries: ${geo.country}`];
      outcome = riskLevel === "critical" ? "blocked" : "otp_challenged";
    }

    const attemptId = `sim_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`;
    await db.insert(loginAttemptsTable).values({
      id: attemptId,
      username: targetUsername,
      ip,
      userAgent: `Mozilla/5.0 (${device}) AppleWebKit/537.36`,
      country: geo.country,
      countryCode: geo.countryCode,
      city: geo.city,
      device,
      browser,
      riskScore,
      riskLevel,
      riskFactors,
      outcome,
      latitude: geo.latitude,
      longitude: geo.longitude,
      success: false,
      timestamp: new Date(Date.now() - (count - i) * 3000),
    });

    if (scenario === "brute_force" && i === count - 1) {
      await blockIp(ip, "Simulated brute force attack", 30, count);
    }
  }

  const outcomeText = scenario === "brute_force"
    ? "IP blocked, security alert triggered"
    : scenario === "new_location"
    ? "OTP challenges sent to all attempts"
    : scenario === "impossible_travel"
    ? "Accounts locked, security alerts triggered"
    : "Mixed OTP challenges and blocks";

  res.json({
    scenario,
    attemptsGenerated: count,
    outcome: outcomeText,
    details: `Simulated ${count} ${scenario.replace("_", " ")} attempts against ${targetUsername}. All attempts have been logged and appropriate responses triggered.`,
  });
});

router.get("/admin/activity-feed", async (req, res): Promise<void> => {
  const recent = await db
    .select()
    .from(loginAttemptsTable)
    .orderBy(desc(loginAttemptsTable.timestamp))
    .limit(50);

  const events = recent.map((a) => {
    let type: "login_safe" | "login_otp" | "login_blocked" | "ip_blocked" | "ip_unblocked" | "simulation";
    if (a.id.startsWith("sim_")) {
      type = "simulation";
    } else if (a.outcome === "allowed") {
      type = "login_safe";
    } else if (a.outcome === "otp_challenged") {
      type = "login_otp";
    } else {
      type = "login_blocked";
    }

    const messages: Record<string, string> = {
      login_safe: `Safe login for ${a.username} from ${a.city}, ${a.country}`,
      login_otp: `OTP challenge triggered for ${a.username} (${a.country})`,
      login_blocked: `Login blocked for ${a.username} from ${a.city}, ${a.country}`,
      simulation: `Attack simulation: ${a.username} targeted from ${a.country}`,
      ip_blocked: `IP ${a.ip} blocked`,
      ip_unblocked: `IP ${a.ip} unblocked`,
    };

    return {
      id: a.id,
      type,
      username: a.username,
      ip: a.ip,
      country: a.country,
      riskScore: a.riskScore,
      timestamp: a.timestamp.toISOString(),
      message: messages[type] ?? "Login event",
    };
  });

  res.json({ events });
});

export default router;
