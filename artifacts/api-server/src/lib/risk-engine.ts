import { db, loginAttemptsTable, blockedIpsTable, ruleConfigTable } from "@workspace/db";
import { eq, and, gte, count } from "drizzle-orm";
import { logger } from "./logger";

export interface RiskContext {
  ip: string;
  username: string;
  userAgent: string;
  country: string;
  countryCode: string;
  city: string;
  latitude: number;
  longitude: number;
  device: string;
  browser: string;
}

export interface RiskResult {
  score: number;
  level: "safe" | "warning" | "critical";
  factors: string[];
}

async function getConfig() {
  const [cfg] = await db.select().from(ruleConfigTable).where(eq(ruleConfigTable.id, 1));
  if (!cfg) {
    return {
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
  }
  return cfg;
}

export async function calculateRiskScore(ctx: RiskContext): Promise<RiskResult> {
  const config = await getConfig();
  let score = 0;
  const factors: string[] = [];

  const windowStart = new Date(Date.now() - config.bruteForceWindowSeconds * 1000);
  const [recentCountRow] = await db
    .select({ cnt: count() })
    .from(loginAttemptsTable)
    .where(
      and(
        eq(loginAttemptsTable.ip, ctx.ip),
        gte(loginAttemptsTable.timestamp, windowStart)
      )
    );
  const recentCount = Number(recentCountRow?.cnt ?? 0);

  if (recentCount >= config.bruteForceThreshold) {
    const excess = recentCount - config.bruteForceThreshold;
    const velocityIncrease = excess * config.velocityScoreIncrease;
    score += Math.min(velocityIncrease, 50);
    factors.push(`High request velocity: ${recentCount} attempts in last ${config.bruteForceWindowSeconds}s`);
  }

  const knownLocations = await db
    .select({ country: loginAttemptsTable.country, city: loginAttemptsTable.city })
    .from(loginAttemptsTable)
    .where(
      and(
        eq(loginAttemptsTable.username, ctx.username),
        eq(loginAttemptsTable.outcome, "allowed")
      )
    )
    .limit(50);

  const knownCountries = new Set(knownLocations.map((l) => l.country));
  if (knownLocations.length > 0 && !knownCountries.has(ctx.country)) {
    score += config.newLocationScoreIncrease;
    factors.push(`New country detected: ${ctx.country}`);
  }

  const knownDevices = await db
    .select({ device: loginAttemptsTable.device, browser: loginAttemptsTable.browser })
    .from(loginAttemptsTable)
    .where(
      and(
        eq(loginAttemptsTable.username, ctx.username),
        eq(loginAttemptsTable.outcome, "allowed")
      )
    )
    .limit(50);

  const isKnownDevice = knownDevices.some(
    (d) => d.device === ctx.device && d.browser === ctx.browser
  );
  if (knownDevices.length > 0 && !isKnownDevice) {
    score += config.newDeviceScoreIncrease;
    factors.push(`New device/browser: ${ctx.device} / ${ctx.browser}`);
  }

  if (knownLocations.length > 0) {
    const lastLogin = await db
      .select()
      .from(loginAttemptsTable)
      .where(
        and(
          eq(loginAttemptsTable.username, ctx.username),
          eq(loginAttemptsTable.outcome, "allowed")
        )
      )
      .orderBy(loginAttemptsTable.timestamp)
      .limit(1);

    if (lastLogin.length > 0) {
      const last = lastLogin[0];
      const timeDiff = (Date.now() - last.timestamp.getTime()) / 1000 / 3600;
      const R = 6371;
      const dLat = ((ctx.latitude - last.latitude) * Math.PI) / 180;
      const dLon = ((ctx.longitude - last.longitude) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((last.latitude * Math.PI) / 180) *
          Math.cos((ctx.latitude * Math.PI) / 180) *
          Math.sin(dLon / 2) ** 2;
      const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const requiredHours = distance / 900;
      if (distance > 500 && timeDiff < requiredHours) {
        score += config.impossibleTravelScoreIncrease;
        factors.push(
          `Impossible travel: ${Math.round(distance)}km in ${Math.round(timeDiff * 60)}min`
        );
      }
    }
  }

  score = Math.min(score, 100);

  let level: "safe" | "warning" | "critical";
  if (score >= config.criticalThreshold) {
    level = "critical";
  } else if (score >= config.warningThreshold) {
    level = "warning";
  } else {
    level = "safe";
    if (factors.length === 0) {
      factors.push("All checks passed");
    }
  }

  logger.info({ score, level, factors, ip: ctx.ip, username: ctx.username }, "Risk score calculated");
  return { score, level, factors };
}

export async function isIpBlocked(ip: string): Promise<boolean> {
  const now = new Date();
  const [blocked] = await db
    .select()
    .from(blockedIpsTable)
    .where(and(eq(blockedIpsTable.ip, ip), gte(blockedIpsTable.unblockAt, now)));
  return !!blocked;
}

export async function blockIp(ip: string, reason: string, durationMinutes: number, attemptCount: number): Promise<void> {
  const now = new Date();
  const unblockAt = new Date(now.getTime() + durationMinutes * 60 * 1000);
  const id = `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await db
    .insert(blockedIpsTable)
    .values({ id, ip, reason, attemptCount, blockedAt: now, unblockAt })
    .onConflictDoUpdate({
      target: blockedIpsTable.ip,
      set: { blockedAt: now, unblockAt, reason, attemptCount },
    });
}
