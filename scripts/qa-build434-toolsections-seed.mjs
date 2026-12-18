#!/usr/bin/env node
// Seed for the Build -434 Tools package rendered QA (Business
// Tools, Roster Tools, Street Team Tools, Creator Resources).
//   bizdata@b434.dev  founding business (Raleigh) WITH a full
//                     biz audit data record (winners, 4 basics,
//                     market figures, fixes), a saved readiness
//                     state + brief, and a completed campaign
//                     with a licensed post (after-pack).
//   biznone@b434.dev  business in a LIVE market (Nashville
//                     flagged live) with NO audit: the run
//                     offer state + the live Home entry slot.
//   bizfrag@b434.dev  founding business, fragment-only audit.
//   mgr@b434.dev      manager, roster of 4: two with audit data
//                     sharing one grouped fix, one building,
//                     one with no run. Rates + brand pages set.
//   music@b434.dev    label (music setting on) with a partial
//                     release checklist saved and one campaign.
//   res@b434.dev      creator with rates set, for Resources QA.
// Run: node scripts/qa-build434-toolsections-seed.mjs <db-path>
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build434-toolsections-seed.mjs <db-path>"); process.exit(1); }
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
const bizUser = (id, email, name, business, extra) => ({
  id, role: "business", email, name, passwordSalt: salt, passwordHash: hash,
  status: "approved", createdAt: D1, updatedAt: D1, business, ...extra,
});

// ---------- Business WITH data ----------
const heroData = {
  named: 7, runsOk: 9, googleFound: 3, googleSearches: 4,
  winners: [
    { name: "Marisol Vega", count: 4, of: 9 },
    { name: "Deacon Rivers", count: 3, of: 9 },
    { name: "Priya Nair", count: 2, of: 9 },
  ],
  perQuestion: [
    { prompt: "Best bakery in Raleigh", namedIn: 3, runs: 3 },
    { prompt: "Where should I order a birthday cake in Raleigh", namedIn: 2, runs: 3 },
    { prompt: "Raleigh bakeries worth driving for", namedIn: 2, runs: 3 },
  ],
  basics: [
    { key: "own-name", label: "Your own name", status: "pass", note: "Searching Hero Bakery Raleigh brings up your site and your Google profile first and second." },
    { key: "website", label: "Your website", status: "fix", note: "Your home page is one big photo. Search finds almost no words on it: no Raleigh, no bakery, no menu in text." },
    { key: "reviews", label: "Reviews and directories", status: "pass", note: "Your name, address, and phone match on Google, Yelp, and your site. 4.8 stars across 212 Google reviews." },
    { key: "category", label: "Your category", status: "fix", note: "Your Google profile's primary category is Restaurant. Bakery is more specific and more true, and it is the term your check's questions used." },
  ],
  market: { found: 30, verified: 7, audience: 434181 },
  gap: ["The gap is not your food. It is that the creators who get named post the Raleigh bakery run every week, and your own pages give search almost nothing to read."],
  fixes: [
    { title: "Put words on your home page", body: "One short paragraph in text: what you bake, where you are, and the words Raleigh bakery. Search cannot read a photo, and right now a photo is most of the page." },
    { title: "Change your primary category to Bakery", body: "In your Google Business Profile, the primary category is the top factor in whether you show up for bakery searches. Restaurant is true. Bakery is truer." },
  ],
  controlNote: "On the control search, your own name finds you first. The problem is only the searches that do not start with your name.",
};
const bizNew = {
  id: "bizaudit-hero-new", business: "Hero Bakery", category: "Bakery", city: "Raleigh", name: "Hero Hana",
  email: "bizdata@b434.dev", website: "https://herobakery.example.com", status: "ready",
  createdAt: "2026-12-15T10:00:00.000Z", readyAt: "2026-12-15T11:00:00.000Z",
  fragment: "<p>Hero report fragment.</p>", data: heroData, source: "site",
};
const bizOld = {
  id: "bizaudit-hero-old", business: "Hero Bakery", category: "Bakery", city: "Raleigh", name: "Hero Hana",
  email: "bizdata@b434.dev", website: "https://herobakery.example.com", status: "ready",
  createdAt: "2026-12-05T10:00:00.000Z", readyAt: "2026-12-05T11:00:00.000Z",
  fragment: "<p>Old report.</p>",
  data: { named: 5, runsOk: 9, googleFound: 2, googleSearches: 4, winners: [{ name: "Marisol Vega", count: 3, of: 9 }, { name: "Tom Okafor", count: 2, of: 9 }], perQuestion: [], basics: [], market: null, gap: [], fixes: [], controlNote: null },
  source: "site",
};
await store.set(`bizauditreq:${bizNew.id}`, bizNew);
await store.set(`bizauditreq:${bizOld.id}`, bizOld);
await store.set(`bizauditbyemail:${sha256("bizdata@b434.dev")}`, { ids: [bizOld.id, bizNew.id], updatedAt: bizNew.readyAt });
await addUser(bizUser("bt-hero", "bizdata@b434.dev", "Hero Hana",
  { businessName: "Hero Bakery", category: "Bakery", city: "Raleigh", website: "https://herobakery.example.com" },
  { market: "Raleigh", city: "Raleigh" }));
await store.set("biztools:bt-hero", {
  ready: { offer: "paid", filming: "The sourdough pull at 7am", licenseAck: true, dayAck: false },
  brief: { goal: "A slow day or season", offer: "Paid booking", visit: "Brunch for two, up to $90", filming: "The sourdough pull at 7am", timing: "January, the slow weeks", notes: "Family run since 2011. Parking in back." },
});
await store.set("booking:bk-1", {
  id: "bk-1", businessId: "bt-hero", creatorId: "rc-1", creatorName: "Roster Foodie",
  title: "Bakery visit", status: "completed", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-03T00:00:00.000Z",
});
await store.set("post:post-1", {
  id: "post-1", bookingId: "bk-1", creatorId: "rc-1", businessId: "bt-hero",
  url: "https://www.instagram.com/p/TEST434/", submittedAt: "2026-12-03T00:00:00.000Z",
  license: { status: "granted", windowEndsAt: "2027-03-03T00:00:00.000Z" },
});

// ---------- Business, no audit, live market ----------
await store.set("config:markets", { flags: { Nashville: true }, updatedAt: D1 });
await addUser(bizUser("bt-none", "biznone@b434.dev", "Noaudit Nora",
  { businessName: "Nora Nails", category: "Salon", city: "Nashville", website: "" },
  { market: "Nashville", city: "Nashville" }));

// ---------- Business, fragment only ----------
const fragAudit = {
  id: "bizaudit-frag-only", business: "Frag Flowers", category: "Florist", city: "Raleigh", name: "Frag Fran",
  email: "bizfrag@b434.dev", website: "", status: "ready", createdAt: "2026-12-08T00:00:00.000Z",
  readyAt: "2026-12-08T01:00:00.000Z", fragment: "<p>Frag report fragment, saved before the breakdown existed.</p>", source: "site",
};
await store.set(`bizauditreq:${fragAudit.id}`, fragAudit);
await store.set(`bizauditbyemail:${sha256("bizfrag@b434.dev")}`, { ids: [fragAudit.id], updatedAt: fragAudit.readyAt });
await addUser(bizUser("bt-frag", "bizfrag@b434.dev", "Frag Fran",
  { businessName: "Frag Flowers", category: "Florist", city: "Raleigh", website: "" },
  { market: "Raleigh", city: "Raleigh" }));

// ---------- Manager + roster ----------
await addUser({
  id: "mgr-1", role: "manager", email: "mgr@b434.dev", name: "Mgr Mary",
  passwordSalt: salt, passwordHash: hash, status: "approved", market: "Raleigh", city: "Raleigh",
  createdAt: D1, updatedAt: D1, manager: { agencyName: "Mary Agency" },
});
const rosterCreator = (id, email, name, handle, extra) => ({
  id, role: "creator", email, name, passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Raleigh", city: "Raleigh", createdAt: D1, updatedAt: D1,
  creator: { handle, managerId: "mgr-1", ...extra },
});
await addUser(rosterCreator("rc-1", "roster1@b434.dev", "Roster Foodie", "rosterfoodie", {
  categories: ["Food"], followerCount: 10000, localAudiencePct: 40,
  paidRate: 150, licensingFee: 75, publicPage: true,
  formatRates: { "instagram:post": { rate: 200, comp: "both" }, "tiktok:video": { rate: 175, comp: "both" } },
}));
await addUser(rosterCreator("rc-2", "roster2@b434.dev", "Roster Traveler", "rostertravel", {
  categories: ["Travel"], followerCount: 8000, localAudiencePct: 25,
  paidRate: 120, licensingFee: 0, publicPage: true, formatRates: {},
}));
await addUser(rosterCreator("rc-3", "roster3@b434.dev", "Roster Busy", "rosterbusy", {
  categories: ["Fitness"], followerCount: 3000, localAudiencePct: null, publicPage: false, formatRates: {},
}));
await addUser(rosterCreator("rc-4", "roster4@b434.dev", "Roster New", "rosternew", {
  categories: ["Home"], followerCount: 1500, localAudiencePct: null, publicPage: false, formatRates: {},
}));
const auditDataFor = (named, checks) => ({
  named, runsOk: 9, googlePageOne: 1, googleSearches: 3,
  perQuestion: [], googleQueries: [], winners: [], patterns: [], fixes: [], checks, local: null, controlNote: "",
});
const sharedChecks1 = [
  { label: "City in bio", status: "todo", note: "No bio naming Raleigh was confirmed." },
  { label: "Contact route under 10 seconds", status: "pass", note: "Email found on the About page." },
  { label: "Handle consistency", status: "unknown", note: "Could not be confirmed in this run." },
];
const sharedChecks2 = [
  { label: "City in bio", status: "todo", note: "Bio names a different city." },
  { label: "City in name field", status: "todo", note: "Name field carries no city." },
];
const ra1 = {
  id: "audit-rc1", name: "Roster Foodie", handle: "rosterfoodie", city: "Raleigh", niche: "Food",
  email: "roster1@b434.dev", status: "ready", createdAt: "2026-12-14T10:00:00.000Z", readyAt: "2026-12-14T11:00:00.000Z",
  fragment: "<p>rc1 report</p>", data: auditDataFor(3, sharedChecks1), source: "site",
};
const ra2 = {
  id: "audit-rc2", name: "Roster Traveler", handle: "rostertravel", city: "Raleigh", niche: "Travel",
  email: "roster2@b434.dev", status: "ready", createdAt: "2026-12-14T10:00:00.000Z", readyAt: "2026-12-14T11:00:00.000Z",
  fragment: "<p>rc2 report</p>", data: auditDataFor(5, sharedChecks2), source: "site",
};
const ra3 = {
  id: "audit-rc3", name: "Roster Busy", handle: "rosterbusy", city: "Raleigh", niche: "Fitness",
  email: "roster3@b434.dev", status: "building", createdAt: new Date().toISOString(), readyAt: null, fragment: null, source: "dashboard",
};
for (const ra of [ra1, ra2, ra3]) {
  await store.set(`auditreq:${ra.id}`, ra);
  await store.set(`auditbyemail:${sha256(ra.email)}`, { ids: [ra.id], updatedAt: ra.readyAt || ra.createdAt });
  await store.set(`auditbyhandle:${ra.handle}`, { ids: [ra.id], updatedAt: ra.readyAt || ra.createdAt });
}

// ---------- Music business (label) ----------
await addUser(bizUser("st-1", "music@b434.dev", "Indigo Owner",
  {
    businessName: "Indigo Records", category: "Music label", city: "Nashville",
    musicSetting: true, musicKind: "label",
    musicProfile: {
      displayName: "Indigo Records", contactName: "Indigo Owner", genre: "Indie", homeBase: "Nashville",
      roster: [{ name: "The Testers", genre: "Indie rock", homeBase: "Nashville" }],
      dates: [{ title: "Neon Weather single", kind: "release", date: "Fri Jan 16" }],
    },
  },
  { market: "Nashville", city: "Nashville" }));
await store.set("offer:stcamp1", {
  id: "stcamp1", businessId: "st-1", title: "New single push", status: "open",
  createdAt: "2026-12-09T00:00:00.000Z",
  musicCampaign: { use: "release", artistName: "The Testers", tracking: "click-only", links: {} },
});
await store.set("sttools:st-1", {
  release: {
    title: "Neon Weather", artist: "The Testers", kind: "release",
    trackLink: "https://www.tiktok.com/music/neon-weather-test", postAsk: "",
    ticketsNote: "", giveaway: "yes", budgetCap: null, termsAck: false,
    releaseDate: "2027-01-16", showDate: "2027-02-06",
  },
  planner: { releaseDate: "2027-01-16", showDate: "2027-02-06" },
});

// ---------- Creator for Resources QA ----------
await addUser({
  id: "res-1", role: "creator", email: "res@b434.dev", name: "Rae Rates", passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Raleigh", city: "Raleigh", createdAt: D1, updatedAt: D1,
  creator: {
    handle: "raerates", categories: ["Food & Drink"], localAudiencePct: null, publicPage: true,
    audienceStack: { instagram: 4200 }, totalAudience: 4200, followerCount: 4200,
    paidRate: 250, licensingFee: 60,
    formatRates: { "instagram:post": { rate: 250, comp: "both" }, "tiktok:video": { rate: 200, comp: "paid-only" } },
  },
});

console.log("seeded", DB_PATH);
