#!/usr/bin/env node
// Build -330 QA seed: fixture-only local DB. Admin (env), one
// approved+active business, one complete creator, one completed
// booking with a post + redemption, one open offer.
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build330-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const now = Date.now(); const iso = (ms) => new Date(ms).toISOString();
fs.writeFileSync(DB_PATH, "{}");
await store.set("config:markets", { flags: { "Virginia Beach": true } });
const { salt, hash } = auth.hashPassword("ProofPass!330");
await store.set("email:maya330@proof.test", { userId: "creator-330" });
await store.set("user:creator-330", { id: "creator-330", role: "creator", name: "Maya Reyes", email: "maya330@proof.test", passwordHash: hash, passwordSalt: salt, status: "approved", market: "Virginia Beach", city: "Virginia Beach", creator: { handle: "mayabites757", categories: ["Food & Drink"], localAudiencePct: 87, localAudienceSource: "Self-reported", audienceStack: { instagram: 12000 }, totalAudience: 12000, paidRate: 200, hasPhoto: true, bio: "Virginia Beach food creator sharing the spots locals actually love." } });
await store.set("email:owner330@proof.test", { userId: "business-330" });
await store.set("user:business-330", { id: "business-330", role: "business", name: "Bella Owner", email: "owner330@proof.test", passwordHash: hash, passwordSalt: salt, status: "approved", market: "Virginia Beach", city: "Virginia Beach", business: { businessName: "Bella Notte", category: "Restaurants", about: "Italian in Virginia Beach", accessState: "active" } });
await store.set("booking:booking-330", { id: "booking-330", creatorId: "creator-330", businessId: "business-330", businessName: "Bella Notte", creatorName: "Maya Reyes", market: "Virginia Beach", title: "Dinner visit", status: "completed", redeemedAt: iso(now - 3 * 86400000), completedAt: iso(now - 86400000), compCostEntry: { amount: 150 } });
await store.set("post:post-330", { id: "post-330", bookingId: "booking-330", creatorId: "creator-330", businessId: "business-330", url: "https://www.instagram.com/reel/ABC330/", platform: "instagram", submittedAt: iso(now - 2 * 86400000), onTime: true, views: 50000, likes: 3000, comments: 120, shares: 200, saves: 400, metricSources: { views: "creator" } });
await store.set("redevent:red-330", { id: "red-330", bookingId: "booking-330", kind: "first", amount: 85, at: iso(now - 86400000) });
await store.set("offer:offer-330", { id: "offer-330", businessId: "business-330", businessName: "Bella Notte", market: "Virginia Beach", category: "Restaurants", title: "Spring menu visit", status: "open", kind: "comp", createdAt: iso(now) });
await store.set("outcome:booking-330", { bookingId: "booking-330", worthIt: "worth_it", outcomeKind: "bookings", outcomeCount: 4, confirmedAt: iso(now - 3600000), confirmedBy: "business-330" });
const tokens = { business: await auth.createSession("business-330"), creator: await auth.createSession("creator-330") };
fs.writeFileSync("/var/tmp/qa330-tokens.json", JSON.stringify(tokens));
console.log("seeded", DB_PATH);
