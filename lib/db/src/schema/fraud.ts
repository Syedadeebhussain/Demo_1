import {
  pgTable,
  text,
  integer,
  real,
  timestamp,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("user"),
  lastLogin: timestamp("last_login"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const loginAttemptsTable = pgTable("login_attempts", {
  id: text("id").primaryKey(),
  username: text("username").notNull(),
  ip: text("ip").notNull(),
  userAgent: text("user_agent"),
  country: text("country").notNull().default("Unknown"),
  countryCode: text("country_code").notNull().default("XX"),
  city: text("city").notNull().default("Unknown"),
  device: text("device").notNull().default("Unknown"),
  browser: text("browser").notNull().default("Unknown"),
  riskScore: integer("risk_score").notNull().default(0),
  riskLevel: text("risk_level").notNull().default("safe"),
  riskFactors: jsonb("risk_factors").notNull().default([]),
  outcome: text("outcome").notNull().default("allowed"),
  latitude: real("latitude").notNull().default(0),
  longitude: real("longitude").notNull().default(0),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  success: boolean("success").notNull().default(false),
});

export const blockedIpsTable = pgTable("blocked_ips", {
  id: text("id").primaryKey(),
  ip: text("ip").notNull().unique(),
  blockedAt: timestamp("blocked_at").notNull().defaultNow(),
  unblockAt: timestamp("unblock_at").notNull(),
  reason: text("reason").notNull(),
  attemptCount: integer("attempt_count").notNull().default(0),
});

export const otpSessionsTable = pgTable("otp_sessions", {
  id: text("id").primaryKey(),
  sessionToken: text("session_token").notNull().unique(),
  username: text("username").notNull(),
  otp: text("otp").notNull(),
  ip: text("ip").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  used: boolean("used").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const ruleConfigTable = pgTable("rule_config", {
  id: integer("id").primaryKey().default(1),
  bruteForceThreshold: integer("brute_force_threshold").notNull().default(5),
  bruteForceWindowSeconds: integer("brute_force_window_seconds").notNull().default(300),
  blockDurationMinutes: integer("block_duration_minutes").notNull().default(30),
  newDeviceScoreIncrease: integer("new_device_score_increase").notNull().default(20),
  newLocationScoreIncrease: integer("new_location_score_increase").notNull().default(25),
  impossibleTravelScoreIncrease: integer("impossible_travel_score_increase").notNull().default(40),
  velocityScoreIncrease: integer("velocity_score_increase").notNull().default(15),
  warningThreshold: integer("warning_threshold").notNull().default(31),
  criticalThreshold: integer("critical_threshold").notNull().default(71),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(usersTable);
export const insertLoginAttemptSchema = createInsertSchema(loginAttemptsTable);
export const insertBlockedIpSchema = createInsertSchema(blockedIpsTable);
export const insertOtpSessionSchema = createInsertSchema(otpSessionsTable);

export type User = typeof usersTable.$inferSelect;
export type LoginAttempt = typeof loginAttemptsTable.$inferSelect;
export type BlockedIp = typeof blockedIpsTable.$inferSelect;
export type OtpSession = typeof otpSessionsTable.$inferSelect;
export type RuleConfig = typeof ruleConfigTable.$inferSelect;
