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

function businessUser({ id, name, email, businessName, market, category, neighborhood, city }) {
  return {
    id, role: "business", email, name, ...pw("DemoBusiness!309"),
    status: "approved", tester: true, market, createdAt: TS, updatedAt: TS,
    reviewedAt: TS, termsVersion: "2026-10-19", termsAcceptedAt: TS,
    creator: null, partner: null,
    business: { businessName, category, neighborhood: neighborhood || "", city: city || "", about: "", plan: "growth", accessState: "active" },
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
// ---------- Build -311 (CRM) demo states ----------
// Maya: Full run (claimed seat, manager runs her). Jordan: Monitor
// (she runs it, Dana watches highlights). Sam: Full run, visit
// rules NOT confirmed (his approved offer parks). Priya: a SEAT —
// Dana created her, no creator login exists yet, no password on
// the record at all; Dana runs the seat in Full run until Priya
// claims it and sets her own password.
maya.creator.managerMode = "full"; maya.creator.seatState = "claimed"; maya.creator.claimedAt = TS;
maya.creator.managerCommissionPct = 20;
maya.creator.managerActivity = [
  { at: "2026-12-09T16:00:00.000Z", by: MANAGER_ID, byName: "Dana Whitfield (Demo)", text: "Manager updated: paid rate ($400 to $450)." },
];
jordan.creator.managerMode = "monitor"; jordan.creator.seatState = "claimed"; jordan.creator.claimedAt = TS;
jordan.creator.managerCommissionPct = 15;
sam.creator.managerMode = "full"; sam.creator.seatState = "claimed"; sam.creator.claimedAt = TS;
sam.creator.managerCommissionPct = 20;
priya.creator.managerMode = "full"; priya.creator.seatState = "seat"; priya.creator.seatCreatedBy = MANAGER_ID;
priya.creator.lastMovementAt = "2026-12-05T15:00:00.000Z"; // the stall: setup has not moved in days
delete priya.passwordSalt; delete priya.passwordHash;
priya.email = "seat-priya-demo@seat.magpielocal.com";
// Casey Rivers: signed up on her own, NOT linked — Dana has a
// search-and-claim link request pending on her (ruling 3c). She
// appears in manager search, never on the roster, until SHE taps.
const casey = creatorUser({ id: "demo-creator-casey", name: "Casey Rivers (Demo)", email: "casey.demo@fixtures.dev", handle: "caseyeatshtx", market: "Houston", city: "Houston", status: "approved", stack: { instagram: 12800 }, localPct: 55, categories: ["Food & Drink"], attested: true, paidRate: 275, bio: "Houston eats. Signed up on her own." });
delete casey.creator.managerId; delete casey.creator.managerLinkedAt;
casey.creator.managerLinkRequest = { managerId: MANAGER_ID, managerName: "Dana Whitfield (Demo)", agencyName: "Whitfield Talent (Demo)", at: "2026-12-10T13:00:00.000Z", status: "pending" };
for (const u of [maya, jordan, priya, sam, other, casey]) {
  db[`user:${u.id}`] = u;
  db[`email:${u.email}`] = { userId: u.id };
}

// ---------- demo businesses ----------
// Build -310 fix proof: real photos for both demo businesses
// (small JPEGs, embedded so the seed stays self-contained).
const BISTRO_PHOTO_B64 = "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";
const HARBOR_PHOTO_B64 = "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";

const bistro = businessUser({ id: "demo-biz-bistro", name: "Blue Door Owner (Demo)", email: "bluedoor.demo@fixtures.dev", businessName: "Blue Door Bistro (Demo)", market: "New York City", category: "Restaurants & Dining", neighborhood: "Greenwich Village", city: "New York City" });
bistro.business.about = "Neighborhood bistro in Greenwich Village. Three courses, natural wine, counter seats facing the kitchen.";
const harbor = businessUser({ id: "demo-biz-harbor", name: "Harbor Owner (Demo)", email: "harbor.demo@fixtures.dev", businessName: "Harbor Coffee Co. (Demo)", market: "Nashville", category: "Coffee & Bakery", neighborhood: "East Nashville", city: "Nashville" });
harbor.business.about = "Coffee bar and bakery in East Nashville with live-music nights.";
// Both demo businesses carry a real photo: gallery slot 0, in
// the photo:{userId} record shape the upload route writes, so
// businessPhotoUrlsFor returns it and the manager offer cards
// render the photo in the business tile (initials only when a
// business has no photo).
for (const [u, b64] of [[bistro, BISTRO_PHOTO_B64], [harbor, HARBOR_PHOTO_B64]]) {
  u.business.hasPhoto = true;
  u.business.photoCount = 1;
  db[`photo:${u.id}`] = { contentType: "image/jpeg", dataBase64: b64, bytes: Math.floor((b64.length * 3) / 4), uploadedAt: TS };
}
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
// Open-shelf offers (no creatorId): Maya's Find Offers in NYC.
offers.push(
  { id: "demo-offer-8", businessId: bistro.id, businessName: bistro.business.businessName, market: "New York City", category: "Restaurants & Dining", creatorId: null, creatorHandle: "", lane: "open", kind: "comp", covers: 2, paidBrief: null, cashRate: null, targetTiers: null, title: "Chef's counter, first seating", whatComped: "Five-course chef's counter for two", includes: "Five courses, wine pairing", experience: "Counter seats facing the open kitchen", dollarCap: 180, visitWindow: "Thursday to Sunday", windowMode: "7days", spots: 3, status: "open", createdAt: "2026-12-10T07:30:00.000Z", updatedAt: "2026-12-10T07:30:00.000Z" },
  { id: "demo-offer-9", businessId: harbor.id, businessName: harbor.business.businessName, market: "New York City", category: "Coffee & Bakery", creatorId: null, creatorHandle: "", lane: "open", kind: "paid", covers: 1, paidBrief: "One honest reel at the bar featuring the new menu", cashRate: 250, targetTiers: null, title: "New menu reel, paid", whatComped: "", includes: "", experience: "", dollarCap: 250, visitWindow: "Before 11am", windowMode: "7days", spots: 2, status: "open", createdAt: "2026-12-10T08:45:00.000Z", updatedAt: "2026-12-10T08:45:00.000Z" },
);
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
