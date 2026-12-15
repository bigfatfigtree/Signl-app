#!/usr/bin/env node
// Seed for Build -386 (two-switch national activation, dormant):
// publish gate stored ON, NO config:nationalActivation record
// (absent = OFF), zero markets live.
//   National brand (verified, active), Miami creator (approved,
//   finished profile), Miami pending creator (unfinished),
//   Miami music business (scope market, musicSetting false at
//   seed; the suite turns it on through PATCH /me/profile),
//   Miami plain local business (no music setting).
// Password for every fixture account: FixturePass!386
// Run: node scripts/qa-build386-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build386-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");
const now = new Date(); const iso = (d) => d.toISOString(); const daysAgo = (n) => new Date(now.getTime() - n * 86400000);
const pw = (p) => { const { salt, hash } = auth.hashPassword(p); return { passwordSalt: salt, passwordHash: hash }; };
const PW = "FixturePass!386";
await store.set("config:markets", { flags: {} });
await store.set("config:nationalPublishGate", { hold: true, state: "on", updatedAt: iso(now), updatedBy: "seed-386" });
// NOTE: deliberately NO config:nationalActivation record.
async function user(id, email, rec) { await store.set(`user:${id}`, rec); await store.set(`email:${email}`, { userId: id }); }
await user("brand-386", "brand386@fixtures.dev", {
  id: "brand-386", role: "business", name: "Tropic Fixture", email: "brand386@fixtures.dev", ...pw(PW),
  status: "approved", market: "National", city: "", country: "United States", createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)),
  business: { scope: "national", businessName: "Fixture Nutrition Inc", brandName: "Tropic Fixture", website: "https://tropicfixture.example.com", logoUrl: "/assets/logo.png", brandAbout: "Liquid vitamins, sold from our own online store.", about: "Liquid vitamins, sold from our own online store.", verifiedAt: iso(daysAgo(10)), accessState: "active", focusMarkets: ["Miami"], planId: null, plan: null },
});
const cats = CREATOR_CATEGORIES.slice(0, 3);
await user("creator-miami386", "miami386@fixtures.dev", {
  id: "creator-miami386", role: "creator", name: "Cleo Ray", email: "miami386@fixtures.dev", ...pw(PW),
  status: "approved", market: "Miami", city: "Miami", country: "United States", createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
  creator: { handle: "cleoray386", categories: cats, compCategories: [], bio: "Miami food and wellness.", pitchLine: "Miami flavor, honest takes.", followerCount: 30000, audienceStack: { instagram: 30000, youtube: 5000 }, totalAudience: 35000, localAudiencePct: 25, localAudienceSource: "Self-reported", localAudienceAsOf: iso(daysAgo(3)), audienceMarkets: [{ market: "Miami", pct: 25, active: true }], platformLocalPct: { instagram: 25 }, compOpen: true, couponOpen: true, paidRate: 200, affiliateOpen: true },
});
await user("creator-pending386", "pending386@fixtures.dev", {
  id: "creator-pending386", role: "creator", name: "Paz Pending", email: "pending386@fixtures.dev", ...pw(PW),
  status: "pending", market: "Miami", city: "Miami", country: "United States", createdAt: iso(daysAgo(2)), updatedAt: iso(daysAgo(1)),
  creator: { handle: "pazpending386", categories: cats, compCategories: [] },
});
await user("biz-music386", "music386@fixtures.dev", {
  id: "biz-music386", role: "business", name: "Miami Music Co", email: "music386@fixtures.dev", ...pw(PW),
  status: "approved", market: "Miami", city: "Miami", country: "United States", createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)),
  business: { scope: "market", musicSetting: false, businessName: "Miami Music Co", brandName: "Miami Music Co", category: "Other", website: "https://miamimusic.example.com", logoUrl: "/assets/logo.png", about: "A Miami music company.", brandAbout: "A Miami music company.", verifiedAt: iso(daysAgo(10)), accessState: "active", planId: null, plan: null },
});
await user("biz-local386", "local386@fixtures.dev", {
  id: "biz-local386", role: "business", name: "Miami Local Shop", email: "local386@fixtures.dev", ...pw(PW),
  status: "approved", market: "Miami", city: "Miami", country: "United States", createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)),
  business: { scope: "market", businessName: "Miami Local Shop", brandName: "Miami Local Shop", category: "Other", website: "https://miamilocal.example.com", logoUrl: "/assets/logo.png", about: "A Miami shop.", verifiedAt: iso(daysAgo(10)), accessState: "active", planId: null, plan: null },
});
console.log("seeded build-386 fixtures into", DB_PATH);
