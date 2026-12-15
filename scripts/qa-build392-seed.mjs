#!/usr/bin/env node
// Seed for Build -390: music buyers are created live through the
// register in the suite; this seed carries the creator fixtures
// (strong fit / below bar / no evidence), the dual-hat self-match
// pair, a plain creator + plain business for fencing, and a
// report fixture (offer + booking + post + tracked link).
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build390-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");
const now = new Date(); const iso = (d) => d.toISOString(); const daysAgo = (n) => new Date(now.getTime() - n * 86400000);
const pw = (p) => { const { salt, hash } = auth.hashPassword(p); return { passwordSalt: salt, passwordHash: hash }; };
const PW = "FixturePass!390";
await store.set("config:markets", { flags: {} });
async function user(id, email, rec) { await store.set(`user:${id}`, rec); await store.set(`email:${email}`, { userId: id }); }
const cats = CREATOR_CATEGORIES.slice(0, 3);
function creator(id, email, name, handle, extra) {
  return { id, role: "creator", name, email, ...pw(PW), status: "approved", market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)), creator: { handle, categories: cats, compCategories: [], followerCount: 20000, audienceStack: { instagram: 20000 }, totalAudience: 20000, localAudiencePct: 50, localAudienceSource: "Self-reported", paidRate: 95, compOpen: true, hasPhoto: false, ...extra } };
}
await user("creator-plain390", "plaincreator390@fixtures.dev", creator("creator-plain390", "plaincreator390@fixtures.dev", "Plain Creator", "plaincreator390", {}));
await user("creator-strong390", "strong390@fixtures.dev", creator("creator-strong390", "strong390@fixtures.dev", "Strong Fit", "strongfit390", {}));
await user("creator-below390", "below390@fixtures.dev", creator("creator-below390", "below390@fixtures.dev", "Below Bar", "belowbar390", {}));
await user("creator-none390", "none390@fixtures.dev", creator("creator-none390", "none390@fixtures.dev", "No Evidence", "noevidence390", {}));
await user("biz-plain390", "plainbiz390@fixtures.dev", { id: "biz-plain390", role: "business", name: "Plain Biz", email: "plainbiz390@fixtures.dev", ...pw(PW), status: "approved", market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)), business: { businessName: "Plain Nashville Shop", category: "Other", categories: ["Other"], accessState: "active", plan: null, freeFirstCampaign: { state: "available", grantedAt: iso(daysAgo(20)), offerId: null, bookingId: null, completedAt: null } } });
const routeDate = new Date(now.getTime() + 30 * 86400000).toISOString().slice(0, 10);
// dual-hat pair: creator side is the artist herself
await user("creator-hat390", "hat390@fixtures.dev", { ...creator("creator-hat390", "hat390@fixtures.dev", "June Calloway", "juneharbor390", {}), linkedAccountId: "biz-hat390", linkedAt: iso(daysAgo(10)) });
await user("biz-hat390", "hat390@fixtures.dev", { id: "biz-hat390", role: "business", name: "June Calloway", email: "hat390@fixtures.dev", ...pw(PW), status: "approved", market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(10)), updatedAt: iso(daysAgo(1)), linkedAccountId: "creator-hat390", linkedAt: iso(daysAgo(10)), business: { businessName: "June Harbor", category: "Other", categories: ["Other"], accessState: "active", plan: null, musicSetting: true, musicKind: "artist", musicProfile: { displayName: "June Harbor", contactName: "June Calloway", genre: "Americana", homeBase: "Nashville", musicLinks: "", roster: [], rooms: [], dates: [{ title: "June Harbor at The Foundry", kind: "show", date: routeDate, city: "Nashville", venue: "The Foundry", artistName: "June Harbor", ticketUrl: "https://www.eventbrite.com/e/june-harbor-live-tickets-123456789", tracking: "code-tracked" }], spotifyUrl: "", smartLinkUrl: "", smartLinkLabel: "", bandsintownApproved: false, moments: [], fitFlags: [], ownNumbers: [] }, freeFirstCampaign: { state: "available", grantedAt: iso(daysAgo(10)), offerId: null, bookingId: null, completedAt: null } } });
await store.set("email:hat390@fixtures.dev", { userId: "creator-hat390" });
// musicfit evidence: strong = 6 recent identified posts, below = 2
const post = (n, d) => ({ platform: "youtube", at: iso(daysAgo(d)), artistKey: "june harbor", artistName: "June Harbor", genres: ["Americana"], responseRatio: 2, confidence: 1 });
await store.set("musicfit:creator-strong390", { creatorId: "creator-strong390", posts: [post(1, 10), post(2, 20), post(3, 30), post(4, 40), post(5, 50), post(6, 60)], genres: [{ genre: "Americana", score: 9 }], artists: [{ artistKey: "june harbor", score: 9 }], strength: "Strong", scoredAt: iso(now) });
await store.set("musicfit:creator-below390", { creatorId: "creator-below390", posts: [post(1, 10), post(2, 20)], genres: [], artists: [], strength: null, scoredAt: iso(now) });
// report fixture owned by the dual-hat music business
await store.set("offer:offer-report390", { id: "offer-report390", businessId: "biz-hat390", businessName: "June Harbor", market: "Nashville", title: "Show push, The Foundry", kind: "paid", cashRate: 95, dollarCap: 95, status: "open", lane: "direct", creatorId: "creator-strong390", spots: 1, createdAt: iso(daysAgo(5)), updatedAt: iso(daysAgo(5)), musicCampaign: { arm: "streetteam", use: "show", artistName: "June Harbor", dateRef: { title: "June Harbor at The Foundry", date: routeDate, city: "Nashville", venue: "The Foundry" }, links: { ticketUrl: "https://example.com/tickets" }, offersMix: ["Paid post"], tracking: "code-tracked" } });
await store.set("booking:booking-report390", { id: "booking-report390", offerId: "offer-report390", businessId: "biz-hat390", creatorId: "creator-strong390", kind: "paid", cashRate: 95, dollarCap: 95, city: "Nashville", status: "booked", createdAt: iso(daysAgo(4)) });
await store.set("post:post-report390", { id: "post-report390", bookingId: "booking-report390", businessId: "biz-hat390", creatorId: "creator-strong390", url: "https://instagram.com/p/fixture390", views: 1000, soundUses: 4, giveawayEntries: 12, metricSources: { views: "platform", likes: "creator" }, reportToken: "fixturetoken390", createdAt: iso(daysAgo(3)) });
await store.set("postreport:fixturetoken390", { postId: "post-report390", createdAt: iso(daysAgo(3)) });
await store.set("stlink:fixturelink390", { id: "fixturelink390", businessId: "biz-hat390", offerId: "offer-report390", creatorId: "creator-strong390", targetUrl: "https://example.com/tickets", clicks: 7, code: "MPFIX390", salesReported: 3, createdAt: iso(daysAgo(3)) });
await store.set("stlink:fixturelinkeb390", { id: "fixturelinkeb390", businessId: "biz-hat390", offerId: "offer-report390", creatorId: "creator-below390", targetUrl: "https://www.eventbrite.com/e/june-harbor-live-tickets-123456789", clicks: 0, code: "MPEBSALES390", salesReported: null, eventbriteEventId: "123456789", tracking: "code-tracked", createdAt: iso(daysAgo(3)) });
console.log("seeded build-390 fixtures into", DB_PATH);
