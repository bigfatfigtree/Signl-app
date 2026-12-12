#!/usr/bin/env node
// Seed for the creator-profile-cleanup rendered QA: Dana, an
// approved Nashville creator whose TikTok is CONNECTED through
// the real platconn store record (@rooneytune, count synced) and
// whose YouTube is connected with an unreadable (hidden) count,
// so GET /me/platforms returns connected states the audience
// grid and the Connected accounts panel must agree on.
// Run: node scripts/qa-build344-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build344-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");

const { salt, hash } = auth.hashPassword("ProfileProof!344");
const syncAt = new Date(Date.now() - 2 * 86400000).toISOString();

await store.set("config:markets", { flags: { Nashville: true } });
await store.set("email:dana@proof.test", { userId: "creator-proof-344" });
await store.set("user:creator-proof-344", {
  id: "creator-proof-344", role: "creator", name: "Dana Whitfield", email: "dana@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Nashville", city: "Nashville",
  creator: {
    handle: "danadoesnash",
    tiktokHandle: "rooneytune",
    categories: CREATOR_CATEGORIES.slice(0, 3),
    compCategories: [],
    bio: "Nashville food and live-music creator. I post the rooms locals actually fill.",
    pitchLine: "Nashville bites and live rooms, posted the same night.",
    followerCount: 12480,
    audienceStack: { instagram: 12480, tiktok: 4321, youtube: 860, facebook: 2100 },
    totalAudience: 19761,
    localAudiencePct: 71, localAudienceSource: "Self-reported", localAudienceAsOf: "2026-12-01",
    audienceMarkets: [], publicPage: true, profileComplete: true,
    neighborhood: "East Nashville",
    platformSync: {
      tiktok: { verified: true, accountLabel: "@rooneytune", lastSyncAt: syncAt },
      youtube: { verified: false, accountLabel: "@danadoesnash", lastSyncAt: syncAt },
    },
  },
});
await store.set("platconn:creator-proof-344:tiktok", {
  userId: "creator-proof-344", platform: "tiktok", accountLabel: "@rooneytune",
  connectedAt: syncAt, lastSyncAt: syncAt, lastCount: 4321, lastSyncStatus: "ok",
});
await store.set("platconn:creator-proof-344:youtube", {
  userId: "creator-proof-344", platform: "youtube", accountLabel: "@danadoesnash",
  connectedAt: syncAt, lastSyncAt: syncAt, lastCount: null, lastSyncStatus: "hidden",
});
console.log("seeded creator-proof-344 (dana@proof.test / ProfileProof!344)");
