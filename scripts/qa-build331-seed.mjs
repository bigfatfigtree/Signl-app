#!/usr/bin/env node
// Build -331 QA seed: fixture accounts only, in a throwaway
// local file DB for the rendered-QA run. A Nashville partner
// (password login), the hand-computed Nashville creator roster
// from verify-build331 (12,000 / 8,000 / 2,000 local followers,
// 22,000 combined), and one Nashville business record.
// Run: node scripts/qa-build331-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build331-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { salt, hash } = auth.hashPassword("KitProof!331");

const mkCreator = (id, over) => Object.assign({
  id, role: "creator", status: "approved", name: id, market: "Nashville", email: `${id}@proof.test`,
  creator: { categories: ["Food"], localAudiencePct: 80, audienceStack: { instagram: 10000, tiktok: 5000 }, paidRate: 250 },
}, over || {});

await store.set("user:partner-qa331", {
  id: "partner-qa331", role: "partner", status: "approved", name: "Nash Media Partner", email: "partner@proof.test",
  passwordHash: hash, passwordSalt: salt,
  partner: { name: "Nash Media", code: "nash-media", markets: ["Nashville"], sharePct: 65, status: "active" },
});
await store.set("email:partner@proof.test", { userId: "partner-qa331" });
await store.set("user:nash-1", mkCreator("nash-1", { name: "Nash Eats" }));
await store.set("user:nash-2", mkCreator("nash-2", {
  name: "Beach To Broadway", market: "Virginia Beach",
  creator: { categories: ["Lifestyle"], localAudiencePct: 70, audienceStack: { instagram: 20000 }, audienceMarkets: [{ market: "Nashville", pct: 40 }] },
}));
await store.set("user:nash-3", mkCreator("nash-3", {
  name: "Legacy Local",
  creator: { categories: ["Music"], localAudiencePct: 50, followerCount: 4000 },
}));
await store.set("user:biz-nash", {
  id: "biz-nash", role: "business", status: "approved", name: "Hot Chicken Place", market: "Nashville", email: "owner@proof.test",
  business: { businessName: "Hot Chicken Place", category: "Restaurants & Dining" },
});
console.log("seeded", DB_PATH);
