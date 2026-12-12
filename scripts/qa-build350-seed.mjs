#!/usr/bin/env node
// Seed for the Build -350 rendered QA: Maya, an approved
// Virginia Beach creator with a CONFIRMED -327 cities record
// and a PENDING demographics screenshot read (the fixture's
// numbers: 25-34 at 41.2 the headline band, 68% women, peak
// Tue-Thu 6 PM to 9 PM), so the QA drive can land the confirm
// live and then read the strip on every business surface;
// Emma, an approved creator with nothing, for the empty
// states; a completed booking + post with a report token for
// the campaign report page. Passwords match the -328 seed.
// Run: node scripts/qa-build350-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build350-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");

const { salt, hash } = auth.hashPassword("AudProof!327");
const now = new Date();
const iso = (d) => d.toISOString();
const daysAgo = (n) => new Date(now.getTime() - n * 86400000);

const BANDS = { "13-17": 4.1, "18-24": 22.6, "25-34": 41.2, "35-44": 18.9, "45-54": 8.4, "55-64": 3.2, "65+": 1.6 };
const GENDER = { women: 68, men: 32 };
const WINDOWS = [{ days: "Tue-Thu", hours: "6 PM-9 PM" }];
const fixtureB64 = fs.readFileSync(path.join(process.cwd(), "scripts/fixtures/demographics-known-350.png")).toString("base64");

await store.set("config:markets", { flags: { "Virginia Beach": true } });
await store.set("email:maya@proof.test", { userId: "creator-proof" });
await store.set("user:creator-proof", {
  id: "creator-proof", role: "creator", name: "Maya Reyes", email: "maya@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach", city: "Virginia Beach",
  creator: {
    handle: "mayabites757",
    categories: CREATOR_CATEGORIES.slice(0, 3),
    compCategories: [],
    bio: "Virginia Beach food creator. I post the spots locals actually line up for.",
    pitchLine: "Beach bites and boardwalk favorites, posted the same day.",
    followerCount: 12480,
    audienceStack: { instagram: 12480, tiktok: 4321 },
    totalAudience: 16801,
    localAudiencePct: 62, localAudienceSource: "Instagram screenshot",
    localAudienceAsOf: iso(daysAgo(2)),
    audienceMarkets: [{ market: "Nashville", pct: 9, active: true }],
    platformLocalPct: { tiktok: 41 },
    audienceScreenshot: {
      source: "screenshot", platform: "instagram",
      capturedAt: iso(daysAgo(2)), confirmedAt: iso(daysAgo(2)), shotId: "audshot-proof-1",
      cities: [
        { city: "Virginia Beach", pct: 34.1 },
        { city: "Norfolk", pct: 18.4 },
        { city: "Chesapeake", pct: 9.6 },
      ],
      localPct: 62,
    },
    audienceVerification: {
      source: "instagram", status: "verified", verifiedAt: iso(daysAgo(2)), shotId: "audshot-proof-1",
      topCity: "Virginia Beach", topCityPct: 34.1, localPct: 62, asOf: iso(daysAgo(2)),
    },
    demographicShots: [
      {
        id: "demshot-proof-1", at: iso(daysAgo(1)), platform: "instagram",
        status: "pending_confirm",
        read: { ageBands: BANDS, gender: GENDER, peakWindows: WINDOWS },
      },
    ],
    publicPage: true, profileComplete: true,
    neighborhood: "Oceanfront",
  },
});
await store.set("demshot:creator-proof:demshot-proof-1", {
  userId: "creator-proof", shotId: "demshot-proof-1",
  contentType: "image/png", dataBase64: fixtureB64,
  at: iso(daysAgo(1)),
});

await store.set("email:emma@proof.test", { userId: "creator-proof2" });
await store.set("user:creator-proof2", {
  id: "creator-proof2", role: "creator", name: "Emma Cole", email: "emma@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach", city: "Virginia Beach",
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

await store.set("email:owner@proof.test", { userId: "business-proof" });
await store.set("user:business-proof", {
  id: "business-proof", role: "business", name: "Bella Notte", email: "owner@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach", city: "Virginia Beach",
  business: {
    businessName: "Bella Notte", categories: ["Restaurants"], plan: "growth",
    location: "Virginia Beach", publicPage: true,
  },
});

await store.set("booking:booking-proof", {
  id: "booking-proof", creatorId: "creator-proof", businessId: "business-proof",
  market: "Virginia Beach", status: "completed",
  businessName: "Bella Notte", creatorHandle: "mayabites757",
  visitAt: iso(daysAgo(9)), completedAt: iso(daysAgo(8)),
  deliverable: "One Reel and two Stories from the visit.",
});
await store.set("post:post-proof", {
  id: "post-proof", bookingId: "booking-proof", creatorId: "creator-proof",
  businessId: "business-proof", platform: "instagram",
  url: "https://www.instagram.com/reel/C8qa350proof/",
  submittedAt: iso(daysAgo(8)),
  reportToken: "qa350reporttoken",
  snapshots: [
    {
      at: iso(daysAgo(1)), source: "public",
      views: 18432, likes: 1211, comments: 86, shares: 143, saves: 97,
      reach: 15020, accountsEngaged: 1410, follows: 212,
    },
  ],
});
// The report route resolves the token through this index
// (minted with the token in production).
await store.set("postreport:qa350reporttoken", { postId: "post-proof" });
console.log("seeded creator-proof (maya), creator-proof2 (emma), business-proof (owner), booking-proof, post-proof; password AudProof!327");
