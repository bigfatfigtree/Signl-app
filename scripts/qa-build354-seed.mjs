#!/usr/bin/env node
// Seed for qa-build354.py: a writable DB with Nashville live and
// one planless local business whose free campaign is already
// used (the gate-moment account). Run before the dev server:
//   node scripts/qa-build354-seed.mjs <db-path>
import crypto from "node:crypto";
import fs from "node:fs";

const DB = process.argv[2];
if (!DB) { console.error("usage: qa-build354-seed.mjs <db-path>"); process.exit(1); }
const PW = "GatePass!354";
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PW, salt, 64).toString("hex");
const NOW = "2026-12-12T00:00:00.000Z";
const data = {
  "config:markets": { flags: { Nashville: true } },
  "user:biz-gate354": {
    id: "biz-gate354", role: "business", email: "gate354@fixtures.dev", name: "Gate Owner",
    passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville",
    createdAt: NOW, updatedAt: NOW,
    business: {
      businessName: "Gate Fixture Cafe", categories: ["Restaurant", "Other"], category: "Restaurant", categoryOther: "Food truck",
      plan: null, planName: null, planPriceMonthly: null, planSelectedAt: null, accessState: "active",
      freeCampaignEntitlement: { state: "used", grantedAt: NOW, usedAt: NOW, offerId: "offer-gate354" },
      freeFirstCampaign: { state: "available", grantedAt: NOW, offerId: null, bookingId: null, completedAt: null },
    },
  },
  "email:gate354@fixtures.dev": { userId: "biz-gate354" },
  "offer:offer-gate354": {
    id: "offer-gate354", businessId: "biz-gate354", businessName: "Gate Fixture Cafe", market: "Nashville",
    title: "Gate first campaign", kind: "comp", status: "open", dollarCap: 85, covers: 2, spots: 1,
    freeFirstCampaign: true, createdAt: NOW, updatedAt: NOW,
  },
};
fs.writeFileSync(DB, JSON.stringify(data));
console.log("seeded", DB);
