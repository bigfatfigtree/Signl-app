#!/usr/bin/env node
// Seed for Build -353 (local business team seats + roles on both
// lanes):
//   LOCAL (Virginia Beach, market live):
//     Bella Notte (owner353) — approved, active local business
//       with an open offer and a redeemed booking.
//     Taco Truck B (other353) — a second local business with its
//       own offer, for the cross-account checks.
//     Shell accounts member353 / admin353 / member2-353 — plain
//       business accounts with nothing of their own, invited and
//       accepted through the API by the battery.
//     operator353 — runs its OWN local business (planId set):
//       the accept guard must refuse it a seat.
//     creator353 — an approved creator on the booking.
//   NATIONAL:
//     Tropic Fixture (brand353) — verified, active national
//       brand (the -351 seed shape).
//     legacy353 — a national seat member whose nseat record was
//       written BEFORE roles existed (no role field): it must
//       read as "member" and keep working.
// Passwords: OwnerPass!353 / MemberPass!353 / BrandPass!353.
// Run: node scripts/qa-build353-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build353-seed.mjs <db-path>"); process.exit(1); }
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
await store.set("config:nationalPublishGate", { hold: false, state: "off", updatedAt: iso(now), updatedBy: "seed-353" });

async function bizUser(id, email, name, password, business, market) {
  await store.set(`email:${email}`, { userId: id });
  await store.set(`user:${id}`, {
    id, role: "business", name, email, ...pw(password),
    status: "approved", market: market || "Virginia Beach", city: "Virginia Beach", country: "United States",
    createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)), business,
  });
}

// The local owner.
await bizUser("biz-owner353", "owner353@fixtures.dev", "Bella Owner", "OwnerPass!353", {
  scope: "market", businessName: "Bella Notte", category: "Restaurants",
  about: "Italian in Virginia Beach.", neighborhood: "Oceanfront", zip: "23451",
  accessState: "active", planId: null, plan: null,
});
// A second local business (cross-account checks).
await bizUser("biz-other353", "other353@fixtures.dev", "Taco Owner", "OwnerPass!353", {
  scope: "market", businessName: "Taco Truck B", category: "Restaurants",
  about: "Tacos in Virginia Beach.", accessState: "active", planId: null, plan: null,
});
// Shell accounts that will hold seats.
await bizUser("biz-member353", "member353@fixtures.dev", "Team Member", "MemberPass!353", {
  scope: "market", businessName: "Member Shell LLC", accessState: "active", planId: null, plan: null,
});
await bizUser("biz-admin353", "admin353@fixtures.dev", "Team Admin", "MemberPass!353", {
  scope: "market", businessName: "Admin Shell LLC", accessState: "active", planId: null, plan: null,
});
await bizUser("biz-member2-353", "member2-353@fixtures.dev", "Second Member", "MemberPass!353", {
  scope: "market", businessName: "Second Shell LLC", accessState: "active", planId: null, plan: null,
});
// An operating local business: the accept guard must refuse it.
await bizUser("biz-operator353", "operator353@fixtures.dev", "Own Operator", "MemberPass!353", {
  scope: "market", businessName: "Operator Own Biz", category: "Restaurants", accessState: "active", planId: "self-service", plan: "self-service",
});

// The creator on the owner's booking.
await store.set("email:creator353@fixtures.dev", { userId: "creator-353" });
await store.set("user:creator-353", {
  id: "creator-353", role: "creator", name: "Maya Reyes", email: "creator353@fixtures.dev", ...pw("MemberPass!353"),
  status: "approved", market: "Virginia Beach", city: "Virginia Beach", country: "United States",
  createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)),
  creator: {
    handle: "mayabites757", categories: CREATOR_CATEGORIES.slice(0, 2), compCategories: [],
    bio: "Virginia Beach food creator.", followerCount: 12000,
    audienceStack: { instagram: 12000 }, totalAudience: 12000,
    localAudiencePct: 78, localAudienceSource: "Self-reported", localAudienceAsOf: iso(daysAgo(3)),
    compOpen: true, paidRate: 200, profileComplete: true, hasPhoto: false,
  },
});

// The owner's records.
await store.set("offer:offer-353", {
  id: "offer-353", businessId: "biz-owner353", businessName: "Bella Notte", market: "Virginia Beach",
  category: "Restaurants", title: "Spring menu visit", status: "open", kind: "comp", lane: "open",
  spots: 2, dollarCap: 75, whatComped: "Dinner for two", createdAt: iso(daysAgo(5)), updatedAt: iso(daysAgo(5)),
});
await store.set("offer:offer-b353", {
  id: "offer-b353", businessId: "biz-other353", businessName: "Taco Truck B", market: "Virginia Beach",
  category: "Restaurants", title: "Taco Tuesday visit", status: "open", kind: "comp", lane: "open",
  spots: 2, dollarCap: 40, whatComped: "Tacos for two", createdAt: iso(daysAgo(4)), updatedAt: iso(daysAgo(4)),
});
await store.set("booking:booking-353", {
  id: "booking-353", offerId: "offer-353", businessId: "biz-owner353", businessName: "Bella Notte",
  creatorId: "creator-353", creatorName: "Maya Reyes", creatorHandle: "mayabites757",
  market: "Virginia Beach", title: "Dinner visit", status: "redeemed",
  createdAt: iso(daysAgo(3)), redeemedAt: iso(daysAgo(2)),
});

// The national brand (the -351 seed shape).
await store.set("email:brand353@fixtures.dev", { userId: "brand-353" });
await store.set("user:brand-353", {
  id: "brand-353", role: "business", name: "Tropic Fixture", email: "brand353@fixtures.dev",
  ...pw("BrandPass!353"),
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
// The legacy national seat member: seatOf set, mirror written,
// and an nseat record with NO role field (pre-roles shape).
await bizUser("biz-legacy353", "legacy353@fixtures.dev", "Legacy Member", "MemberPass!353", {
  scope: "national", seatOf: "brand-353", brandName: "Tropic Fixture", businessName: "Fixture Nutrition Inc",
  website: "https://tropicfixture.example.com", logoUrl: "/assets/logo.png",
  brandAbout: "Liquid vitamins and daily wellness drinks, sold from our own online store.",
  verifiedAt: iso(daysAgo(10)), accessState: "active", planId: null, plan: null,
}, "National");
await store.set("nseat:brand-353:legacy353@fixtures.dev", {
  businessId: "brand-353", email: "legacy353@fixtures.dev", status: "accepted",
  invitedBy: "brand-353", memberId: "biz-legacy353",
  createdAt: iso(daysAgo(9)), updatedAt: iso(daysAgo(9)), acceptedAt: iso(daysAgo(9)),
});

console.log("seeded build-353 fixtures into", DB_PATH);
