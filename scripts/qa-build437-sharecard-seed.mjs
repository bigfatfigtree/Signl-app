#!/usr/bin/env node
// Seed for the Build -437 Share Card rendered QA.
// Maya Torres, Nashville: the approved concept persona.
// IG 14,200 + TikTok 7,100 = 21,300 total; localAudiencePct
// 39.4 -> local reach 8,392; founding rank 12 locked.
// Run: node scripts/qa-build437-sharecard-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build437-sharecard-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");

const PW = "GeoProof!437";
const { salt, hash } = auth.hashPassword(PW);
const D1 = "2026-11-01T00:00:00.000Z";

const maya = {
  id: "sc-maya", role: "creator", email: "maya@b437.dev", name: "Maya Torres",
  passwordSalt: salt, passwordHash: hash, status: "approved",
  market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1,
  creator: {
    handle: "mayacreates",
    categories: ["Food + Local Life"],
    localAudiencePct: 39.4,
    publicPage: true,
    audienceStack: { instagram: 14200, tiktok: 7100 },
    totalAudience: 21300,
    followerCount: 21300,
    hasPhoto: false,
    photoUrl: "/assets/demo-creators/delladoes615-1.jpg",
    foundingNeighbor: { rank: 12, checkedCount: 47, market: "Nashville", localPct: 39.4, extrapolated: false, lockedAt: D1 },
  },
};
await store.set(`user:${maya.id}`, maya);
await store.set(`email:${maya.email}`, { userId: maya.id });
console.log("qa-build437-sharecard seed written to", DB_PATH);
