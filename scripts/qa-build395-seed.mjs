#!/usr/bin/env node
// Seed for Build -395: the founding launch banner. One account per
// surface the banner must cover (approved creator, founding local
// business, music artist, music label, manager) plus a PENDING
// creator who must never see it.
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: qa-build395-seed.mjs <db-path>"); process.exit(1); }
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");
const now = new Date(); const iso = (d) => d.toISOString(); const daysAgo = (n) => new Date(now.getTime() - n * 86400000);
const pw = (p) => { const { salt, hash } = auth.hashPassword(p); return { passwordSalt: salt, passwordHash: hash }; };
const PW = "FixturePass!395";
await store.set("config:markets", { flags: {} });
async function user(id, email, rec) { await store.set(`user:${id}`, rec); await store.set(`email:${email}`, { userId: id }); }
const cats = CREATOR_CATEGORIES.slice(0, 3);
function creator(id, email, name, handle, status) {
  return { id, role: "creator", name, email, ...pw(PW), status, market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(30)), updatedAt: iso(daysAgo(1)), creator: { handle, categories: cats, compCategories: [], followerCount: 20000, audienceStack: { instagram: 20000 }, totalAudience: 20000, localAudiencePct: 50, localAudienceSource: "Self-reported", paidRate: 95, compOpen: true, hasPhoto: true, profileComplete: true } };
}
await user("creator-approved395", "approved395@fixtures.dev", creator("creator-approved395", "approved395@fixtures.dev", "Approved Creator", "approved395", "approved"));
await user("creator-pending395", "pending395@fixtures.dev", creator("creator-pending395", "pending395@fixtures.dev", "Pending Creator", "pending395", "pending"));
await user("biz-founding395", "foundingbiz395@fixtures.dev", { id: "biz-founding395", role: "business", name: "Founding Biz", email: "foundingbiz395@fixtures.dev", ...pw(PW), status: "approved", market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(20)), updatedAt: iso(daysAgo(1)), business: { businessName: "Founding Nashville Shop", category: "Other", categories: ["Other"], accessState: "founding", plan: null, freeFirstCampaign: { state: "available", grantedAt: iso(daysAgo(20)), offerId: null, bookingId: null, completedAt: null } } });
function musicBiz(id, email, name, kind, profile) {
  return { id, role: "business", name, email, ...pw(PW), status: "approved", market: "Nashville", city: "Nashville", country: "United States", createdAt: iso(daysAgo(15)), updatedAt: iso(daysAgo(1)), business: { businessName: name, category: "Other", categories: ["Other"], accessState: "active", plan: null, musicSetting: true, musicKind: kind, musicProfile: profile, freeFirstCampaign: { state: "available", grantedAt: iso(daysAgo(15)), offerId: null, bookingId: null, completedAt: null } } };
}
await user("biz-artist395", "artist395@fixtures.dev", musicBiz("biz-artist395", "artist395@fixtures.dev", "Harbor Lane", "artist", { displayName: "Harbor Lane", contactName: "Harbor Lane", genre: "Americana", homeBase: "Nashville", musicLinks: "", roster: [], rooms: [], dates: [], spotifyUrl: "", smartLinkUrl: "", smartLinkLabel: "", bandsintownApproved: false, moments: [], fitFlags: [], ownNumbers: [] }));
await user("biz-label395", "label395@fixtures.dev", musicBiz("biz-label395", "label395@fixtures.dev", "Copperline Records", "label", { displayName: "Copperline Records", contactName: "Lee Copper", genre: "Country", homeBase: "Nashville", musicLinks: "", roster: [{ name: "Harbor Lane", genre: "Americana", homeBase: "Nashville" }], rooms: [], dates: [], spotifyUrl: "", smartLinkUrl: "", smartLinkLabel: "", bandsintownApproved: false, moments: [], fitFlags: [], ownNumbers: [] }));
await user("mgr-approved395", "manager395@fixtures.dev", { id: "mgr-approved395", role: "manager", name: "Dana Manager", email: "manager395@fixtures.dev", ...pw(PW), status: "approved", market: "", city: "Nashville", country: "United States", createdAt: iso(daysAgo(12)), updatedAt: iso(daysAgo(1)), manager: { agencyName: "Dana Talent", contactName: "Dana Manager", createdAt: iso(daysAgo(12)) } });
console.log("qa-build395 seed written to", DB_PATH);
