#!/usr/bin/env node
// Seed for Build -389 (Magpie Street Team door, Phase 1):
//   plain creator (approved), plain business (active, NO music
//   setting), dual-hat pair: creator side + linked business side
//   WITH the music setting on (artist kind).
// Password for every fixture account: FixturePass!389
// Run: node scripts/qa-build389-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build389-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");
const now = new Date(); const iso = (d) => d.toISOString(); const daysAgo = (n) => new Date(now.getTime() - n * 86400000);
const pw = (p) => { const { salt, hash } = auth.hashPassword(p); return { passwordSalt: salt, passwordHash: hash }; };
const PW = "FixturePass!389";
await store.set("config:markets", { flags: {} });
async function user(id, email, rec) { await store.set(`user:${id}`, rec); await store.set(`email:${email}`, { userId: id }); }
const cats = CREATOR_CATEGORIES.slice(0, 3);
await user("creator-plain389", "plaincreator389@fixtures.dev", {
  id: "creator-plain389", role: "creator", name: "Plain Creator", email: "plaincreator389@fixtures.dev", ...pw(PW),
  status: "approved", market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
  creator: { handle: "plaincreator389", categories: cats, compCategories: [], followerCount: 12000, audienceStack: { instagram: 12000 }, totalAudience: 12000, localAudiencePct: 30, localAudienceSource: "Self-reported" },
});
await user("biz-plain389", "plainbiz389@fixtures.dev", {
  id: "biz-plain389", role: "business", name: "Plain Biz", email: "plainbiz389@fixtures.dev", ...pw(PW),
  status: "approved", market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)),
  business: { businessName: "Plain Nashville Shop", category: "Other", categories: ["Other"], accessState: "active", plan: null, freeFirstCampaign: { state: "available", grantedAt: iso(daysAgo(20)), offerId: null, bookingId: null, completedAt: null } },
});
// Dual-hat pair: creator side linked to a music business side.
await user("creator-hat389", "hat389@fixtures.dev", {
  id: "creator-hat389", role: "creator", name: "June Calloway", email: "hat389@fixtures.dev", ...pw(PW),
  status: "approved", market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
  linkedAccountId: "biz-hat389", linkedAt: iso(daysAgo(10)),
  creator: { handle: "juneharbor389", categories: cats, compCategories: [], followerCount: 9000, audienceStack: { instagram: 9000 }, totalAudience: 9000, localAudiencePct: 40, localAudienceSource: "Self-reported" },
});
await user("biz-hat389", "hat389@fixtures.dev", {
  id: "biz-hat389", role: "business", name: "June Calloway", email: "hat389@fixtures.dev", ...pw(PW),
  status: "approved", market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(10)), updatedAt: iso(daysAgo(1)),
  linkedAccountId: "creator-hat389", linkedAt: iso(daysAgo(10)),
  business: { businessName: "June Harbor", category: "Other", categories: ["Other"], accessState: "active", plan: null, musicSetting: true, musicKind: "artist",
    musicProfile: { displayName: "June Harbor", contactName: "June Calloway", genre: "Americana", homeBase: "Nashville, TN", musicLinks: "Spotify", roster: [], rooms: [], dates: [{ title: "Neon Weather drops", kind: "release", date: "Fri Feb 27", city: "Nashville", venue: "" }] },
    freeFirstCampaign: { state: "available", grantedAt: iso(daysAgo(10)), offerId: null, bookingId: null, completedAt: null } },
});
// The email index keeps pointing at the first side (the standing
// dual-role rule in handleRegister).
await store.set("email:hat389@fixtures.dev", { userId: "creator-hat389" });
console.log("seeded build-389 fixtures into", DB_PATH);
