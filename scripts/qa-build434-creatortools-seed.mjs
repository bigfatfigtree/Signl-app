#!/usr/bin/env node
// Seed for the INDEPENDENT Creator Tools rendered QA (Build -434).
//   A. Founding creator (Raleigh, market NOT live) WITH a full
//      dashboard-shape audit: named 0 of 9, per-question 0/3 x3,
//      Google 0 of 3, checks 2 of 7 (canonical labels; name-field
//      and bio TODO with evidence notes, contact + handle-search
//      PASS, one check "unknown"), winner @raleighwanderlust
//      7 of 9, patterns, 3 fixes (first = name field), local
//      {pct: 18} with the estimate method line as basis. Plus an
//      OLDER ready auditreq WITHOUT data (history, date only).
//      Email + handle indexes present.
//   B. Founding creator with NO audit (empty state).
//   C. Creator whose only audit is fragment-only (data null).
//   D. LIVE-market creator (Nashville flagged live in
//      config:markets) with data, for the live shell.
//   Plus one business login (desktop rail negative check).
// Run: node scripts/qa-build434-creatortools-seed.mjs <db-path>
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build434-creatortools-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");

const PW = "GeoProof!434";
const { salt, hash } = auth.hashPassword(PW);
const D1 = "2026-11-01T00:00:00.000Z";
const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

async function addUser(u) {
  await store.set(`user:${u.id}`, u);
  await store.set(`email:${u.email}`, { userId: u.id });
}
const creator = (id, email, name, handle, extra) => ({
  id, role: "creator", email, name, passwordSalt: salt, passwordHash: hash,
  status: "approved", createdAt: D1, updatedAt: D1,
  creator: { handle, categories: ["Lifestyle"], localAudiencePct: null, publicPage: true, audienceStack: { instagram: 5000 }, totalAudience: 5000, followerCount: 5000 },
  ...extra,
});
async function addAudit(rec, withIndexesFor) {
  await store.set(`auditreq:${rec.id}`, rec);
  if (withIndexesFor) {
    const ids = withIndexesFor; // oldest first, newest last
    await store.set(`auditbyemail:${sha256(rec.email)}`, { ids, updatedAt: rec.readyAt || rec.createdAt });
    await store.set(`auditbyhandle:${rec.handle.replace(/^@/, "").toLowerCase()}`, { ids, updatedAt: rec.readyAt || rec.createdAt });
  }
}

// ---------- A: full audit ----------
const dataA = {
  named: 0, runsOk: 9, googlePageOne: 0, googleSearches: 3,
  perQuestion: [
    { prompt: "Best lifestyle creators in Raleigh", namedIn: 0, runs: 3 },
    { prompt: "Who should a Raleigh brand hire for a local launch", namedIn: 0, runs: 3 },
    { prompt: "Raleigh creators with a local audience", namedIn: 0, runs: 3 },
  ],
  googleQueries: [
    { q: "Raleigh lifestyle creator for hire", appears: false },
    { q: "best Raleigh influencers for brands", appears: false },
    { q: "hire a creator in Raleigh NC", appears: false },
  ],
  winners: [
    { handle: "@raleighwanderlust", name: "Raleigh Wanderlust", count: 7, of: 9 },
    { handle: "@triangleeats", name: "Triangle Eats", count: 4, of: 9 },
  ],
  patterns: [
    "The creators named most often carry Raleigh in the name field search reads first.",
    "Winners post local guides every week and name the neighborhood in the caption.",
    "Every winner has one contact route a brand can find in under ten seconds.",
  ],
  fixes: [
    { title: "Add Raleigh to your name field", body: "Your name field reads Aria Raleigh with no city in it. Add Raleigh to the Name field on Instagram and TikTok, not the username." },
    { title: "Put Raleigh in the first line of your bio", body: "One line naming Raleigh as your base gives search and AI a direct location signal to match." },
    { title: "Name the place in your next three local posts", body: "Add the location tag and name the neighborhood in the caption on posts that are truly about where you live." },
  ],
  checks: [
    { label: "City in bio", status: "todo", note: "No bio naming Raleigh was confirmed on the profiles read for this check. One line naming Raleigh as your base gives search and AI a direct location signal." },
    { label: "City in name field", status: "todo", note: "Your name fields read Aria Raleigh and Aria in Raleigh Life, with no city. The name field is what platform search indexes, so a brand searching by city does not find you through it." },
    { label: "Handle consistency", status: "todo", note: "You use @aria434 on Instagram and TikTok, but an older page still points to @ariaraleigh. Older pointers split the trail a brand follows." },
    { label: "Display name consistency", status: "unknown", note: "Your social display names could not all be confirmed in this check, so this one is marked not checked rather than guessed." },
    { label: "Contact route under 10 seconds", status: "pass", note: "Your About page lists your email directly, and the same route appears on your link page. Found in under 10 seconds." },
    { label: "Location signals in recent content", status: "todo", note: "The recent posts sampled were framed worldwide, with no Raleigh location tag or Raleigh place named. Tags and local names in captions build the local signal over time." },
    { label: "Handle search cleanliness", status: "pass", note: "Searching @aria434 exactly returned your own profiles and pages first. No other creator with a similar handle appeared ahead of you." },
  ],
  local: { pct: 18, basis: "An estimate, from the location signals in your public follower and engagement data, the same method Magpie uses across the platform." },
  controlNote: "",
};
await addUser(creator("ct-a", "a-ct@b434.dev", "Aria Raleigh", "aria434", {
  market: "Raleigh", city: "Raleigh",
  creator: { handle: "aria434", categories: ["Lifestyle"], localAudiencePct: null, publicPage: true, audienceStack: { instagram: 5000 }, totalAudience: 5000, followerCount: 5000, paidRate: 250 },
}));
const auditAOld = {
  id: "audit-a-old", name: "Aria Raleigh", handle: "aria434", city: "Raleigh", niche: "Lifestyle",
  email: "a-ct@b434.dev", status: "ready", createdAt: "2026-12-05T10:00:00.000Z",
  readyAt: "2026-12-05T11:00:00.000Z", fragment: "<p>An earlier check, saved before the in-dashboard breakdown existed.</p>", source: "site",
};
const auditANew = {
  id: "audit-a-new", name: "Aria Raleigh", handle: "aria434", city: "Raleigh", niche: "Lifestyle",
  email: "a-ct@b434.dev", status: "ready", createdAt: "2026-12-16T10:00:00.000Z",
  readyAt: "2026-12-16T11:00:00.000Z", fragment: null, data: dataA, source: "site",
};
await addAudit(auditAOld, null);
await addAudit(auditANew, [auditAOld.id, auditANew.id]);

// ---------- B: no audit ----------
await addUser(creator("ct-b", "b-ct@b434.dev", "Bea Noaudit", "bea434", {
  market: "Raleigh", city: "Raleigh",
  creator: { handle: "bea434", categories: ["Food & Drink"], localAudiencePct: null, publicPage: true, audienceStack: { instagram: 3200 }, totalAudience: 3200, followerCount: 3200 },
}));

// ---------- C: fragment only ----------
await addUser(creator("ct-c", "c-ct@b434.dev", "Cora Frag", "cora434", {
  market: "Raleigh", city: "Raleigh",
  creator: { handle: "cora434", categories: ["Travel"], localAudiencePct: null, publicPage: true, audienceStack: { instagram: 4100 }, totalAudience: 4100, followerCount: 4100 },
}));
const fragC = {
  id: "audit-c-frag", name: "Cora Frag", handle: "cora434", city: "Raleigh", niche: "Travel",
  email: "c-ct@b434.dev", status: "ready", createdAt: "2026-12-08T10:00:00.000Z",
  readyAt: "2026-12-08T11:00:00.000Z",
  fragment: "<h3>Your visibility check</h3><p>We asked Gemini the three questions brands ask about travel creators in Raleigh, three times each. Gemini named you in 0 of 9 answers, and you were not on page one of the 3 Google buyer searches.</p><p>The creators named instead carry their city in the places search reads first. Your full report was saved here before the in-dashboard breakdown existed.</p>",
  source: "site",
};
await addAudit(fragC, [fragC.id]);

// ---------- D: live market (Nashville) ----------
await store.set("config:markets", { flags: { Nashville: true }, updatedAt: D1 });
await addUser(creator("ct-d", "d-ct@b434.dev", "Dana Live", "dana434", {
  market: "Nashville", city: "Nashville",
  creator: { handle: "dana434", categories: ["Music"], localAudiencePct: null, publicPage: true, audienceStack: { instagram: 8000 }, totalAudience: 8000, followerCount: 8000 },
}));
const dataD = JSON.parse(JSON.stringify(dataA));
dataD.local = { pct: 22, basis: "An estimate, from the location signals in your public follower and engagement data, the same method Magpie uses across the platform." };
const auditD = {
  id: "audit-d-new", name: "Dana Live", handle: "dana434", city: "Nashville", niche: "Music",
  email: "d-ct@b434.dev", status: "ready", createdAt: "2026-12-16T10:00:00.000Z",
  readyAt: "2026-12-16T11:00:00.000Z", fragment: null, data: dataD, source: "site",
};
await addAudit(auditD, [auditD.id]);

// ---------- business (rail negative check) ----------
await addUser({ id: "biz-434", role: "business", email: "biz@b434.dev", name: "Biz Owner", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, business: { businessName: "Sunrise Bakery", category: "Bakery", neighborhood: "The Gulch", city: "Nashville", about: "A neighborhood bakery on the corner." } });

console.log("qa-build434-creatortools seed written to", DB_PATH);
