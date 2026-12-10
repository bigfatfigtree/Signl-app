#!/usr/bin/env node
// Build -309 demo seed for the Manager Portal (Jeff's review).
// Writes OBVIOUSLY-DEMO records into a local store file: one demo
// manager, her demo roster, two demo businesses, demo offers in
// every state the portal shows, one past booking + post, and one
// batch submission. Every user record is tester-flagged and every
// name carries "(Demo)", so this data can never be mistaken for
// real creators or enter a real count. NEVER run this against a
// production store.
// Usage: node scripts/seed-manager-demo.mjs [dbPath]
// Default dbPath: $SIGNL_LOCAL_DB or <repo>/.localdb.json
// Demo login: demo-manager@magpielocal.com / ManagerDemo!309
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const auth = require("../netlify/functions/lib/auth.js");
const { tierForFollowers } = require("../netlify/functions/lib/markets.js");

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB = process.argv[2] || process.env.SIGNL_LOCAL_DB || path.join(ROOT, ".localdb.json");
const db = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, "utf8")) : {};

const TS = "2026-12-08T15:00:00.000Z";
const MANAGER_ID = "demo-manager-309";
const MANAGER_EMAIL = "demo-manager@magpielocal.com";
const MANAGER_PW = "ManagerDemo!309";

function pw(password) { const { salt, hash } = auth.hashPassword(password); return { passwordSalt: salt, passwordHash: hash }; }

function creatorUser({ id, name, email, handle, market, city, status, stack, localPct, categories, attested, paidRate, bio }) {
  const total = Object.values(stack).reduce((s, n) => s + n, 0);
  return {
    id, role: "creator", email, name, ...pw("DemoCreator!309"),
    status, tester: true, market, city, createdAt: TS, updatedAt: TS,
    reviewedAt: status === "approved" ? TS : null, termsVersion: "2026-10-19", termsAcceptedAt: TS,
    business: null, partner: null,
    creator: {
      handle, primaryPlatform: "instagram",
      primaryProfileUrl: `https://instagram.com/${handle}`,
      instagramUrl: `https://instagram.com/${handle}`,
      followerCount: stack.instagram || 0,
      audienceStack: stack, audienceAccounts: [], totalAudience: total,
      avgViews: 0, tierBand: tierForFollowers(total), suggestedTier: tierForFollowers(total), computedTier: tierForFollowers(total),
      categories, compCategories: [], openToPaidCampaigns: true, compOpen: true,
      paidRate, licensingFee: null, bio, bestWork: [], maxVisitsPerWeek: 3,
      neighborhood: city, area: city, topAudienceCities: [],
      audienceMarkets: [], localAudiencePct: localPct, localAudienceSource: "Self-reported", localAudienceAsOf: "2026-12-08",
      agreedHonestPosts: attested, agreedFtcDisclosure: attested, agreedPostCompliance: attested,
      agreedAt: attested ? TS : null, agreedTerms: true, termsVersion: "2026-10-19",
      marketingEmailConsent: true, marketingConsentAt: TS,
      publicPage: true, publicPageAt: TS, hasPhoto: false, photoUploadedAt: null, igConnected: false, profession: "",
      managerId: MANAGER_ID, managerLinkedAt: TS,
    },
  };
}

function businessUser({ id, name, email, businessName, market, category }) {
  return {
    id, role: "business", email, name, ...pw("DemoBusiness!309"),
    status: "approved", tester: true, market, createdAt: TS, updatedAt: TS,
    reviewedAt: TS, termsVersion: "2026-10-19", termsAcceptedAt: TS,
    creator: null, partner: null,
    business: { businessName, category, plan: "growth", accessState: "active" },
  };
}

function offer({ id, businessId, businessName, market, category, creatorId, creatorHandle, kind, title, whatComped, dollarCap, cashRate, createdAt, status }) {
  return {
    id, businessId, businessName, market, category, creatorId, creatorHandle,
    lane: "direct", kind, covers: 2, paidBrief: null, cashRate: cashRate || null,
    targetTiers: null, title, whatComped, includes: whatComped, experience: "",
    dollarCap, visitWindow: "Any day this week", windowMode: "7days", spots: 1,
    status: status || "open", createdAt, updatedAt: createdAt,
  };
}

// ---------- the demo manager ----------
const mgrPw = pw(MANAGER_PW);
db[`user:${MANAGER_ID}`] = {
  id: MANAGER_ID, role: "manager", email: MANAGER_EMAIL, name: "Dana Whitfield (Demo)",
  ...mgrPw, status: "approved", tester: true, market: "",
  createdAt: TS, updatedAt: TS, reviewedAt: TS, termsVersion: "2026-10-19", termsAcceptedAt: TS,
  creator: null, business: null, partner: null,
  manager: { agencyName: "Whitfield Talent (Demo)", contactName: "Dana Whitfield", createdAt: TS, demo: true },
};
db[`email:${MANAGER_EMAIL}`] = { userId: MANAGER_ID };

// ---------- her roster ----------
const maya = creatorUser({ id: "demo-creator-maya", name: "Maya Chen (Demo)", email: "maya.demo@fixtures.dev", handle: "mayaeatsnyc", market: "New York City", city: "New York City", status: "approved", stack: { instagram: 38200, tiktok: 12900 }, localPct: 62, categories: ["Food & Drink", "Lifestyle"], attested: true, paidRate: 450, bio: "NYC food and neighborhood spots. I post where I actually eat." });
const jordan = creatorUser({ id: "demo-creator-jordan", name: "Jordan Blake (Demo)", email: "jordan.demo@fixtures.dev", handle: "jordfitmia", market: "Miami", city: "Miami", status: "approved", stack: { instagram: 21400, tiktok: 8600 }, localPct: 58, categories: ["Fitness & Wellness", "Lifestyle"], attested: true, paidRate: 300, bio: "Miami fitness, recovery and healthy eats." });
const priya = creatorUser({ id: "demo-creator-priya", name: "Priya Nair (Demo)", email: "priya.demo@fixtures.dev", handle: "priyainatx", market: "Austin", city: "Austin", status: "pending", stack: { instagram: 9400 }, localPct: 71, categories: ["Food & Drink"], attested: false, paidRate: null, bio: "Austin eats, new to Magpie." });
const sam = creatorUser({ id: "demo-creator-sam", name: "Sam Ortiz (Demo)", email: "sam.demo@fixtures.dev", handle: "samshootsnash", market: "Nashville", city: "Nashville", status: "approved", stack: { instagram: 15700, youtube: 4200 }, localPct: 49, categories: ["Attractions & Events", "Music"], attested: false, paidRate: 250, bio: "Nashville events and live music, shot on the night." });
// A creator managed by SOMEONE ELSE: the demo manager must never see her.
const other = creatorUser({ id: "demo-creator-other", name: "Riley Fox (Demo)", email: "riley.demo@fixtures.dev", handle: "rileyin vb".replace(" ", ""), market: "Virginia Beach", city: "Virginia Beach", status: "approved", stack: { instagram: 11000 }, localPct: 66, categories: ["Lifestyle"], attested: true, paidRate: 200, bio: "Not on Dana's roster." });
other.creator.managerId = "some-other-manager-id";
for (const u of [maya, jordan, priya, sam, other]) {
  db[`user:${u.id}`] = u;
  db[`email:${u.email}`] = { userId: u.id };
}

// ---------- demo businesses ----------
const bistro = businessUser({ id: "demo-biz-bistro", name: "Blue Door Owner (Demo)", email: "bluedoor.demo@fixtures.dev", businessName: "Blue Door Bistro (Demo)", market: "New York City", category: "Restaurants & Dining" });
const harbor = businessUser({ id: "demo-biz-harbor", name: "Harbor Owner (Demo)", email: "harbor.demo@fixtures.dev", businessName: "Harbor Coffee Co. (Demo)", market: "Nashville", category: "Coffee & Bakery" });
for (const u of [bistro, harbor]) {
  db[`user:${u.id}`] = u;
  db[`email:${u.email}`] = { userId: u.id };
}

// ---------- demo offers ----------
const offers = [
  offer({ id: "demo-offer-1", businessId: bistro.id, businessName: bistro.business.businessName, market: "New York City", category: "Restaurants & Dining", creatorId: maya.id, creatorHandle: "mayaeatsnyc", kind: "comp", title: "Dinner for two, on us", whatComped: "A three-course dinner for two, drinks included", dollarCap: 150, createdAt: "2026-12-09T14:20:00.000Z" }),
  offer({ id: "demo-offer-2", businessId: harbor.id, businessName: harbor.business.businessName, market: "New York City", category: "Coffee & Bakery", creatorId: maya.id, creatorHandle: "mayaeatsnyc", kind: "paid", title: "Weekend brunch feature", whatComped: "", dollarCap: 400, cashRate: 400, createdAt: "2026-12-10T09:05:00.000Z" }),
  offer({ id: "demo-offer-3", businessId: bistro.id, businessName: bistro.business.businessName, market: "Miami", category: "Restaurants & Dining", creatorId: jordan.id, creatorHandle: "jordfitmia", kind: "comp", title: "Post-workout tasting menu", whatComped: "Our new protein tasting menu for you and a guest", dollarCap: 90, createdAt: "2026-12-09T18:40:00.000Z" }),
  offer({ id: "demo-offer-4", businessId: harbor.id, businessName: harbor.business.businessName, market: "Nashville", category: "Coffee & Bakery", creatorId: sam.id, creatorHandle: "samshootsnash", kind: "comp", title: "First look at our live-music nights", whatComped: "Entry for two, drinks and a share plate", dollarCap: 75, createdAt: "2026-12-10T08:15:00.000Z" }),
  offer({ id: "demo-offer-5", businessId: bistro.id, businessName: bistro.business.businessName, market: "New York City", category: "Restaurants & Dining", creatorId: maya.id, creatorHandle: "mayaeatsnyc", kind: "comp", title: "Holiday menu preview night", whatComped: "Our holiday tasting menu for two", dollarCap: 120, createdAt: "2026-12-05T16:00:00.000Z", status: "filled" }),
  offer({ id: "demo-offer-6", businessId: harbor.id, businessName: harbor.business.businessName, market: "Miami", category: "Coffee & Bakery", creatorId: jordan.id, creatorHandle: "jordfitmia", kind: "comp", title: "Sunrise yoga brunch (declined earlier)", whatComped: "Brunch for two after the session", dollarCap: 60, createdAt: "2026-12-06T11:30:00.000Z", status: "declined" }),
  // An offer for the OTHER manager's creator: must never appear.
  offer({ id: "demo-offer-7", businessId: bistro.id, businessName: bistro.business.businessName, market: "Virginia Beach", category: "Restaurants & Dining", creatorId: other.id, creatorHandle: other.creator.handle, kind: "comp", title: "Not Dana's offer", whatComped: "Should never appear in the demo portal", dollarCap: 50, createdAt: "2026-12-09T10:00:00.000Z" }),
];
for (const o of offers) db[`offer:${o.id}`] = o;

// Maya's booking on offer 5 (shows as Booked) + one delivered post.
db["booking:demo-booking-1"] = {
  id: "demo-booking-1", offerId: "demo-offer-5", applicationId: null,
  businessId: bistro.id, businessName: bistro.business.businessName,
  creatorId: maya.id, creatorName: maya.name, creatorHandle: "mayaeatsnyc",
  market: "New York City", category: "Restaurants & Dining",
  title: "Holiday menu preview night", whatComped: "Our holiday tasting menu for two",
  covers: 2, paidBrief: null, dollarCap: 120, visitWindow: "Any day this week", windowMode: "7days",
  timingWindow: null, redeemBy: "2026-12-16T16:00:00.000Z", visitDate: "",
  code: "SGNL-DEMO1", codeStatus: "issued", status: "booked",
  createdAt: "2026-12-05T17:00:00.000Z", updatedAt: "2026-12-05T17:00:00.000Z",
  checkinAt: null, redeemedAt: null, redeemMethod: null, postDeadline: null,
  replacementRequestedAt: null, creatorCode: "MAYA-DEMO", discountPct: 0, redemptions: null,
  countedResult: "door", dealCard: null, disclosureAt: null, adDisclosure: null,
  compCostActual: 120, brief: null, assetPacket: null, deliverables: null, platformRequired: "instagram",
};
db["post:demo-post-1"] = {
  id: "demo-post-1", bookingId: "demo-booking-0", creatorId: maya.id, businessId: bistro.id,
  url: "https://instagram.com/p/DEMO/", platform: "instagram",
  createdAt: "2026-11-28T19:00:00.000Z", submittedAt: "2026-11-28T19:00:00.000Z",
};

// ---------- one batch submission: one matched handle, one new ----------
db["mgrinvite:demo-invite-1"] = {
  id: "demo-invite-1", managerId: MANAGER_ID, status: "submitted", createdAt: "2026-12-09T12:00:00.000Z",
  entries: [
    { name: "Maya Chen (Demo)", handle: "mayaeatsnyc", platform: "instagram", market: "New York City" },
    { name: "Leo Park (Demo)", handle: "leoplatesla", platform: "instagram", market: "Los Angeles" },
  ],
};

fs.writeFileSync(DB, JSON.stringify(db));
console.log(`Seeded demo manager portal data into ${DB}`);
console.log(`Demo login: ${MANAGER_EMAIL} / ${MANAGER_PW}`);
