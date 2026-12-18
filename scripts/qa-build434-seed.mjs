#!/usr/bin/env node
// Seed for Build -434 verification + rendered QA.
// Two jobs in one fixture set:
//   1. GEO COUNTS: a creator population with known geography
//      for the platformTotals126 cities/countries extension —
//      roster-market creators (one under a legacy market label),
//      unlisted creators with typed city/country, one record
//      with NO usable city or country (the gap case), plus the
//      exclusions (tester-stamped, rejected, a business).
//      Expected over the platformTotals126 population
//      (creator + approved/pending + not tester):
//        creatorsSignedUp 7
//        totalCities 5     (Nashville, London, Virginia Beach,
//                           Charlottesville, Halifax)
//        totalCountries 3  (United States, United Kingdom, Canada)
//        creatorsWithCity 6, creatorsWithoutCity 1
//        creatorsWithCountry 6, creatorsWithoutCountry 1
//      MAP TOGGLE: London carries 9,000 followers on ONE
//      creator, Nashville 2,000 across TWO — so the ranked
//      list provably re-sorts when the followers toggle flips
//      (Nashville first by creators, London first by followers).
//   2. ROLE LOGINS for the pinned-header rendered QA: one
//      approved login per role (creator, business, manager,
//      partner) plus a pending creator (the slim shell). The
//      admin is the env bootstrap account (ADMIN_EMAIL /
//      ADMIN_PASSWORD), not seeded here.
// Run: node scripts/qa-build434-seed.mjs <db-path>
import { createRequire } from "node:module";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build434-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");

export const QA434_PASSWORD = "GeoProof!434";
const { salt, hash } = auth.hashPassword(QA434_PASSWORD);
const D1 = "2026-11-01T00:00:00.000Z";

async function addUser(u) {
  await store.set(`user:${u.id}`, u);
  await store.set(`email:${u.email}`, { userId: u.id });
}
const creator = (id, email, name, handle, extra) => ({
  id, role: "creator", email, name, passwordSalt: salt, passwordHash: hash,
  createdAt: D1, updatedAt: D1,
  creator: { handle, categories: ["Food & Drink"], localAudiencePct: 55, audienceStack: { instagram: 1000 }, totalAudience: 1000, followerCount: 1000 },
  ...extra,
});

// --- geo population ---
await addUser(creator("cr-nash-434", "nash@b434.dev", "Nash Nina", "nashnina434", { status: "approved", market: "Nashville", city: "Nashville", country: "United States" }));
await addUser(creator("cr-pend-434", "pend@b434.dev", "Pend Paul", "pendpaul434", { status: "pending", market: "Nashville", city: "Nashville", country: "United States" }));
await addUser(creator("cr-lon-434", "lon@b434.dev", "Lon Lena", "lonlena434", { status: "approved", market: "London", city: "London", country: "United Kingdom", creator: { handle: "lonlena434", categories: ["Food & Drink"], localAudiencePct: 55, audienceStack: { instagram: 9000 }, totalAudience: 9000, followerCount: 9000 } }));
await addUser(creator("cr-vb-434", "vb@b434.dev", "Legacy Liv", "legacyliv434", { status: "approved", market: "Hampton Roads", city: "Norfolk", country: "United States" }));
await addUser(creator("cr-char-434", "char@b434.dev", "Char Cora", "charcora434", { status: "approved", market: "Not listed yet", city: "Charlottesville", country: "United States" }));
await addUser(creator("cr-hal-434", "hal@b434.dev", "Hal Hana", "halhana434", { status: "pending", market: "Not listed yet", city: "Halifax", country: "Canada" }));
await addUser(creator("cr-gap-434", "gap@b434.dev", "Gap Gwen", "gapgwen434", { status: "approved", market: "Not listed yet", city: "", country: "" }));
// --- exclusions ---
await addUser(creator("cr-test-434", "test@b434.dev", "Test Tess", "testtess434", { status: "approved", market: "Nashville", city: "Nashville", country: "United States", tester: true }));
await addUser(creator("cr-rej-434", "rej@b434.dev", "Rej Rena", "rejrena434", { status: "rejected", market: "London", city: "London", country: "United Kingdom" }));
// --- role logins (not creators in the count except as noted) ---
await addUser({ id: "biz-434", role: "business", email: "biz@b434.dev", name: "Biz Owner", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, business: { businessName: "Sunrise Bakery", category: "Bakery", neighborhood: "The Gulch", city: "Nashville", about: "A neighborhood bakery on the corner." } });
await addUser({ id: "mgr-434", role: "manager", email: "mgr@b434.dev", name: "Manager Main", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, manager: { agencyName: "Main Agency", contactName: "Manager Main", createdAt: D1, demo: false } });
await addUser({ id: "partner-434", role: "partner", email: "partner@b434.dev", name: "Pat Partner", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", createdAt: D1, updatedAt: D1, partner: { name: "Partner Media Co", code: "PMC434", type: "media", contactName: "Pat Partner", markets: ["Nashville"], status: "active", agreementStatus: "signed", agreementSignedAt: D1, demo: false } });

console.log("qa-build434 seed written to", DB_PATH);
