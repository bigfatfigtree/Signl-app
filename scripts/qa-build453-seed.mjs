#!/usr/bin/env node
// Seed for Build -453 QA: the market-status bundle. Four accounts
// in Richmond, a listed market that is NOT live (config:markets
// carries no flags, so nothing is live):
//   cr453-approved   approved creator, complete profile, photo
//   cr453-pending    pending creator, nothing filled in yet
//   biz453-approved  approved local founding business
//   biz453-pending   pending local founding business
// Run: node scripts/qa-build453-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build453-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");

const PW = "FixturePass!453";
const { salt, hash } = auth.hashPassword(PW);
const pw = { passwordSalt: salt, passwordHash: hash };
const D1 = "2026-12-01T00:00:00.000Z";
const cats = CREATOR_CATEGORIES.slice(0, 3);

await store.set("config:markets", { flags: {} });
async function user(id, email, rec) { await store.set(`user:${id}`, rec); await store.set(`email:${email}`, { userId: id }); }

const crApproved = {
  id: "cr453-approved", role: "creator", email: "approved453@fixtures.dev", name: "Riley Approved",
  ...pw, status: "approved", market: "Richmond", city: "Richmond", country: "United States",
  createdAt: D1, updatedAt: D1,
  creator: {
    handle: "riley453", categories: cats, compCategories: [], followerCount: 12400,
    audienceStack: { instagram: 12400 }, totalAudience: 12400, localAudiencePct: 41,
    localAudienceSource: "Self-reported", paidRate: 120, compOpen: true, hasPhoto: true,
    photoUrl: "/assets/demo-creators/delladoes615-1.jpg", profileComplete: true,
    languages: ["English"], bio: "Richmond food and local life.", neighborhood: "The Fan",
    avgViews: "3000",
  },
};
await user(crApproved.id, crApproved.email, crApproved);
const photoBytes = fs.readFileSync(new URL("../public/assets/demo-creators/delladoes615-1.jpg", import.meta.url));
await store.set(`photo:${crApproved.id}`, { contentType: "image/jpeg", dataBase64: photoBytes.toString("base64") });

const crPending = {
  id: "cr453-pending", role: "creator", email: "pending453@fixtures.dev", name: "Peyton Pending",
  ...pw, status: "pending", market: "Richmond", city: "Richmond", country: "United States",
  createdAt: D1, updatedAt: D1,
  creator: {
    handle: "peyton453", categories: ["Food + Local Life"], audienceStack: { instagram: 4200 },
    totalAudience: 4200, followerCount: 4200, localAudiencePct: 40, profileComplete: false, hasPhoto: false,
  },
};
await user(crPending.id, crPending.email, crPending);

const bizApproved = {
  id: "biz453-approved", role: "business", email: "biz453@fixtures.dev", name: "Founding Biz",
  ...pw, status: "approved", market: "Richmond", city: "Richmond", country: "United States",
  createdAt: D1, updatedAt: D1,
  business: { businessName: "Fan District Coffee", category: "Other", categories: ["Other"], accessState: "founding", plan: null, freeFirstCampaign: { state: "available", grantedAt: D1, offerId: null, bookingId: null, completedAt: null } },
};
await user(bizApproved.id, bizApproved.email, bizApproved);

const bizPending = {
  id: "biz453-pending", role: "business", email: "bizpending453@fixtures.dev", name: "Pending Biz",
  ...pw, status: "pending", market: "Richmond", city: "Richmond", country: "United States",
  createdAt: D1, updatedAt: D1,
  business: { businessName: "Carytown Books", category: "Other", categories: ["Other"], accessState: "founding", plan: null, freeFirstCampaign: { state: "available", grantedAt: D1, offerId: null, bookingId: null, completedAt: null } },
};
await user(bizPending.id, bizPending.email, bizPending);

console.log("qa-build453 seed written to", DB_PATH, "| password for all fixtures:", PW);
