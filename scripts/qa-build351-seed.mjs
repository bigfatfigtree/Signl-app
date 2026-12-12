#!/usr/bin/env node
// Seed for Build -351 (affiliate toggle + national brief/matches/
// book-set): one verified, active NATIONAL brand (Tropic Fixture,
// website + logo on file, publish gate stored OFF so campaigns go
// straight to open), and three approved creators with finished
// profiles:
//   Maya Sol  (Nashville) affiliate OPEN, 80k stacked audience,
//             confirmed fresh -350 demographics (45% in 25-34,
//             68% women), Nashville local share 40%.
//   Ben Cole  (Nashville) affiliate CLOSED, 8k audience, no
//             demographics shared.
//   Cleo Ray  (Miami)     affiliate OPEN, 35k audience, no
//             demographics shared.
// Passwords: brand BrandPass!351, creators CreatorPass!351.
// Run: node scripts/qa-build351-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build351-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");

const now = new Date();
const iso = (d) => d.toISOString();
const daysAgo = (n) => new Date(now.getTime() - n * 86400000);
const pw = (password) => { const { salt, hash } = auth.hashPassword(password); return { passwordSalt: salt, passwordHash: hash }; };

await store.set("config:markets", { flags: {} });
await store.set("config:nationalPublishGate", { hold: false, state: "off", updatedAt: iso(now), updatedBy: "seed-351" });

await store.set("email:brand351@fixtures.dev", { userId: "brand-351" });
await store.set("user:brand-351", {
  id: "brand-351", role: "business", name: "Tropic Fixture", email: "brand351@fixtures.dev",
  ...pw("BrandPass!351"),
  status: "approved", market: "National", city: "", country: "United States",
  createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)),
  business: {
    scope: "national", businessName: "Fixture Nutrition Inc", brandName: "Tropic Fixture",
    website: "https://tropicfixture.example.com", logoUrl: "/assets/logo.png",
    brandAbout: "Liquid vitamins and daily wellness drinks, sold from our own online store.",
    about: "Liquid vitamins and daily wellness drinks, sold from our own online store.",
    verifiedAt: iso(daysAgo(10)), accessState: "active", focusMarkets: ["Nashville"],
    planId: null, plan: null,
  },
});

function creator(id, email, name, market, city, c) {
  return store.set(`user:${id}`, {
    id, role: "creator", name, email, ...pw("CreatorPass!351"),
    status: "approved", market, city, country: "United States",
    createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
    creator: c,
  }).then(() => store.set(`email:${email}`, { userId: id }));
}

const cats = CREATOR_CATEGORIES.slice(0, 3);
await creator("creator-a351", "maya351@fixtures.dev", "Maya Sol", "Nashville", "Nashville", {
  handle: "mayasol", categories: cats, compCategories: [],
  bio: "Nashville wellness creator. Morning routines, honest reviews.",
  pitchLine: "Wellness that fits a real morning.",
  followerCount: 60000,
  audienceStack: { instagram: 60000, tiktok: 20000 },
  totalAudience: 80000,
  localAudiencePct: 40, localAudienceSource: "Instagram screenshot", localAudienceAsOf: iso(daysAgo(2)),
  audienceMarkets: [{ market: "Nashville", pct: 40, active: true }],
  platformLocalPct: { instagram: 40 },
  compOpen: true, couponOpen: true, paidRate: 300, affiliateOpen: true,
  audienceDemographics: {
    source: "screenshot", platform: "instagram", capturedAt: iso(daysAgo(2)), confirmedAt: iso(daysAgo(2)), shotId: "demshot-351-a",
    ageBands: { "18-24": 20, "25-34": 45, "35-44": 20, "45-54": 15 },
    gender: { women: 68, men: 32 }, peakWindows: [{ days: "Tue-Thu", hours: "6 PM-9 PM" }],
  },
});
await creator("creator-b351", "ben351@fixtures.dev", "Ben Cole", "Nashville", "Nashville", {
  handle: "bencole", categories: [CREATOR_CATEGORIES[4] || cats[0]], compCategories: [],
  bio: "Nashville gadgets and gear.",
  pitchLine: "Gear, tested on camera.",
  followerCount: 8000,
  audienceStack: { instagram: 8000 },
  totalAudience: 8000,
  localAudiencePct: 30, localAudienceSource: "Self-reported", localAudienceAsOf: iso(daysAgo(5)),
  audienceMarkets: [{ market: "Nashville", pct: 30, active: true }],
  platformLocalPct: { instagram: 30 },
  compOpen: true, couponOpen: true, paidRate: 120, affiliateOpen: false,
});
await creator("creator-c351", "cleo351@fixtures.dev", "Cleo Ray", "Miami", "Miami", {
  handle: "cleoray", categories: cats, compCategories: [],
  bio: "Miami food and wellness, in English and Spanish.",
  pitchLine: "Miami flavor, honest takes.",
  followerCount: 30000,
  audienceStack: { instagram: 30000, youtube: 5000 },
  totalAudience: 35000,
  localAudiencePct: 25, localAudienceSource: "Self-reported", localAudienceAsOf: iso(daysAgo(3)),
  audienceMarkets: [{ market: "Miami", pct: 25, active: true }],
  platformLocalPct: { instagram: 25 },
  compOpen: true, couponOpen: true, paidRate: 200, affiliateOpen: true,
});

console.log("seeded build-351 fixtures into", DB_PATH);
