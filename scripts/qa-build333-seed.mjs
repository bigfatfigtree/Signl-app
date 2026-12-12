#!/usr/bin/env node
// Seed for the Build -333 rendered proof: Maya's campaign
// report in two states. (1) A VERIFIED visit: the booking
// checked in with a stored geo proof that verified against
// the business ZIP centroid, so the public report carries
// the Verified visit badge. (2) An UNVERIFIED visit: checked
// in, proof stored unverified (fix landed far from the
// business), so the report shows the plain checked-in line
// and no badge. Fixture records only.
// Run: node scripts/qa-build333-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build333-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");

const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const checkinIso = iso(now - 2 * 86400000 - 3600000);

await store.set("config:markets", { flags: { "Virginia Beach": true } });
await store.set("user:creator-333qa", {
  id: "creator-333qa", role: "creator", name: "Maya Reyes", email: "maya@proof.test", status: "approved",
  market: "Virginia Beach", city: "Virginia Beach", localAudiencePct: 78,
  creator: { handle: "mayabites757" },
});
await store.set("user:business-333qa", {
  id: "business-333qa", role: "business", name: "Bella Notte", email: "owner@proof.test", status: "approved",
  market: "Virginia Beach", business: { businessName: "Bella Notte", zip: "23452" },
});

async function booking(id, visitProof) {
  await store.set(`booking:${id}`, {
    id, creatorId: "creator-333qa", businessId: "business-333qa",
    businessName: "Bella Notte", creatorName: "Maya Reyes",
    market: "Virginia Beach", title: "Dinner visit", status: "redeemed",
    checkinAt: checkinIso, visitProof,
    redeemedAt: iso(now - 2 * 86400000), postDeadline: iso(now + 86400000),
    platformRequired: "instagram", compCostEntry: { amount: 150 },
  });
  await store.set(`post:post-333qa-${id}`, {
    id: `post-333qa-${id}`, bookingId: id, creatorId: "creator-333qa", businessId: "business-333qa",
    url: "https://www.instagram.com/reel/PROOF333/", platform: "instagram",
    caption: "The rigatoni worth driving across town for.",
    submittedAt: iso(now - 86400000), createdAt: iso(now - 86400000),
    views: 42000, likes: 3100, comments: 150, shares: 400, saves: 620,
    metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator" },
    snapshots: [{ at: iso(now - 86400000), source: "creator", views: 42000, likes: 3100, comments: 150, shares: 400, saves: 620 }],
    lastSnapshotAt: iso(now - 3600000), reportToken: `token-333qa-${id}`,
  });
  await store.set(`postreport:token-333qa-${id}`, { postId: `post-333qa-${id}`, createdAt: iso(now - 86400000) });
}

await booking("verified", { verified: true, distanceM: 42, at: checkinIso, method: "geo" });
await booking("unverified", { verified: false, distanceM: 21800, at: checkinIso, method: "geo" });
console.log("seeded", DB_PATH);
