#!/usr/bin/env node
// Seed for Build -441 blue-pill-removal rendered QA.
// One approved login per in-scope role: creator (founding — carries the
// "Founding only" / "Email" pill rows), business (Applicants pill row),
// partner (teamAdmin — "In Wallet" + "Team admins" pill rows), admin.
// Run: node scripts/qa-build441-navchips-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build441-navchips-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");

const PW = "GeoProof!441";
const { salt, hash } = auth.hashPassword(PW);
const D1 = "2026-11-01T00:00:00.000Z";

async function addUser(u) {
  await store.set(`user:${u.id}`, u);
  await store.set(`email:${u.email}`, { userId: u.id });
}

await addUser({
  id: "cr-441", role: "creator", email: "creator@b441.dev", name: "Maya Torres",
  passwordSalt: salt, passwordHash: hash, status: "approved",
  market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1,
  creator: {
    handle: "mayacreates", categories: ["Food + Local Life"], localAudiencePct: 39.4,
    publicPage: true, audienceStack: { instagram: 14200, tiktok: 7100 },
    totalAudience: 21300, followerCount: 21300, hasPhoto: false,
    photoUrl: "/assets/demo-creators/delladoes615-1.jpg",
    foundingNeighbor: { rank: 12, checkedCount: 47, market: "Nashville", localPct: 39.4, extrapolated: false, lockedAt: D1 },
  },
});
await addUser({ id: "biz-441", role: "business", email: "biz@b441.dev", name: "Biz Owner", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, business: { businessName: "Sunrise Bakery", category: "Bakery", neighborhood: "The Gulch", city: "Nashville", about: "A neighborhood bakery on the corner." } });
await addUser({ id: "partner-441", role: "partner", email: "partner@b441.dev", name: "Pat Partner", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", createdAt: D1, updatedAt: D1, partner: { name: "Partner Media Co", code: "PMC441", type: "media", contactName: "Pat Partner", markets: ["Nashville"], status: "active", agreementStatus: "signed", agreementSignedAt: D1, demo: false, teamAdmin: true } });
await addUser({ id: "admin-441", role: "admin", email: "admin@b441.dev", name: "Jeff Admin", passwordSalt: salt, passwordHash: hash, status: "approved", createdAt: D1, updatedAt: D1, adminPerms: { super: true, flags: {}, markets: null, statScopes: [], template: null, grantedBy: "seed", grantedAt: D1 } });

console.log("qa-build441-navchips seed written to", DB_PATH);
