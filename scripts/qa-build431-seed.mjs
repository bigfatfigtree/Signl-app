#!/usr/bin/env node
// Seed for the Build -431 rendered QA: Maya, an approved
// Virginia Beach creator with Instagram CONNECTED, cities
// verified from Instagram, and demographics measured from
// Instagram (so both Report-side cards grey out); Emma, an
// approved creator with nothing connected or measured.
// Run: node scripts/qa-build431-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build431-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");

const { salt, hash } = auth.hashPassword("AudProof!431");
const now = new Date();
const iso = (d) => d.toISOString();
const daysAgo = (n) => new Date(now.getTime() - n * 86400000);

await store.set("config:markets", { flags: { "Virginia Beach": true } });
await store.set("email:maya431@proof.test", { userId: "creator-431a" });
await store.set("user:creator-431a", {
  id: "creator-431a", role: "creator", name: "Maya Reyes", email: "maya431@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach", city: "Virginia Beach",
  createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
  creator: {
    handle: "mayabites757",
    categories: CREATOR_CATEGORIES.slice(0, 3),
    compCategories: [],
    bio: "Virginia Beach food creator. I post the spots locals actually line up for.",
    pitchLine: "Beach bites and boardwalk favorites, posted the same day.",
    followerCount: 12480,
    audienceStack: { instagram: 12480 },
    totalAudience: 12480,
    localAudiencePct: 62, localAudienceSource: "Self-reported",
    audienceMarkets: [],
    audienceVerification: {
      source: "instagram", status: "verified", verifiedAt: iso(daysAgo(1)), lastCheckedAt: iso(daysAgo(1)),
      perMarket: { "Virginia Beach": { selfPct: 62, withinTolerance: true, pct: 62, igPct: 62 } },
      followerCountVerified: 12480, note: null,
    },
    audienceDemographics: {
      source: "instagram", platform: "instagram",
      capturedAt: iso(daysAgo(1)), confirmedAt: iso(daysAgo(1)), shotId: null,
      ageBands: { "18-24": 30, "25-34": 40, "35-44": 15, "45-54": 10 },
      gender: { women: 65, men: 25 },
      peakWindows: [],
    },
    publicPage: true, profileComplete: true,
    neighborhood: "Oceanfront",
  },
});
await store.set("platconn:creator-431a:instagram", {
  userId: "creator-431a", platform: "instagram", accountId: "ig-maya431",
  accountLabel: "@mayabites757", accessToken: "qa-token-431", refreshToken: null,
  tokenExpiresAt: Date.now() + 30 * 86400000, connectedAt: iso(daysAgo(20)),
  lastSyncAt: iso(daysAgo(1)), lastCount: 12480, lastSyncStatus: "ok",
  createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)),
});

await store.set("email:emma431@proof.test", { userId: "creator-431b" });
await store.set("user:creator-431b", {
  id: "creator-431b", role: "creator", name: "Emma Cole", email: "emma431@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach", city: "Virginia Beach",
  createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
  creator: {
    handle: "emmacoleeats",
    categories: CREATOR_CATEGORIES.slice(0, 2),
    compCategories: [],
    bio: "Virginia Beach brunch and coffee creator.",
    pitchLine: "Brunch spots and coffee runs around the beach.",
    followerCount: 3210,
    audienceStack: { instagram: 3210 },
    totalAudience: 3210,
    localAudiencePct: 55, localAudienceSource: "Self-reported",
    audienceMarkets: [],
    publicPage: true, profileComplete: true,
    neighborhood: "Great Neck",
  },
});
console.log("seeded creator-431a (maya, connected+measured), creator-431b (emma, nothing); password AudProof!431");
