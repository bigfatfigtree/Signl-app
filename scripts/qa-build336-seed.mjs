#!/usr/bin/env node
// Seed for the Build -336 rendered proof: a partner whose
// markets are Nashville (heating up) and Virginia Beach
// (thin), three Nashville creators each heating up for a
// different real reason, and one quiet Virginia Beach
// creator. The rollup runs here, exactly as the daily
// metrics-sync seam runs it, so the QA script reads the same
// precomputed radar records the surfaces serve.
// Fixture records only. Cross-check sheet (the QA script
// asserts every one of these against the rendered cards):
//   Bee Busy   @busybee336   3 completed campaigns in window
//              (posts submitted 3, 9 and 20 days ago; a 4th
//              completion 45 days ago and an open booking do
//              NOT count), 20,000 total, 50% local = 10,000
//   Nova New   @newnova336   joined 5 days ago, 24,600 total,
//              50% local = 12,300 local followers
//   Gal Grow   @growgal336   audience snapshot 30 days ago at
//              10,000 local; current 23,600 x 50% = 11,800
//              local, up 18% in 30 days
//   Quinn Quiet @quietquinn336  Virginia Beach, approved long
//              ago, no signals: the market reads thin.
// Run: node scripts/qa-build336-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build336-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const radar = require("../netlify/functions/lib/radar.js");

const DAY = 86400000;
const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const { salt, hash } = auth.hashPassword("RadarProof!336");

function creator(id, name, handle, market, createdMs, total, pct) {
  return {
    id, role: "creator", name, email: `${id}@proof.test`, status: "approved",
    market, city: market, createdAt: iso(createdMs), updatedAt: iso(createdMs),
    creator: { handle, totalAudience: total, localAudiencePct: pct, audienceStack: { instagram: total }, profileComplete: true, publicPage: true, categories: ["Food & Drink"] },
  };
}
const users = [
  creator("busybee336", "Bee Busy", "busybee336", "Nashville", NOW - 200 * DAY, 20000, 50),
  creator("newnova336", "Nova New", "newnova336", "Nashville", NOW - 5 * DAY, 24600, 50),
  creator("growgal336", "Gal Grow", "growgal336", "Nashville", NOW - 200 * DAY, 23600, 50),
  creator("quietquinn336", "Quinn Quiet", "quietquinn336", "Virginia Beach", NOW - 200 * DAY, 9000, 40),
];
for (const u of users) {
  await store.set(`user:${u.id}`, u);
  await store.set(`email:${u.email}`, { userId: u.id });
}
await store.set("user:biz336", {
  id: "biz336", role: "business", name: "Fixture Cafe", email: "cafe@proof.test", status: "approved",
  market: "Nashville", createdAt: iso(NOW - 300 * DAY), business: { businessName: "Fixture Cafe" },
});
await store.set("email:cafe@proof.test", { userId: "biz336" });

function booking(id, atMs, status) {
  return { id, creatorId: "busybee336", businessId: "biz336", market: "Nashville", status, createdAt: iso(atMs - 2 * DAY), updatedAt: iso(atMs) };
}
const bookings = [
  booking("bk336-1", NOW - 3 * DAY, "completed"),
  booking("bk336-2", NOW - 9 * DAY, "completed"),
  booking("bk336-3", NOW - 20 * DAY, "completed"),
  booking("bk336-old", NOW - 45 * DAY, "completed"),
  booking("bk336-open", NOW - 2 * DAY, "booked"),
];
for (const b of bookings) await store.set(`booking:${b.id}`, b);
for (const [pid, bid, atMs] of [["p336-1", "bk336-1", NOW - 3 * DAY], ["p336-2", "bk336-2", NOW - 9 * DAY], ["p336-3", "bk336-3", NOW - 20 * DAY]]) {
  await store.set(`post:${pid}`, { id: pid, bookingId: bid, creatorId: "busybee336", businessId: "biz336", submittedAt: iso(atMs) });
}
await store.set(`audsnap:growgal336:${iso(NOW - 30 * DAY).slice(0, 10)}`, { userId: "growgal336", at: iso(NOW - 30 * DAY), localAudience: 10000 });

await store.set("user:partner-radar336", {
  id: "partner-radar336", role: "partner", email: "partner@proof.test", name: "Rae Radar",
  passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", createdAt: iso(NOW - 90 * DAY),
  partner: { name: "Radar Media", contactName: "Rae Radar", code: "radar-media", markets: ["Nashville", "Virginia Beach"], sharePct: 65, status: "active", demo: false },
});
await store.set("email:partner@proof.test", { userId: "partner-radar336" });

const summary = await radar.runRadarRollup336({ store, nowMs: NOW });
console.log("seeded", DB_PATH, JSON.stringify(summary));
