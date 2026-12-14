#!/usr/bin/env node
// Seed for Build -383 (local affiliate lane): one ACTIVE local
// business in a LIVE market (Burger Barn, Virginia Beach, with
// a website for tracked links and a staff PIN + register code
// set), a second active local business (Salad Days, for the
// cross-business refusal), and two approved Virginia Beach
// creators with finished profiles:
//   Maya Sol (handle maya383) and Ben Cole (handle ben383).
// Passwords: businesses BizPass!383, creators CreatorPass!383,
// staff PIN 2468, staff register code BRG383.
// Run: node scripts/qa-affiliate-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-affiliate-seed.mjs <db-path>"); process.exit(1); }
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

await store.set("config:markets", { flags: { "Virginia Beach": true } });

await store.set("email:burger383@fixtures.dev", { userId: "biz-burger383" });
await store.set("user:biz-burger383", {
  id: "biz-burger383", role: "business", name: "Burger Barn", email: "burger383@fixtures.dev",
  ...pw("BizPass!383"),
  status: "approved", market: "Virginia Beach", city: "Virginia Beach", country: "United States",
  createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
  business: {
    scope: "local", businessName: "Burger Barn", brandName: "Burger Barn",
    website: "https://burgerbarn383.example.com", category: "Restaurant",
    categories: ["Food & Drink"], accessState: "active", planId: null, plan: null,
  },
});
const pin383 = auth.hashPassword("2468");
await store.set("staffpin:biz-burger383", { salt: pin383.salt, hash: pin383.hash, setAt: iso(daysAgo(5)), updatedAt: iso(daysAgo(5)) });
await store.set("staffcfg:biz-burger383", { staffCode: "BRG383", epoch: 0, createdAt: iso(daysAgo(5)) });
await store.set("bizcode:BRG383", { businessId: "biz-burger383" });

await store.set("email:salad383@fixtures.dev", { userId: "biz-salad383" });
await store.set("user:biz-salad383", {
  id: "biz-salad383", role: "business", name: "Salad Days", email: "salad383@fixtures.dev",
  ...pw("BizPass!383"),
  status: "approved", market: "Virginia Beach", city: "Virginia Beach", country: "United States",
  createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
  business: {
    scope: "local", businessName: "Salad Days", brandName: "Salad Days",
    category: "Restaurant", categories: ["Food & Drink"], accessState: "active", planId: null, plan: null,
  },
});

function creator(id, email, name, handle) {
  return store.set(`user:${id}`, {
    id, role: "creator", name, email, ...pw("CreatorPass!383"),
    status: "approved", market: "Virginia Beach", city: "Virginia Beach", country: "United States",
    createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
    creator: {
      handle, categories: CREATOR_CATEGORIES.slice(0, 2), compCategories: [],
      bio: "Virginia Beach food creator.", pitchLine: "Local food, honestly posted.",
      followerCount: 12000, audienceStack: { instagram: 12000 }, totalAudience: 12000,
      localAudiencePct: 70, localAudienceSource: "Self-reported", localAudienceAsOf: iso(daysAgo(2)),
      audienceMarkets: [{ market: "Virginia Beach", pct: 70, active: true }],
      platformLocalPct: { instagram: 70 },
      compOpen: true, couponOpen: true, paidRate: 250, affiliateOpen: true,
      profileComplete: true, publicPage: true,
    },
  }).then(() => store.set(`email:${email}`, { userId: id }));
}

await creator("creator-maya383", "maya383@fixtures.dev", "Maya Sol", "maya383");
await creator("creator-ben383", "ben383@fixtures.dev", "Ben Cole", "ben383");

// --- Self-match addendum fixtures (SELF-MATCH-REVIEW S6) -----
// Two dual-account pairs, one person holding a business AND a
// creator account in Virginia Beach:
//   LINKED:   biz-dual383 <-> cr-dual383, same email, mutual
//             linkedAccountId (the strong key).
//   UNLINKED: biz-dualu383 + cr-dualu383, same email, NO link
//             on either side (the damaged-link case: the family
//             set collapses to each record's own id, so only the
//             pair check against the other side's record can
//             catch it).
// One email index can only point at one side, so it points at
// the business (the primary). The linked creator signs in via
// login + switch-side; the unlinked pair gets directly seeded
// sessions, written to <db>.sessions.json for the suite (the
// verify-selfmatch section-G pattern).
function dualCreator(id, email, name, handle, extra) {
  return store.set(`user:${id}`, {
    id, role: "creator", name, email, ...pw("CreatorPass!383"),
    status: "approved", market: "Virginia Beach", city: "Virginia Beach", country: "United States",
    createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
    ...(extra || {}),
    creator: {
      handle, categories: CREATOR_CATEGORIES.slice(0, 2), compCategories: [],
      bio: "Virginia Beach food creator.", pitchLine: "Local food, honestly posted.",
      followerCount: 9000, audienceStack: { instagram: 9000 }, totalAudience: 9000,
      localAudiencePct: 70, localAudienceSource: "Self-reported", localAudienceAsOf: iso(daysAgo(2)),
      audienceMarkets: [{ market: "Virginia Beach", pct: 70, active: true }],
      platformLocalPct: { instagram: 70 },
      compOpen: true, couponOpen: true, paidRate: 200, affiliateOpen: true,
      profileComplete: true, publicPage: true,
    },
  });
}
function dualBiz(id, email, name, website, extra) {
  return store.set(`user:${id}`, {
    id, role: "business", name, email,
    ...pw("BizPass!383"),
    status: "approved", market: "Virginia Beach", city: "Virginia Beach", country: "United States",
    createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
    ...(extra || {}),
    business: {
      scope: "local", businessName: name, brandName: name,
      website, category: "Restaurant",
      categories: ["Food & Drink"], accessState: "active", planId: null, plan: null,
    },
  }).then(() => store.set(`email:${email}`, { userId: id }));
}
await dualBiz("biz-dual383", "dual383@fixtures.dev", "Dual Diner", "https://dual383.example.com", { linkedAccountId: "cr-dual383" });
await dualCreator("cr-dual383", "dual383@fixtures.dev", "Dana Dual", "dual383", { linkedAccountId: "biz-dual383" });
await dualBiz("biz-dualu383", "dualu383@fixtures.dev", "Dual U Eats", "https://dualu383.example.com");
await dualCreator("cr-dualu383", "dualu383@fixtures.dev", "Uma Dual", "dualu383");
const sessions383 = {
  "biz-dualu383": await auth.createSession("biz-dualu383"),
  "cr-dualu383": await auth.createSession("cr-dualu383"),
};
fs.writeFileSync(DB_PATH + ".sessions.json", JSON.stringify(sessions383));
console.log("seeded", DB_PATH);
