#!/usr/bin/env node
// Seed for the Build -334 rendered proof: Maya, an approved
// Virginia Beach creator with a redeemed dinner booking at
// Bella Notte (an active business), the booking's walk-in
// code minted through the real lib, and her post on file
// with a campaign report token. The QA script then drives
// the REAL client: Maya's booking card shows the walk-in QR
// + code, the business redeems the typed code from its own
// booking view (Walk-ins: 0 becomes 1), and the public
// campaign report shows the counted walk-in.
// Run: node scripts/qa-build334-seed.mjs <db-path>
// Writes <db-path>.walkin.json with { code, reportToken }.
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build334-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const wk = require("../netlify/functions/lib/walkin.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");

const { salt, hash } = auth.hashPassword("WalkProof!334");
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();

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
    localAudiencePct: 78, localAudienceSource: "Self-reported", localAudienceAsOf: "2026-12-01",
    audienceMarkets: [], publicPage: true, profileComplete: true,
  },
});
await store.set("email:owner@proof.test", { userId: "business-proof" });
await store.set("user:business-proof", {
  id: "business-proof", role: "business", name: "Bella Notte", email: "owner@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach",
  business: { businessName: "Bella Notte", accessState: "active" },
});
const booking = {
  id: "booking-proof-334", offerId: "offer-proof-334", businessId: "business-proof",
  businessName: "Bella Notte", creatorId: "creator-proof", creatorName: "Maya Reyes",
  creatorHandle: "mayabites757", market: "Virginia Beach", category: "Restaurant",
  title: "Dinner visit", whatComped: "Dinner for two", covers: null, dollarCap: 150,
  visitWindow: "7 days", redeemBy: iso(now + 5 * 86400000), visitDate: "",
  code: "SGNL-ABC234", codeStatus: "burned", status: "redeemed",
  createdAt: iso(now - 3 * 86400000), updatedAt: iso(now - 2 * 86400000),
  checkinAt: iso(now - 2 * 86400000), redeemedAt: iso(now - 2 * 86400000), redeemMethod: "counter_code",
  postDeadline: iso(now + 86400000),
  creatorCode: "MAYA-AB12", discountPct: 0, countedResult: "door", compCostActual: 150,
  compCostEntry: { amount: 150 }, platformRequired: "instagram",
};
await store.set(`booking:${booking.id}`, booking);
await store.set("code:SGNL-ABC234", { bookingId: booking.id });
const rec = await wk.ensureWalkinCode334(store, booking);
await store.set("post:post-proof-334", {
  id: "post-proof-334", bookingId: booking.id, creatorId: "creator-proof", businessId: "business-proof",
  url: "https://www.instagram.com/reel/PROOF334/", platform: "instagram",
  caption: "The rigatoni worth driving across town for.",
  submittedAt: iso(now - 86400000), createdAt: iso(now - 86400000),
  views: 42000, likes: 3100, comments: 150, shares: 400, saves: 620,
  metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator" },
  snapshots: [{ at: iso(now - 86400000), source: "creator", views: 42000, likes: 3100, comments: 150, shares: 400, saves: 620 }],
  reportToken: "33400000-0000-4000-8000-000000000334",
});
await store.set("postreport:33400000-0000-4000-8000-000000000334", { postId: "post-proof-334", createdAt: iso(now - 86400000) });
fs.writeFileSync(DB_PATH + ".walkin.json", JSON.stringify({ code: rec.code, codeId: rec.codeId, reportToken: "33400000-0000-4000-8000-000000000334" }, null, 2));
console.log("seeded", DB_PATH, "walk-in code", rec.code);
