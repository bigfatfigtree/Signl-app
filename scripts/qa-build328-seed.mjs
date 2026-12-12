#!/usr/bin/env node
// Seed for the Build -327 rendered proof: Maya, an approved
// Virginia Beach creator with a typed 40% local share, one
// audience screenshot already uploaded and read (pending her
// confirm), and the receipt bytes on file. The QA script then
// drives the REAL client: she corrects Norfolk 22.6 → 20.0 on
// the confirm card, confirms, and her public profile is read
// back as a business would see it.
// Run: node scripts/qa-build327-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build327-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");
const root = process.cwd();

const CITIES = [
  { city: "Virginia Beach", pct: 41.2 },
  { city: "Norfolk", pct: 22.6 },
  { city: "Chesapeake", pct: 14.4 },
  { city: "Nashville", pct: 6.8 },
  { city: "Atlanta", pct: 3.1 },
];
const knownB64 = fs.readFileSync(path.join(root, "scripts/fixtures/audience-known-327.png")).toString("base64");
const { salt, hash } = auth.hashPassword("AudProof!327");
const nowIso = new Date().toISOString();

await store.set("config:markets", { flags: { "Virginia Beach": true } });
await store.set("email:maya@proof.test", { userId: "creator-proof" });
await store.set("user:creator-proof", {
  id: "creator-proof", role: "creator", name: "Maya Reyes", email: "maya@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach", city: "Virginia Beach",
  creator: {
    handle: "mayabites757",
    categories: CREATOR_CATEGORIES.slice(0, 2),
    bio: "Virginia Beach food creator. I eat at the places locals actually love and post every bite.",
    followerCount: 12480, audienceStack: { instagram: 12480 }, totalAudience: 12480,
    localAudiencePct: 40, localAudienceSource: "Self-reported", localAudienceAsOf: "2026-12-01",
    audienceMarkets: [{ market: "Nashville", pct: 9, active: true }],
    publicPage: true, profileComplete: true,
    audienceShots: [{
      id: "shot-proof-1", at: nowIso, contentType: "image/png", bytes: 74841,
      storageRef: "audshot:creator-proof:shot-proof-1",
      status: "pending_confirm", readStatus: "ok", readReason: null,
      read: { totalFollowers: 12480, cities: CITIES },
      readAt: nowIso, model: "gemini-3.8-flash",
      confirmedAt: null, confirmedCities: null, confirmedTotalFollowers: null,
    }],
  },
});
await store.set("audshot:creator-proof:shot-proof-1", {
  contentType: "image/png", dataBase64: knownB64, bytes: 74841,
  userId: "creator-proof", uploadedAt: nowIso, uploadedBy: "creator-proof",
});
console.log("seeded", DB_PATH);

// Build -328 additions: Emma (audience card EMPTY state: local %
// self-reported, no screenshot on file) and Maya's completed
// booking + post (post-insights upload card on My Visits).
await store.set("email:emma@proof.test", { userId: "creator-proof2" });
await store.set("user:creator-proof2", {
  id: "creator-proof2", role: "creator", name: "Emma Cole", email: "emma@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach", city: "Virginia Beach",
  creator: {
    handle: "emmaeats757",
    categories: CREATOR_CATEGORIES.slice(0, 2),
    bio: "Virginia Beach brunch and coffee creator.",
    followerCount: 8200, audienceStack: { instagram: 8200 }, totalAudience: 8200,
    localAudiencePct: 40, localAudienceSource: "Self-reported", localAudienceAsOf: "2026-12-01",
    audienceMarkets: [], publicPage: true, profileComplete: true,
  },
});
await store.set("user:business-proof", {
  id: "business-proof", role: "business", name: "Bella Notte", email: "owner@proof.test", status: "approved",
  market: "Virginia Beach", business: { businessName: "Bella Notte" },
});
await store.set("booking:booking-proof-1", {
  id: "booking-proof-1", creatorId: "creator-proof", businessId: "business-proof",
  businessName: "Bella Notte", creatorName: "Maya Reyes",
  market: "Virginia Beach", title: "Dinner visit", status: "redeemed",
  redeemedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
  postDeadline: new Date(Date.now() + 86400000).toISOString(),
  platformRequired: "instagram", compCostEntry: { amount: 150 },
});
await store.set("post:post-proof-1", {
  id: "post-proof-1", bookingId: "booking-proof-1", creatorId: "creator-proof", businessId: "business-proof",
  url: "https://www.instagram.com/reel/PROOF123/", platform: "Instagram",
  caption: "The rigatoni worth driving across town for.",
  createdAt: new Date(Date.now() - 86400000).toISOString(), insightsShots: [],
});
console.log("seeded-328 extras");
