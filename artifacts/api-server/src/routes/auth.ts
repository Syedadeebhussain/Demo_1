import { Router, type IRouter } from "express";
import { db, usersTable, loginAttemptsTable, otpSessionsTable } from "@workspace/db";
import { eq, and, gte } from "drizzle-orm";
import { LoginBody, VerifyOtpBody } from "@workspace/api-zod";
import { calculateRiskScore, isIpBlocked, blockIp } from "../lib/risk-engine";
import { getGeoInfo } from "../lib/geo";
import { parseDevice, getClientIp } from "../lib/device";
import { logger } from "../lib/logger";
import crypto from "crypto";

const router: IRouter = Router();

const activeSessions: Map<string, { userId: string; username: string; email: string; role: string }> = new Map();

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { username, password } = parsed.data;
  const ip = getClientIp(req as any);
  const userAgent = String(req.headers["user-agent"] ?? "Unknown");

  const blocked = await isIpBlocked(ip);
  if (blocked) {
    const blockedRecord = await db
      .select()
      .from(loginAttemptsTable)
      .where(eq(loginAttemptsTable.ip, ip))
      .limit(1);

    const attemptId = `atm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const geo = await getGeoInfo(ip);
    const { device, browser } = parseDevice(userAgent);
    await db.insert(loginAttemptsTable).values({
      id: attemptId,
      username,
      ip,
      userAgent,
      country: geo.country,
      countryCode: geo.countryCode,
      city: geo.city,
      device,
      browser,
      riskScore: 100,
      riskLevel: "critical",
      riskFactors: ["IP address is currently blocked"],
      outcome: "blocked",
      latitude: geo.latitude,
      longitude: geo.longitude,
      success: false,
    });

    res.json({
      status: "blocked",
      riskScore: 100,
      riskLevel: "critical",
      riskFactors: ["IP address is currently blocked"],
      message: "Your IP address has been temporarily blocked due to suspicious activity.",
    });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.username, username));
  const geo = await getGeoInfo(ip);
  const { device, browser } = parseDevice(userAgent);

  const riskCtx = {
    ip,
    username,
    userAgent,
    country: geo.country,
    countryCode: geo.countryCode,
    city: geo.city,
    latitude: geo.latitude,
    longitude: geo.longitude,
    device,
    browser,
  };

  const risk = await calculateRiskScore(riskCtx);
  const attemptId = `atm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const passwordHash = crypto.createHash("sha256").update(password).digest("hex");
  const passwordValid = user && user.passwordHash === passwordHash;

  if (!passwordValid) {
    const recentFailed = await db
      .select()
      .from(loginAttemptsTable)
      .where(
        and(
          eq(loginAttemptsTable.ip, ip),
          gte(loginAttemptsTable.timestamp, new Date(Date.now() - 300_000))
        )
      );

    if (recentFailed.length >= 5) {
      await blockIp(ip, "Brute force detected: too many failed login attempts", 30, recentFailed.length);
    }

    await db.insert(loginAttemptsTable).values({
      id: attemptId,
      username,
      ip,
      userAgent,
      country: geo.country,
      countryCode: geo.countryCode,
      city: geo.city,
      device,
      browser,
      riskScore: Math.min(risk.score + 15, 100),
      riskLevel: risk.level,
      riskFactors: [...risk.factors, "Invalid password"],
      outcome: "blocked",
      latitude: geo.latitude,
      longitude: geo.longitude,
      success: false,
    });

    res.status(401).json({
      status: "blocked",
      riskScore: Math.min(risk.score + 15, 100),
      riskLevel: risk.level,
      riskFactors: [...risk.factors, "Invalid password"],
      message: "Invalid username or password.",
    });
    return;
  }

  let outcome: "allowed" | "otp_challenged" | "blocked" = "allowed";

  if (risk.level === "critical") {
    outcome = "blocked";
    await blockIp(ip, "High risk login attempt", 30, 1);
  } else if (risk.level === "warning") {
    outcome = "otp_challenged";
  }

  await db.insert(loginAttemptsTable).values({
    id: attemptId,
    username,
    ip,
    userAgent,
    country: geo.country,
    countryCode: geo.countryCode,
    city: geo.city,
    device,
    browser,
    riskScore: risk.score,
    riskLevel: risk.level,
    riskFactors: risk.factors,
    outcome,
    latitude: geo.latitude,
    longitude: geo.longitude,
    success: outcome === "allowed",
  });

  if (outcome === "blocked") {
    res.json({
      status: "blocked",
      riskScore: risk.score,
      riskLevel: risk.level,
      riskFactors: risk.factors,
      message: "Login blocked due to critical security risk. A security alert has been sent to your email.",
      blockedUntil: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    });
    return;
  }

  if (outcome === "otp_challenged") {
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const sessionToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const otpId = `otp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    await db.insert(otpSessionsTable).values({
      id: otpId,
      sessionToken,
      username,
      otp,
      ip,
      expiresAt,
      used: false,
    });

    req.log.info({ username, ip, otp }, "OTP generated for medium-risk login");

    res.json({
      status: "otp_required",
      riskScore: risk.score,
      riskLevel: risk.level,
      riskFactors: risk.factors,
      sessionToken,
      message: `Additional verification required. Your OTP is: ${otp} (demo mode — in production this would be emailed)`,
    });
    return;
  }

  const authToken = crypto.randomBytes(32).toString("hex");
  activeSessions.set(authToken, {
    userId: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
  });

  await db
    .update(usersTable)
    .set({ lastLogin: new Date() })
    .where(eq(usersTable.id, user.id));

  res.json({
    status: "success",
    riskScore: risk.score,
    riskLevel: risk.level,
    riskFactors: risk.factors,
    sessionToken: authToken,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      lastLogin: user.lastLogin?.toISOString() ?? null,
    },
    message: "Login successful. Welcome back!",
  });
});

router.post("/auth/verify-otp", async (req, res): Promise<void> => {
  const parsed = VerifyOtpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { sessionToken, otp } = parsed.data;
  const now = new Date();

  const [session] = await db
    .select()
    .from(otpSessionsTable)
    .where(
      and(
        eq(otpSessionsTable.sessionToken, sessionToken),
        eq(otpSessionsTable.used, false),
        gte(otpSessionsTable.expiresAt, now)
      )
    );

  if (!session) {
    res.status(400).json({
      status: "blocked",
      riskScore: 50,
      riskLevel: "warning",
      riskFactors: ["Invalid or expired OTP session"],
      message: "Invalid or expired OTP session. Please try logging in again.",
    });
    return;
  }

  if (session.otp !== otp) {
    res.status(400).json({
      status: "blocked",
      riskScore: 60,
      riskLevel: "warning",
      riskFactors: ["Incorrect OTP entered"],
      message: "Incorrect OTP. Please check your email and try again.",
    });
    return;
  }

  await db
    .update(otpSessionsTable)
    .set({ used: true })
    .where(eq(otpSessionsTable.sessionToken, sessionToken));

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.username, session.username));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const authToken = crypto.randomBytes(32).toString("hex");
  activeSessions.set(authToken, {
    userId: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
  });

  await db
    .update(usersTable)
    .set({ lastLogin: new Date() })
    .where(eq(usersTable.id, user.id));

  await db
    .update(loginAttemptsTable)
    .set({ outcome: "allowed", success: true })
    .where(
      and(
        eq(loginAttemptsTable.username, session.username),
        eq(loginAttemptsTable.ip, session.ip),
        eq(loginAttemptsTable.outcome, "otp_challenged")
      )
    );

  res.json({
    status: "success",
    riskScore: 35,
    riskLevel: "warning",
    riskFactors: ["OTP verification passed"],
    sessionToken: authToken,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      lastLogin: user.lastLogin?.toISOString() ?? null,
    },
    message: "OTP verified successfully. Login complete.",
  });
});

router.get("/auth/me", async (req, res): Promise<void> => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace("Bearer ", "");
  if (!token || !activeSessions.has(token)) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const session = activeSessions.get(token)!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId));
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    lastLogin: user.lastLogin?.toISOString() ?? null,
  });
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace("Bearer ", "");
  if (token) {
    activeSessions.delete(token);
  }
  res.json({ message: "Logged out successfully" });
});

export { activeSessions };
export default router;
