#!/usr/bin/env node
// Seed for the Build -450 Share Kit edit-round-trip QA.
// Two fixture creators, mirroring the -448 kit fixtures:
//   Kit Alpha, Miami  (@kitalpha) IG 14,200 + TikTok 6,500 = 20,700, 38% local
//   Kit Beta,  Austin (@kitbeta)  IG 5,200 + YouTube 3,100 = 8,300, 44% local
// Run: node scripts/qa-build450-kit-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build450-kit-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");

const PW = "KitProof!450";
const { salt, hash } = auth.hashPassword(PW);
const D1 = "2026-11-01T00:00:00.000Z";

function mkUser(id, email, name, handle, city, photoUrl, stack, total, pct, rank) {
  return {
    id, role: "creator", email, name,
    passwordSalt: salt, passwordHash: hash, status: "approved",
    market: city, city, createdAt: D1, updatedAt: D1,
    creator: {
      handle,
      categories: ["Food + Local Life"],
      localAudiencePct: pct,
      publicPage: true,
      audienceStack: stack,
      totalAudience: total,
      followerCount: total,
      hasPhoto: true,
      photoUrl,
      foundingNeighbor: { rank, checkedCount: 47, market: city, localPct: pct, extrapolated: false, lockedAt: D1 },
    },
  };
}

const alpha = mkUser("kit-alpha", "alpha@kit450.dev", "Kit Alpha", "kitalpha", "Miami",
  "/assets/demo-creators/delladoes615-1.jpg", { instagram: 14200, tiktok: 6500 }, 20700, 38, 12);
const beta = mkUser("kit-beta", "beta@kit450.dev", "Kit Beta", "kitbeta", "Austin",
  "/assets/demo-creators/gracetembostyle-1.jpg", { instagram: 5200, youtube: 3100 }, 8300, 44, 30);

await store.set(`user:${alpha.id}`, alpha);
await store.set(`email:${alpha.email}`, { userId: alpha.id });
await store.set(`user:${beta.id}`, beta);
await store.set(`email:${beta.email}`, { userId: beta.id });
// The public payload's photoUrl is /api/users/<id>/photo, served
// from a photo:{userId} record ({contentType, dataBase64}). Seed
// both covers from the demo asset each fixture points at.
for (const u of [alpha, beta]) {
  const bytes = fs.readFileSync(new URL(`../public${u.creator.photoUrl}`, import.meta.url));
  await store.set(`photo:${u.id}`, { contentType: "image/jpeg", dataBase64: bytes.toString("base64") });
}
console.log("qa-build450 kit seed written to", DB_PATH, "password:", PW);
