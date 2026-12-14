// National activation (two-switch model, Jeff 2026-12-14).
// Switch 1: a creator who is approved with a finished profile is
// activated for national campaigns (national brands and music),
// no matter where they live. Switch 2 (unchanged): local
// businesses can book only once that creator's market launches.
//
// This module owns the ONE global dormant flag:
//   config:nationalActivation = { on, updatedAt, updatedBy }
// Absent record = OFF. While OFF, every caller must behave
// exactly as Build -385 did.
//
// LOADER RULE: the flag read is a single store.get of this one
// known key. No prefix scans, no lists, nothing serial. Callers
// read it only on the /auth/me payload and on national-lane
// requests (publish, feed, campaign create/discovery), never on
// the router's hot fan-out paths.
const store = require("./store");

const NATIONAL_ACTIVATION_KEY = "config:nationalActivation";

async function getNationalActivationRecord() {
  try { return await store.get(NATIONAL_ACTIVATION_KEY); } catch (e) { return null; }
}

async function nationalActivationOn(deps) {
  if (deps && typeof deps.nationalActivationOn === "function") {
    try { return !!(await deps.nationalActivationOn()); } catch (e) { return false; }
  }
  const rec = await getNationalActivationRecord();
  return !!(rec && rec.on === true);
}

async function setNationalActivation(on, actorId, nowIsoFn) {
  const ts = typeof nowIsoFn === "function" ? nowIsoFn() : new Date().toISOString();
  const rec = { on: !!on, updatedAt: ts, updatedBy: actorId || null };
  await store.set(NATIONAL_ACTIVATION_KEY, rec);
  return rec;
}

// Switch 1 predicate. Reuses national.js's raiserEligibility
// (approved + profileCompleteOf + non-tester, recomputed at
// read) instead of duplicating its checks; the require is lazy
// because national.js requires this module at load time.
function isNationallyActivated(creator, deps) {
  if (!creator || creator.role !== "creator") return false;
  const { raiserEligibility } = require("./national");
  // Build -387: this predicate is only ever invoked in a
  // flag-ON context (activationPayloadForCreator returns
  // { show: false } before calling it when the flag is off),
  // so when the caller did not carry deps.activationOn we set
  // it here: the per-creator override applies on this surface
  // through the raiserEligibility change itself.
  const d = deps && typeof deps.activationOn === "boolean" ? deps : { ...(deps || {}), activationOn: true };
  return raiserEligibility(creator, null, d).eligible === true;
}

function homeMarketName(creator) {
  if (!creator) return "";
  const m = String(creator.market || "").trim();
  if (m && m !== "National" && m !== "Not listed yet") return m;
  return String(creator.city || "").trim();
}

// The creator status-card payload for /auth/me. With the flag
// OFF this is exactly { show: false } and the client renders
// nothing new.
function activationPayloadForCreator(creator, deps, on) {
  if (!on) return { show: false };
  if (!creator || creator.role !== "creator") return { show: false };
  const activated = isNationallyActivated(creator, deps);
  return {
    show: true,
    activated,
    needsProfile: !activated,
    homeMarket: homeMarketName(creator),
  };
}

function businessMusicSetting(user) {
  return !!(user && user.role === "business" && user.business && user.business.musicSetting === true);
}

// With the flag ON, a market business that turned the music
// setting on may use the national lane for music campaigns.
function canUseMusicNationalLane(user, on) {
  return !!(on && businessMusicSetting(user));
}

function isMusicCampaignForBrand(campaign, brand, on) {
  return !!(on && campaign && campaign.vertical === "music" && businessMusicSetting(brand));
}

module.exports = {
  NATIONAL_ACTIVATION_KEY,
  getNationalActivationRecord,
  nationalActivationOn,
  setNationalActivation,
  isNationallyActivated,
  homeMarketName,
  activationPayloadForCreator,
  businessMusicSetting,
  canUseMusicNationalLane,
  isMusicCampaignForBrand,
};
