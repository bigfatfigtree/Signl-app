#!/usr/bin/env node
// Build -329 seed additions: run AFTER qa-build328-seed.mjs on the
// same throwaway local DB. Adds two fixture creators for the
// public-profile hero QA:
//   - Priya (creator-proof3): has a real photo (photo: record), so
//     the has-photo hero path renders.
//   - Alexandria (creator-proof4): a long first name token and a
//     long handle, initials fallback, to prove nothing clips or
//     overflows at 390px.
// Fixture accounts only, in a local file DB the QA script deletes
// nothing from and nothing here touches any real store.
// Run: node scripts/qa-build329-seed.mjs <db-path> <photo-png-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
const PHOTO_PATH = process.argv[3];
if (!DB_PATH || !PHOTO_PATH) { console.error("usage: qa-build329-seed.mjs <db-path> <photo-png-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");
const { salt, hash } = auth.hashPassword("AudProof!327");
const nowIso = new Date().toISOString();
const photoB64 = fs.readFileSync(PHOTO_PATH).toString("base64");

await store.set("email:priya@proof.test", { userId: "creator-proof3" });
await store.set("user:creator-proof3", {
  id: "creator-proof3", role: "creator", name: "Priya Nair", email: "priya@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach", city: "Virginia Beach",
  creator: {
    handle: "priyaplates757",
    categories: CREATOR_CATEGORIES.slice(0, 2),
    bio: "Virginia Beach baker and brunch creator.",
    followerCount: 31000, audienceStack: { instagram: 31000 }, totalAudience: 31000,
    localAudiencePct: 62, localAudienceSource: "Self-reported", localAudienceAsOf: "2026-12-01",
    publicPage: true, profileComplete: true, hasPhoto: true, photoCount: 1, photoUploadedAt: nowIso,
  },
});
await store.set("photo:creator-proof3", {
  contentType: "image/png", dataBase64: photoB64,
  bytes: fs.statSync(PHOTO_PATH).size, uploadedAt: nowIso,
});

await store.set("email:alexandria@proof.test", { userId: "creator-proof4" });
await store.set("user:creator-proof4", {
  id: "creator-proof4", role: "creator", name: "Alexandria-Konstantina Featherstonehaugh", email: "alexandria@proof.test",
  passwordHash: hash, passwordSalt: salt, status: "approved",
  market: "Virginia Beach", city: "Virginia Beach",
  creator: {
    handle: "alexandria.eats.and.travels.vb",
    categories: CREATOR_CATEGORIES.slice(0, 2),
    bio: "Virginia Beach food and travel creator with a very long name and an even longer handle, here to prove the hero wraps instead of clipping.",
    followerCount: 152000, audienceStack: { instagram: 152000 }, totalAudience: 152000,
    localAudiencePct: 88, localAudienceSource: "Self-reported", localAudienceAsOf: "2026-12-01",
    publicPage: true, profileComplete: true,
  },
});
console.log("seeded-329 extras", DB_PATH);
