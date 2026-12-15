#!/usr/bin/env node
// Seed for Build -387 (Admin Activation tab, dormant-safe):
// gate stored ON, NO config:nationalActivation record (absent =
// OFF), zero markets live. Creators cover every override case:
//   Cleo Ray    Miami, approved, finished profile (rule eligible)
//   Uma Unfinished  Miami, approved, profile NOT finished
//   Paz Pending     Miami, pending
//   Tess Tester     Miami, approved, finished, tester
//   Nash Nash   Nashville, approved, finished (bulk target)
//   Nina Nash   Nashville, approved, NOT finished (bulk target)
//   Hank Held   Nashville, approved, finished, seeded override "off"
//   Ona On      Nashville, approved, NOT finished, seeded override "on"
//   Brand       national business (verified, active)
//   Team Viewer admin-role teammate with markets.view only
//   No View     admin-role teammate with no flags
// Password for every fixture account: FixturePass!387
// Run: node scripts/qa-build387-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build387-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");
const now = new Date(); const iso = (d) => d.toISOString(); const daysAgo = (n) => new Date(now.getTime() - n * 86400000);
const pw = (p) => { const { salt, hash } = auth.hashPassword(p); return { passwordSalt: salt, passwordHash: hash }; };
const PW = "FixturePass!387";
await store.set("config:markets", { flags: {} });
await store.set("config:nationalPublishGate", { hold: true, state: "on", updatedAt: iso(now), updatedBy: "seed-387" });
async function user(id, email, rec) { await store.set(`user:${id}`, rec); await store.set(`email:${email}`, { userId: id }); }
const cats = CREATOR_CATEGORIES.slice(0, 3);
const full = { categories: cats, compCategories: [], audienceStack: { instagram: 30000 }, totalAudience: 30000, localAudiencePct: 25, localAudienceSource: "Self-reported", audienceMarkets: [{ market: "Miami", pct: 25, active: true }] };
function creator(id, email, name, handle, market, status, extra, cextra) {
  return user(id, email, { id, role: "creator", name, email, ...pw(PW), status, market, city: market, country: "United States", createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)), ...(extra || {}), creator: { handle, ...cextra } });
}
await creator("creator-cleo387", "cleo387@fixtures.dev", "Cleo Ray", "cleoray387", "Miami", "approved", {}, { ...full, bio: "Miami food and wellness.", followerCount: 30000 });
await creator("creator-uma387", "uma387@fixtures.dev", "Uma Unfinished", "uma387", "Miami", "approved", {}, { categories: cats, audienceStack: { instagram: 9000 }, followerCount: 9000 });
await creator("creator-paz387", "paz387@fixtures.dev", "Paz Pending", "paz387", "Miami", "pending", {}, { categories: cats });
await creator("creator-tess387", "tess387@fixtures.dev", "Tess Tester", "tess387", "Miami", "approved", { tester: true }, { ...full });
await creator("creator-nash387", "nash387@fixtures.dev", "Nash Nash", "nash387", "Nashville", "approved", {}, { ...full, audienceMarkets: [{ market: "Nashville", pct: 25, active: true }] });
await creator("creator-nina387", "nina387@fixtures.dev", "Nina Nash", "nina387", "Nashville", "approved", {}, { categories: cats, audienceStack: { instagram: 8000 }, followerCount: 8000 });
await creator("creator-hank387", "hank387@fixtures.dev", "Hank Held", "hank387", "Nashville", "approved", { nationalOverride: "off" }, { ...full, audienceMarkets: [{ market: "Nashville", pct: 25, active: true }] });
await creator("creator-ona387", "ona387@fixtures.dev", "Ona On", "ona387", "Nashville", "approved", { nationalOverride: "on" }, { categories: cats, audienceStack: { instagram: 7000 }, followerCount: 7000 });
await user("brand-387", "brand387@fixtures.dev", {
  id: "brand-387", role: "business", name: "Tropic Fixture", email: "brand387@fixtures.dev", ...pw(PW),
  status: "approved", market: "National", city: "", country: "United States", createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)),
  business: { scope: "national", businessName: "Fixture Nutrition Inc", brandName: "Tropic Fixture", website: "https://tropicfixture.example.com", logoUrl: "/assets/logo.png", brandAbout: "Liquid vitamins.", about: "Liquid vitamins.", verifiedAt: iso(daysAgo(10)), accessState: "active", focusMarkets: ["Miami"], planId: null, plan: null },
});
await user("tm-view387", "tmview387@fixtures.dev", { id: "tm-view387", role: "admin", status: "approved", name: "Vic Viewer", email: "tmview387@fixtures.dev", ...pw(PW), tester: false, createdAt: iso(now), adminPerms: { super: false, flags: { "markets.view": true }, markets: null, statScopes: [], template: null, grantedBy: "seed", grantedAt: iso(now) } });
await user("tm-none387", "tmnone387@fixtures.dev", { id: "tm-none387", role: "admin", status: "approved", name: "Ned None", email: "tmnone387@fixtures.dev", ...pw(PW), tester: false, createdAt: iso(now), adminPerms: { super: false, flags: {}, markets: null, statScopes: [], template: null, grantedBy: "seed", grantedAt: iso(now) } });
console.log("seeded build-387 fixtures into", DB_PATH);
