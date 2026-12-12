#!/usr/bin/env node
// Build -332 QA seed: fixture accounts only, in a throwaway
// local DB. One seller (partner), one creator with a $300 paid
// rate, and three approved active businesses in Virginia Beach.
// Run: node scripts/qa-build332-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build332-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { salt, hash } = auth.hashPassword("BundleProof!332");
const nowIso = new Date().toISOString();

await store.set("config:markets", { flags: { "Virginia Beach": true } });
async function seedUser(rec) {
  await store.set(`email:${rec.email}`, { userId: rec.id });
  await store.set(`user:${rec.id}`, { passwordHash: hash, passwordSalt: salt, status: "approved", createdAt: nowIso, updatedAt: nowIso, ...rec });
}
await seedUser({ id: "seller-332", role: "partner", name: "Pat Seller", email: "seller@proof.test", market: "Virginia Beach", partner: { name: "Proof Media", code: "PROOF332", type: "media", markets: ["Virginia Beach"], status: "active", agreementStatus: "signed", demo: false } });
await seedUser({ id: "creator-332", role: "creator", name: "Maya Reyes", email: "maya@proof.test", market: "Virginia Beach", city: "Virginia Beach", creator: { handle: "mayabites757", categories: ["Food & Drink"], bio: "Virginia Beach food creator.", followerCount: 12000, audienceStack: { instagram: 12000 }, totalAudience: 12000, localAudiencePct: 62, paidRate: 300, profileComplete: true, publicPage: true } });
const biz = (id, name) => seedUser({ id, role: "business", name, email: `${id}@proof.test`, market: "Virginia Beach", city: "Virginia Beach", business: { businessName: name, category: "Food & Drink", plan: "self-service", accessState: "active" } });
await biz("biz1-332", "Bella Notte");
await biz("biz2-332", "Coastal Tacos");
await biz("biz3-332", "Harbor Bakery");
console.log("seeded-332", DB_PATH);
