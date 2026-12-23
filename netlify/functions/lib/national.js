// National business accounts (Build -178, 2026-11-16).
//
// A national account is a business whose scope is "national": it
// reaches creators in every Magpie market instead of one city.
// Its user.market carries the NATIONAL_MARKET sentinel ("National")
// — never a real market, never in MARKETS, never in config:markets,
// never in launch math. Its campaigns are a NEW record type
// (ncampaign:{id}), never offers: the offer lifecycle is welded to
// one market and to market-live state, and bolting a cross-market
// lane onto it would leak exceptions into every existing flow.
//
// Record prefixes owned by this module:
//   ncampaign:{id}                        a national campaign
//   nhand:{campaignId}:{creatorId}        one creator's hand-raise
//   nfulfill:{campaignId}:{creatorId}     gift fulfillment for a pick
//   nshortlist:{businessId}:{creatorId}   a business's saved creator
//
// Build -351 (Jeff, 2026-12-12): the affiliate + brief layer.
//   - A campaign can carry a BRIEF (campaign.brief): budget, what
//     the brand sells, the affiliate commission %, the audience
//     the brand wants (age bands + gender from the -350 confirmed
//     demographics, platforms, creator size band, focus markets)
//     and whether only affiliate-open creators qualify.
//   - GET /api/national/campaigns/:id/matches scores the whole
//     discovery population against the brief (match.js discipline:
//     computed per brief, never stored, plain-words reasons, a
//     component with no signal scores a stated neutral).
//   - POST /api/national/campaigns/:id/book-set books a matched
//     set in ONE action: each chosen creator gets an INVITED hand
//     (a new nhand status) and a notification. The creator accepts
//     (hand -> picked, fulfillment created) or passes (hand ->
//     declined) from their own campaign page. Consent stays with
//     the creator; the brand's one tap never books anyone who has
//     not said yes. Invited/declined hands never count as raised
//     hands on any surface.
//   - Every pick (hand-raise pick or accepted invite) generates
//     the creator's own affiliate code + tracked link on the
//     fulfillment record, making the TRACKING_NOTE promise real:
//     code from the creator's handle + a campaign suffix, link =
//     the brand's website with ?ref=CODE.
//   - Brands enter their own attributed sales (ordersAttributed /
//     revenueAttributed / resultNote) through the business
//     fulfillment PATCH — the same fields Admin entered before;
//     the admin route is unchanged.
//
// LOADER RULE: every read here is a single prefix list or a
// getMany over known keys. No serial per-key store.get loops over
// a prefix, nothing awaited on any other route's request path.
const crypto = require("crypto");
const store = require("./store");
const activation = require("./national-activation");
const auth = require("./auth");
const { logEvent } = require("./events");
const { MARKETS, normalizeMarketName, CREATOR_CATEGORIES, canonicalFromList } = require("./markets");
const { isListedInMarket, audienceShareInMarket, listedMarketsFor } = require("./audience-markets");
const { AGE_BANDS_350, publicDemographics350 } = require("./audience-demographics");

const NATIONAL_MARKET = "National";

// The tracking honesty copy (spec §2.4). Platform copy, not brand
// copy: the brand may not edit it in this build, so it lives here
// once and every surface renders the same words.
const TRACKING_NOTE = "If you are picked, you get your own discount code and your own shopping link. When someone buys through them, the brand's store counts that sale as coming from you. That is how the brand knows your posts worked, and it is the number Magpie shows you afterward. Your code and link are the only tracking. Magpie does not follow your followers, and the brand cannot see your account details beyond what your public Magpie profile already shows.";

const RAISE_EXPLAINER = "Raise your hand = tap to say you are interested. It is not an application and it does not promise you the spot.";

const HAND_STATE_LINES = {
  raised: "You raised your hand. The brand picks its creators after the deadline below.",
  picked: "You were picked. Magpie will message you here with the details and next steps.",
  not_picked: "The brand picked its creators for this one. You are first in line for their next campaign.",
  withdrawn: "You took your hand back. You can raise it again while this campaign is open.",
  invited: "This brand picked you from its matches and is inviting you directly. Accept and the product is on its way. Pass, and nothing changes for you.",
  declined: "You passed on this campaign. The brand can see that you passed.",
  none: "",
};

const FULFILL_STATUSES = ["pending", "shipped", "delivered", "posted", "reported", "withdrawn"];
const VERIFY_CHECKLIST_KEYS = ["websiteResolves", "nameMatches", "storeExists"];

// ---------- PL-17: the national publish staging gate (Build -191) ----------
// A stored Admin setting, never a code constant: the record at
// config:nationalPublishGate is { hold, state, updatedAt, updatedBy }.
// Absent record = hold ON, the pre-launch default. The EFFECTIVE
// gate is stored hold ON AND no market live: the moment any
// market's live flag is set in config:markets (the app's existing
// marketLive mechanism, read as the raw launch record, not the
// TEST_MODE display override), the gate no longer holds anything,
// whatever the stored flag still says. While the gate effectively
// holds, a fully-gated national publish lands in the distinct
// "awaiting_release" campaign status instead of "open". That
// status is invisible by the existing feed fence (which only ever
// admits "open"), so no call site special-cases it. Re-arming the
// gate never pulls an already-open campaign back.
const NATIONAL_PUBLISH_GATE_KEY = "config:nationalPublishGate";
const AWAITING_RELEASE_STATUS = "awaiting_release";
const AWAITING_RELEASE_LINE = "With Magpie for review. Your campaign is not visible to creators yet.";

async function anyMarketLiveByFlag() {
  try {
    const rec = await store.get("config:markets");
    const flags = (rec && rec.flags) || {};
    return Object.values(flags).some((v) => !!v);
  } catch (e) {
    return false;
  }
}
async function getNationalPublishGateRecord() {
  try { return await store.get(NATIONAL_PUBLISH_GATE_KEY); } catch (e) { return null; }
}
function gateStoredOn(rec) {
  if (!rec) return true; // pre-launch default: the hold is on
  if (typeof rec.hold === "boolean") return rec.hold;
  if (typeof rec.on === "boolean") return rec.on;
  return rec.state !== "off";
}
async function nationalPublishGateState(deps) {
  const rec = await getNationalPublishGateRecord();
  const storedOn = gateStoredOn(rec);
  // Two-switch activation (2026-12-14): when national activation
  // is ON, the hold is released by activation even with no market
  // live. One extra single-key get, on this path only.
  let activationOn = false;
  try { activationOn = await activation.nationalActivationOn(deps); } catch (e) { activationOn = false; }
  let anyLive = false;
  try {
    anyLive = deps && typeof deps.anyMarketLiveByFlag === "function"
      ? !!(await deps.anyMarketLiveByFlag())
      : await anyMarketLiveByFlag();
  } catch (e) { anyLive = false; }
  const effectiveOn = storedOn && !anyLive && !activationOn;
  return {
    storedOn,
    anyMarketLive: anyLive,
    activationOn,
    effectiveOn,
    holds: effectiveOn,
    releasedByLaunch: storedOn && anyLive,
    releasedByActivation: storedOn && !anyLive && activationOn,
    state: effectiveOn ? "on" : "off",
    effectiveState: effectiveOn ? "holding" : (storedOn && !anyLive && activationOn ? "released_by_activation" : (storedOn ? "released_by_launch" : "off")),
    updatedAt: rec && rec.updatedAt ? rec.updatedAt : null,
    updatedBy: rec && rec.updatedBy ? rec.updatedBy : null,
    isDefault: !rec,
  };
}
async function setNationalPublishGate(on, actorId, nowIsoFn) {
  const ts = typeof nowIsoFn === "function" ? nowIsoFn() : new Date().toISOString();
  const rec = { hold: !!on, state: on ? "on" : "off", updatedAt: ts, updatedBy: actorId || null };
  await store.set(NATIONAL_PUBLISH_GATE_KEY, rec);
  return rec;
}

// ---------- scope helpers (spec §1.1) ----------
// Scope lives on the business sub-record. An absent scope reads
// "market" everywhere, so every existing business record behaves
// exactly as before with no migration and no backfill.
function businessScopeOf(user) {
  return user && user.business && user.business.scope === "national" ? "national" : "market";
}
function isNationalBusiness(user) {
  return !!user && user.role === "business" && businessScopeOf(user) === "national";
}
// Build -353: seat roles. A seat record carries "admin" or
// "member"; a record written before roles existed carries
// neither and reads as "member". The owner is the account
// itself and never has a seat record.
function seatRoleOf(seat) {
  return seat && seat.role === "admin" ? "admin" : "member";
}
// Fix pass (Build -353 review M2): removal and leave must not
// leave the owner's brand identity mirrored on the ex-member's
// record. At accept time the member's pre-accept business
// object is stashed on the seat record as priorBusiness;
// ending the seat restores exactly that (including the scope
// the accept overwrote). Seats accepted before the stash
// existed carry no priorBusiness: fall back to blanking the
// mirror fields the national accept writes and removing the
// "national" scope it set, so the ex-member's record no longer
// presents the owner's brand as their own.
const NAT_MIRROR_FIELDS353 = ["brandName", "businessName", "website", "logoUrl", "brandAbout"];
function restoredNationalBusiness(member, seat) {
  if (seat && Object.prototype.hasOwnProperty.call(seat, "priorBusiness")) {
    return seat.priorBusiness ? JSON.parse(JSON.stringify(seat.priorBusiness)) : {};
  }
  const b = { ...((member && member.business) || {}) };
  delete b.seatOf;
  delete b.scope;
  for (const f of NAT_MIRROR_FIELDS353) b[f] = "";
  b.verifiedAt = null;
  return b;
}
function isNationalSentinelMarket(market) {
  return typeof market === "string" && normalizeMarketName(market) === NATIONAL_MARKET;
}
// The sentinel never groups with a real market. Any per-market
// grouping that starts from a user record drops national accounts
// through this predicate (spec §7.3).
function countsTowardMarket(user) {
  return !!user && !isNationalSentinelMarket(user.market);
}

function brandDisplayName(user) {
  const b = (user && user.business) || {};
  // Build -181: NO fallback to user.name. That field is the
  // account holder's personal name, and this string is what
  // creators see on campaigns, brand profiles and notifications
  // — a brand with no brand/business name set shows as nothing
  // here (callers render their own neutral fallback), never as
  // the person who runs the account.
  return String(b.brandName || b.businessName || "").trim();
}

// ---------- website validation (spec §1.2, §5.3) ----------
// Host-validated at write time: a real http(s) URL whose host has
// a dot and no spaces. The host is what the duplicate-brand
// warning and the creator-facing profile both read.
function validateWebsiteUrl(raw) {
  const value = String(raw || "").trim();
  if (!value) return { ok: false, error: "Add the brand's website. Creators check it before they trust a campaign." };
  let u;
  try {
    u = new URL(value.includes("://") ? value : `https://${value}`);
  } catch (e) {
    return { ok: false, error: "That website address does not look right. Paste the full address, like https://yourbrand.com." };
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { ok: false, error: "The website must start with http:// or https://" };
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (!host || !host.includes(".") || /\s/.test(host)) return { ok: false, error: "That website address does not look right. Paste the full address, like https://yourbrand.com." };
  return { ok: true, url: u.toString().slice(0, 500), host };
}
function websiteHostOf(url) {
  const v = validateWebsiteUrl(url);
  return v.ok ? v.host : "";
}

// Build -358: website normalization. A bare domain, a www.
// address, or a full URL all store as one full URL: trim, empty
// stays empty, https:// is prepended when no scheme is present,
// and an existing scheme URL is left exactly as typed. A pure
// string transform on submitted data; validation stays with
// validateWebsiteUrl above.
function normalizeWebsite358(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value;
  return `https://${value}`;
}

// Focus markets: real market names only, canonicalized, deduped.
// The sentinel and unknown names drop out by construction —
// canonical names come from the MARKETS list itself.
function cleanFocusMarkets(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const raw of input) {
    const canonical = normalizeMarketName(String(raw || ""));
    const hit = MARKETS.find((m) => m.name === canonical);
    if (hit && !out.includes(hit.name)) out.push(hit.name);
    if (out.length >= 12) break;
  }
  return out;
}

function cleanCategories(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const raw of input) {
    const c = canonicalFromList(String(raw || ""), CREATOR_CATEGORIES) || null;
    if (c && !out.includes(c)) out.push(c);
  }
  return out.slice(0, CREATOR_CATEGORIES.length);
}

// ---------- Build -351: the campaign brief ----------
// The brief is what a national brand states once: budget, what it
// sells, the affiliate commission on offer, and who it wants —
// audience age bands (the -350 band set), audience gender,
// platforms, a creator size band, and whether only creators who
// are open to affiliate deals qualify. Cleaned the same way as
// every other national input: unknown values drop, never throw.
// An all-empty brief cleans to null, so a campaign with no brief
// is byte-identical to a pre--351 campaign.
const BRIEF_PLATFORMS_351 = ["instagram", "tiktok", "youtube", "facebook"];
const BRIEF_GENDERS_351 = ["everyone", "women", "men"];
function cleanBrief351(input) {
  if (!input || typeof input !== "object") return null;
  const num = (v, lo, hi) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    const r = Math.round(n * 100) / 100;
    return r >= lo && r <= hi ? r : null;
  };
  const ageBands = Array.isArray(input.ageBands) ? [...new Set(input.ageBands.map((x) => String(x || "")).filter((x) => AGE_BANDS_350.includes(x)))] : [];
  const platforms = Array.isArray(input.platforms) ? [...new Set(input.platforms.map((x) => String(x || "").toLowerCase()).filter((x) => BRIEF_PLATFORMS_351.includes(x)))] : [];
  const gender = BRIEF_GENDERS_351.includes(String(input.gender || "")) ? String(input.gender) : "everyone";
  const brief = {
    budget: num(input.budget, 0, 100000000),
    selling: String(input.selling || "").trim().slice(0, 300),
    commissionPct: num(input.commissionPct, 1, 90),
    ageBands,
    gender,
    platforms,
    sizeMin: num(input.sizeMin, 0, 1000000000),
    sizeMax: num(input.sizeMax, 0, 1000000000),
    affiliateOnly: input.affiliateOnly === true,
  };
  if (brief.sizeMin != null && brief.sizeMax != null && brief.sizeMax < brief.sizeMin) brief.sizeMax = brief.sizeMin;
  const empty = brief.budget == null && !brief.selling && brief.commissionPct == null && !brief.ageBands.length && brief.gender === "everyone" && !brief.platforms.length && brief.sizeMin == null && brief.sizeMax == null && !brief.affiliateOnly;
  return empty ? null : brief;
}

// ---------- Build -351: per-creator affiliate code + link ----------
// Generated once, at pick time, and stored on the fulfillment.
// The code is the creator's handle plus a short campaign suffix,
// so two campaigns for the same creator never share a code. The
// link is the brand's own website carrying the code as ?ref= —
// for a Shopify brand the code is the sale record in their store,
// exactly as the TRACKING_NOTE has always promised creators.
function affiliateCodeFor351(creator, campaign) {
  const c = (creator && creator.creator) || {};
  const raw = String(c.handle || (creator && creator.name) || "CREATOR").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const base = raw.slice(0, 14) || "CREATOR";
  const suffix = crypto.createHash("sha256").update(String((campaign && campaign.id) || "")).digest("hex").slice(0, 4).toUpperCase();
  return `${base}-${suffix}`;
}
function affiliateLinkFor351(brand, code) {
  const site = brand && brand.business && brand.business.website ? String(brand.business.website) : "";
  if (!site || !code) return null;
  return site + (site.includes("?") ? "&" : "?") + "ref=" + encodeURIComponent(code);
}
function ensureAffiliate351(f, campaign, brand, creator) {
  if (f && !f.affiliateCode) {
    f.affiliateCode = affiliateCodeFor351(creator, campaign);
    f.affiliateLink = affiliateLinkFor351(brand, f.affiliateCode);
  }
  return f;
}
function newFulfillment351(campaign, creatorId, businessId, ts) {
  return { campaignId: campaign.id, creatorId, businessId, status: "pending", productPicks: [], shippingName: "", shippingAddress: "", phone: "", trackingNumber: null, postLinks: [], resultNote: "", ordersAttributed: null, revenueAttributed: null, affiliateCode: null, affiliateLink: null, createdAt: ts, updatedAt: ts };
}

// The platforms a creator is actually on, from the audience data
// they already carry: stacked audience counts and per-platform
// local shares. Lowercase platform ids, the brief's vocabulary.
function creatorPlatforms351(c) {
  const out = new Set();
  for (const src of [c && c.audienceStack, c && c.platformLocalPct]) {
    if (src && typeof src === "object") for (const k of Object.keys(src)) out.add(String(k).toLowerCase());
  }
  return [...out];
}

// ---------- Build -351: brief matching ----------
// Scores one creator against a campaign's brief. Weights (of 100):
// category 25, audience size 20, demographics 20, focus-market
// local reach 20, platform 15. The match.js discipline holds: the
// score is computed per brief and never stored, reasons are plain
// words and only ride along when they carry real signal, and a
// component with no signal scores a stated neutral (17.5/25,
// 14/20, 10.5/15) instead of zeroing a creator out. Demographics
// read the -350 CONFIRMED record only, and only while it is fresh
// (45 days); a creator who has not shared theirs scores the
// neutral, never a penalty.
function briefScore351(creator, campaign, deps) {
  const c = (creator && creator.creator) || {};
  const brief = (campaign && campaign.brief) || {};
  const reasons = [];
  const parts = {};
  // Category (25)
  // Build -366: campaign categories fold to the one topic list
  // on read, same as the creator side below.
  const wantCats = ((campaign && campaign.categories) || []).map((x) => canonicalFromList(x, CREATOR_CATEGORIES) || x);
  const myCats = (c.categories || []).map((x) => canonicalFromList(x, CREATOR_CATEGORIES) || x);
  if (!wantCats.length) parts.category = 17.5;
  else if (wantCats.some((w) => myCats.includes(w))) { parts.category = 25; reasons.push(`Creates in ${wantCats.filter((w) => myCats.includes(w)).join(", ")}`); }
  else parts.category = 7;
  // Audience size (20)
  const total = deps.audienceTotalOf(c) || 0;
  if (brief.sizeMin == null && brief.sizeMax == null) parts.size = 14;
  else if ((brief.sizeMin == null || total >= brief.sizeMin) && (brief.sizeMax == null || total <= brief.sizeMax)) { parts.size = 20; reasons.push("Audience size fits your brief"); }
  else parts.size = 6;
  // Demographics (20)
  parts.demographics = 14;
  const demo = publicDemographics350(c.audienceDemographics, Date.now());
  if (demo && !demo.stale) {
    const signals = [];
    if ((brief.ageBands || []).length && Array.isArray(demo.ageBands)) {
      const share = demo.ageBands.filter((b) => brief.ageBands.includes(b.band)).reduce((n, b) => n + (Number(b.pct) || 0), 0);
      if (share > 0) { signals.push(share); if (share >= 40) reasons.push(`${Math.round(share)}% of their audience is in your age bands`); }
    }
    if (brief.gender && brief.gender !== "everyone" && demo.gender) {
      const g = brief.gender === "women" ? Number(demo.gender.women) : Number(demo.gender.men);
      if (Number.isFinite(g) && g > 0) { signals.push(g); if (g >= 55) reasons.push(`Their audience is ${Math.round(g)}% ${brief.gender}`); }
    }
    if (signals.length) {
      const best = Math.max(...signals);
      parts.demographics = best >= 60 ? 20 : best >= 40 ? 16 : best >= 25 ? 12 : 8;
    }
  }
  // Focus-market local reach (20)
  const focus = (campaign && campaign.focusMarkets) || [];
  if (!focus.length) parts.local = 14;
  else {
    const lines = listedMarketsFor(creator).filter((e) => focus.includes(e.market));
    if (!lines.length) parts.local = 4;
    else {
      const bestLine = lines.reduce((a, b) => ((b.pct || 0) > (a.pct || 0) ? b : a), lines[0]);
      const pct = typeof bestLine.pct === "number" ? bestLine.pct : 0;
      parts.local = Math.round(20 * Math.min(1, pct / 50));
      if (pct >= 25) reasons.push(`${pct}% of their audience is in ${bestLine.market}`);
    }
  }
  // Platform (15)
  if (!(brief.platforms || []).length) parts.platform = 10.5;
  else {
    const mine = creatorPlatforms351(c);
    const hit = brief.platforms.filter((p) => mine.includes(p));
    if (hit.length) { parts.platform = 15; reasons.push(`Active on ${hit.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(", ")}`); }
    else parts.platform = 4;
  }
  // Affiliate openness is a facet, not a fit signal: it rides the
  // card as its own badge (discoveryCard.affiliateOpen) and gates
  // affiliate-only briefs, but it never inflates a match score.
  const score = Math.round(parts.category + parts.size + parts.demographics + parts.local + parts.platform);
  return { score, parts, reasons: reasons.slice(0, 3) };
}

// ---------- campaign state (spec §3, §13) ----------
// The deadline flip is computed on read, the way offer windows
// already compute states on read: an open campaign whose deadline
// has passed READS as closed everywhere, with no cron dependency.
function campaignStatusOnRead(c, nowMs) {
  if (!c) return "draft";
  if (c.status === "open" && c.raiseByAt && Date.parse(c.raiseByAt) <= (nowMs || Date.now())) return "closed";
  return c.status;
}
function campaignOnRead(c, nowMs) {
  if (!c) return c;
  const status = campaignStatusOnRead(c, nowMs);
  return status === c.status ? c : { ...c, status };
}

// ---------- the creator-feed fence (spec §4.1) ----------
// An open national campaign reaches a creator if and only if:
// the creator is approved, their profile is finished, the tester
// rules mirror the offer fence (testOnly campaigns reach testers
// only; sample campaigns and tester-owned brands reach nobody),
// and the brand is verified. Market is NOT a condition: a creator
// in any market — listed, unlaunched, or "Not listed yet" — sees
// it. Pure function of the three records so it unit-tests without
// a store.
// No-self-matching (Jeff, 2026-12-14): are these two records the
// same person/entity? Pure pair check over the records in hand
// (same id, a linkedAccountId pointing at the other, or the same
// lowercased email). The router's fuller family set rides deps
// (creatorSelfFamily / buyerSelfFamily) where a handler computed
// one; this pair check keeps the pure fence correct on its own.
function selfPairSameNat(a, b) {
  if (!a || !b) return false;
  if (a.id && a.id === b.id) return true;
  if (a.linkedAccountId && a.linkedAccountId === b.id) return true;
  if (b.linkedAccountId && b.linkedAccountId === a.id) return true;
  const ea = String(a.email || "").toLowerCase();
  const eb = String(b.email || "").toLowerCase();
  return !!ea && ea === eb;
}

function campaignVisibleToCreator(campaign, brand, creator, deps) {
  if (!campaign || !brand || !creator) return false;
  // No-self-matching (Jeff, 2026-12-14): a creator never sees
  // their own brand's campaign. The precomputed family set
  // (deps.creatorSelfFamily, threaded by handleNationalApi) and
  // the pure pair check over the records in hand both apply.
  if (deps && deps.creatorSelfFamily && deps.creatorSelfFamily.has(brand.id)) return false;
  if (selfPairSameNat(brand, creator)) return false;
  // PL-17: "awaiting_release" is excluded here, by status, like
  // every other non-open state. The staging gate adds no other
  // fence and no call site checks for it.
  if (campaign.status !== "open") return false;
  if (!isNationalBusiness(brand) && !activation.isMusicCampaignForBrand(campaign, brand, !!(deps && deps.activationOn))) return false;
  if (brand.status !== "approved") return false;
  if (!brand.business.verifiedAt) return false;
  if (creator.role !== "creator" || creator.status !== "approved") return false;
  // Build -387: per-creator national override, consulted ONLY
  // when the master activation flag is on (deps.activationOn).
  // "off" beats everything; "on" skips ONLY the finished-profile
  // check below. Status and tester checks are unchanged.
  if (deps.activationOn && creator.nationalOverride === "off") return false;
  if (!deps.profileCompleteOf(creator) && !(deps.activationOn && creator.nationalOverride === "on")) return false;
  const testerViewer = deps.isTester(creator);
  if (campaign.testOnly) return testerViewer;
  if (campaign.sample) return false;
  if (deps.isTester(brand)) return false;
  if (testerViewer) return false;
  return true;
}

// Why a creator cannot see / use a campaign, in plain words, for
// the campaign page's own state line. Returns "" when visible.
function campaignHiddenReason(campaign, brand, creator, deps) {
  if (!campaign) return "This campaign is not here anymore.";
  if (campaignVisibleToCreator(campaign, brand, creator, deps)) return "";
  if (campaign.status !== "open") return "This campaign is not open right now.";
  if (brand && ((deps && deps.creatorSelfFamily && deps.creatorSelfFamily.has(brand.id)) || selfPairSameNat(brand, creator))) return "This is your own business's campaign, so you cannot take part in it yourself.";
  if (creator.status !== "approved") return "Your account is still being reviewed, so campaigns open up once you are approved.";
  // Build -387: a held creator gets the plain generic line (no
  // admin internals leak), and an override-on creator is never
  // told to finish their profile for visibility.
  if (deps && deps.activationOn && creator.nationalOverride === "off") return "This campaign is not open right now.";
  if (!deps.profileCompleteOf(creator) && !(deps && deps.activationOn && creator.nationalOverride === "on")) return "Finish your profile and campaigns like this one open up for you.";
  return "This campaign is not open right now.";
}

// ---------- publish gates (spec §5.2, §2.2, §13) ----------
// Every refusal names the specific missing thing. Drafts save
// freely; publishing is where legitimacy is enforced.
function publishGateErrors(campaign, bizUser, opts) {
  const errs = [];
  const musicAllowed = !!(opts && opts.musicAllowed);
  if (!bizUser || (!isNationalBusiness(bizUser) && !musicAllowed)) { errs.push("Only a national account can publish a national campaign."); return errs; }
  if (bizUser.status !== "approved") errs.push("Your account is still being reviewed. Campaigns can go out once Magpie approves your account.");
  if (!bizUser.business || bizUser.business.accessState !== "active") errs.push("Your account is not active yet. Campaigns go out when Magpie activates your account.");
  if (!bizUser.business || !bizUser.business.verifiedAt) errs.push("Magpie has not verified your brand yet. A person on the Magpie team checks your website and your store by hand, and then your campaigns can go out.");
  const b = bizUser.business || {};
  if (!b.logoUrl) errs.push("Add your logo before this campaign can go out. Creators check it.");
  if (!b.website) errs.push("Add your website before this campaign can go out. Creators check it.");
  if (!String(campaign.title || "").trim()) errs.push("Give the campaign a headline in plain words, like \"Try our liquid vitamins, free\".");
  if (String(campaign.whatYouGet || "").trim().length < 12) errs.push("Say what the creator gets, as a thing: \"3 products of your choice, free\" — a few more words so it is clear.");
  if (!String(campaign.whatWeAsk || "").trim()) errs.push("Say what you ask for, in one line: the posts you want and tagging your brand.");
  if (!Number.isInteger(campaign.picksCount) || campaign.picksCount < 1) errs.push("Say how many creators you will pick (1 or more).");
  if (!campaign.raiseByAt || Number.isNaN(Date.parse(campaign.raiseByAt))) errs.push("Pick the date creators raise a hand by.");
  else if (Date.parse(campaign.raiseByAt) <= Date.now()) errs.push("The hand-raise deadline has passed. Pick a date in the future.");
  return errs;
}

// Creator eligibility for being PICKED (spec §13): the hand stays
// on record whatever happens; eligibility is recomputed at read.
function raiserEligibility(creator, campaign, deps) {
  if (!creator) return { eligible: false, reason: "That account is not on Magpie anymore." };
  // No-self-matching (Jeff, 2026-12-14): the acting business's
  // own creator side is never eligible to be picked or invited.
  // deps.buyerSelfFamily is the precomputed family of the
  // resolved business account (accountUser), threaded by
  // handleNationalApi; the campaign's own businessId is in the
  // family by construction, and a candidate whose id is the
  // campaign's business side's sibling lands here too.
  if (deps && deps.buyerSelfFamily && deps.buyerSelfFamily.has(creator.id)) return { eligible: false, reason: "That creator is your own account on the other side, so it cannot be picked for your campaign." };
  if (campaign && campaign.businessId && creator.linkedAccountId && creator.linkedAccountId === campaign.businessId) return { eligible: false, reason: "That creator is your own account on the other side, so it cannot be picked for your campaign." };
  // Pair check against the brand record itself (deps.buyerAccount
  // = the resolved accountUser, threaded by handleNationalApi):
  // catches a same-email pair whose link is damaged, where the
  // family set (built without a users array, so no email scan)
  // collapses to the brand's own id. This is the check pick and
  // book-set rely on, and it lands before either handler can
  // reach ensureAffiliate351.
  if (deps && deps.buyerAccount && selfPairSameNat(creator, deps.buyerAccount)) return { eligible: false, reason: "That creator is your own account on the other side, so it cannot be picked for your campaign." };
  // Build -387: per-creator national override, consulted ONLY
  // when deps.activationOn (the master flag is on). "off" beats
  // everything. A pending creator is never activated by an
  // override: the status check below always stands, and the
  // "on" branch only skips the finished-profile check.
  if (deps && deps.activationOn && creator.nationalOverride === "off") return { eligible: false, reason: "They are held back from national campaigns right now." };
  if (creator.status !== "approved") return { eligible: false, reason: "Their account is not approved right now." };
  if (!deps.profileCompleteOf(creator) && !(deps && deps.activationOn && creator.nationalOverride === "on")) return { eligible: false, reason: "Their profile is not finished right now." };
  if (deps.isTester(creator) && !(campaign && campaign.testOnly)) return { eligible: false, reason: "Tester accounts are not picked for real campaigns." };
  return { eligible: true, reason: "" };
}

// ---------- record builders ----------
// The national business record, in exactly the shape registration
// builds for a market business (spec §10: share the builder shape
// so the record can never drift), with scope national, the
// sentinel market, plan null, and the brand fields added.
function buildNationalBusinessUser(input, deps) {
  const ts = deps.nowIso();
  const id = crypto.randomUUID();
  const password = crypto.randomBytes(18).toString("base64url");
  const { salt, hash } = auth.hashPassword(password);
  const website = validateWebsiteUrl(input.website);
  const businessName = String(input.businessName || input.brandName || "").trim().slice(0, 120);
  const currency = ["USD", "GBP", "CAD", "NZD", "EUR"].includes(String(input.currency || "").toUpperCase()) ? String(input.currency).toUpperCase() : "USD";
  return {
    id,
    role: "business",
    email: String(input.email || "").trim().toLowerCase(),
    name: String(input.name || businessName).trim().slice(0, 120),
    passwordSalt: salt,
    passwordHash: hash,
    status: "pending",
    tester: false,
    market: NATIONAL_MARKET,
    city: "",
    state: null,
    country: String(input.country || "United States").trim().slice(0, 60) || "United States",
    createdAt: ts,
    updatedAt: ts,
    reviewedAt: null,
    reviewedBy: null,
    termsVersion: deps.termsVersion || null,
    termsAcceptedAt: ts,
    marketingEmailConsent: false,
    marketingConsentAt: null,
    business: {
      scope: "national",
      currency,
      businessName,
      brandName: String(input.brandName || businessName).trim().slice(0, 120),
      category: "Other",
      neighborhood: "",
      zip: "",
      about: String(input.about || "").trim().slice(0, 600),
      brandAbout: String(input.brandAbout || input.about || "").trim().slice(0, 600),
      website: website.ok ? normalizeWebsite358(input.website) : "",
      logoUrl: String(input.logoUrl || "").trim().slice(0, 500),
      focusMarkets: cleanFocusMarkets(input.focusMarkets),
      verifiedAt: null,
      verifiedBy: null,
      verifyChecklist: null,
      plan: null,
      planName: null,
      planPriceMonthly: null,
      planMinMonths: null,
      billingStatus: "National account. No plan yet: Magpie will share plan options before anything is ever charged.",
      planSelectedAt: null,
      accessState: "founding",
      activatedAt: null,
      activatedBy: null,
      reviewLinks: {},
      discountEnabled: false,
      discountPct: null,
      referralUrl: "",
      referralCode: "",
      referralNote: "",
      monthlyTalentBudget: deps.managedTalentBudgetDefault || 0,
    },
  };
}

// Build -483 (audit walk A9): the national composer carries the
// SAME two-mode pick as the main composer (Build -479, ruling 9):
// "in_person" or "posts_only", and a posts-only campaign is
// refused without the acknowledgement tick carrying the fixed
// open-lane sentence — word for word the statement the main
// composer validates (router.js POSTS_ONLY_OPEN_STATEMENT_479;
// the literal is duplicated here because it is a wire contract,
// and the two must never drift).
const NAT_POSTS_ONLY_STATEMENT483 = "I understand this is a posts-only campaign: creators post about my business and do not come in person.";
function natKind483(body) {
  const k = body && body.bookingKind;
  if (k === undefined || k === null || k === "") return { bookingKind: null, kindAck: null };
  if (k !== "in_person" && k !== "posts_only") return { error: "Pick how this campaign runs: in person, or by audience (posts only)." };
  if (k === "in_person") return { bookingKind: "in_person", kindAck: null };
  const ack = body.kindAck;
  if (!ack || ack.confirmed !== true || ack.statement !== NAT_POSTS_ONLY_STATEMENT483) return { error: "Tick the box that says you understand this campaign is posts only: creators post about your business and do not come in person." };
  return { bookingKind: "posts_only", kindAck: { statement: NAT_POSTS_ONLY_STATEMENT483, confirmed: true } };
}

function newCampaignRecord(bizUser, body, deps) {
  const ts = deps.nowIso();
  return {
    id: crypto.randomUUID(),
    businessId: bizUser.id,
    status: "draft",
    title: String(body.title || "").trim().slice(0, 120),
    whatYouGet: String(body.whatYouGet || "").trim().slice(0, 300),
    whatWeAsk: String(body.whatWeAsk || "").trim().slice(0, 300),
    picksCount: Math.max(0, parseInt(body.picksCount, 10) || 0),
    raiseByAt: body.raiseByAt ? String(body.raiseByAt) : null,
    details: String(body.details || "").trim().slice(0, 2000),
    trackingNote: TRACKING_NOTE,
    categories: cleanCategories(body.categories),
    focusMarkets: cleanFocusMarkets(body.focusMarkets),
    brief: cleanBrief351(body.brief),
    // Two-switch activation: a campaign from a business with the
    // music setting on carries vertical "music"; every other
    // national campaign carries "general".
    vertical: bizUser && bizUser.business && bizUser.business.musicSetting === true ? "music" : "general",
    sample: false,
    testOnly: false,
    adminNote: null,
    // PL-17 (Build -191): the staging gate's lifecycle stamps.
    submittedAt: null,
    releasedAt: null,
    releasedBy: null,
    sentBackAt: null,
    reviewNote: null,
    createdAt: ts,
    updatedAt: ts,
    publishedAt: null,
  };
}

// ---------- views (wire shapes) ----------
// Build -356: the business photo count rule, mirrored from the
// router's businessPhotoCountOf (photoCount wins, capped at 6;
// hasPhoto alone means one).
function businessPhotoCountOf356(business) {
  const b = business || {};
  if (Number.isInteger(b.photoCount) && b.photoCount >= 0) return Math.min(b.photoCount, 6);
  return b.hasPhoto ? 1 : 0;
}
// Build -378: reviews FROM creators for the brand profile
// payload, computed by the route handlers (brandProfileView
// itself stays synchronous). Bounded reads only: the bizreview:
// prefix list is MEMOIZED (allBizReviews378 below, same contract
// as the router's listMemoized210: store.versionFor invalidation
// + 30s TTL; national.js cannot import the router's memo because
// router.js requires national.js, so the memo is local) plus one
// getMany over the capped (10) creator ids on the newest reviews.
// The summary aggregates the FULL review set for the business;
// only the display list caps at 10, newest first. Display shape
// mirrors the router's businessReviews (stars, text, chips,
// creator name + @handle, when).
const bizReviewMemo378 = { v: null, at: 0, rows: null };
async function allBizReviews378() {
  if (!store.versionFor) return (await store.list("bizreview:")).map((r) => r.value).filter(Boolean);
  const v = store.versionFor(["bizreview"]);
  if (bizReviewMemo378.rows && bizReviewMemo378.v === v && Date.now() - bizReviewMemo378.at < 30000) return bizReviewMemo378.rows.slice();
  const rows = (await store.list("bizreview:")).map((r) => r.value).filter(Boolean);
  bizReviewMemo378.v = store.versionFor(["bizreview"]);
  bizReviewMemo378.at = Date.now();
  bizReviewMemo378.rows = rows;
  return rows.slice();
}
async function brandReviews378(businessId) {
  const all = await allBizReviews378();
  const mine = all
    .filter((r) => r && r.businessId === businessId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  if (!mine.length) return { reviews: [], reviewSummary: { count: 0, average: null } };
  const byId = await usersByIds(mine.slice(0, 10).map((r) => r.creatorId));
  const reviews = mine.slice(0, 10).map((r) => {
    const cu = byId.get(r.creatorId) || null;
    const cc = (cu && cu.creator) || {};
    const chips = (Array.isArray(r.chips) ? r.chips : []).map((c) => String(c == null ? "" : c).trim().slice(0, 40)).filter(Boolean).slice(0, 6);
    return {
      stars: r.stars,
      comment: r.text || "",
      text: r.text || "",
      chips: [...new Set(chips)],
      creatorName: (cu && cu.name) || "A Magpie creator",
      creatorHandle: cc.handle || (cu && cu.handle) || "",
      businessName: r.businessName || "A Magpie business",
      createdAt: r.createdAt,
    };
  });
  const avg = mine.reduce((s, r) => s + (Number(r.stars) || 0), 0) / mine.length;
  return { reviews, reviewSummary: { count: mine.length, average: Math.round(avg * 10) / 10 } };
}
function brandProfileView(bizUser, openCampaigns, reviewsData378) {
  const b = (bizUser && bizUser.business) || {};
  const national = isNationalBusiness(bizUser);
  return {
    businessId: bizUser.id,
    scope: national ? "national" : "market",
    brandName: brandDisplayName(bizUser),
    // Build -181: businessName is NOT in this view. This payload
    // is creator-facing (brand profile page + campaign page), and
    // creators see the BRAND name and logo only — the operating
    // company's legal name (which can differ from the brand, e.g.
    // a parent company behind a product brand) is the brand's own
    // data, served on its own /national/me surface, never here.
    logoUrl: b.logoUrl || null,
    // Build -356: the brand profile page wears the press-kit
    // cover, so the view carries the business's own photos in
    // the same URL shape as every other business surface
    // (photoCount-driven; no new store reads, the record is
    // already loaded).
    photoUrl: businessPhotoCountOf356(b) > 0 ? `/api/users/${bizUser.id}/photo` : null,
    photos: Array.from({ length: businessPhotoCountOf356(b) }, (_, i) => i === 0 ? `/api/users/${bizUser.id}/photo` : `/api/users/${bizUser.id}/photo/${i}`),
    initial: (brandDisplayName(bizUser).charAt(0) || "M").toUpperCase(),
    about: (national ? (b.brandAbout || b.about) : b.about) || "",
    website: national ? (b.website || null) : null,
    websiteHost: national ? (websiteHostOf(b.website) || null) : null,
    basedIn: bizUser.city ? `Based in ${bizUser.city}, ${bizUser.country || ""}`.replace(/, $/, "") : null,
    nationalLine: national ? "A national brand. Their products ship across the country." : null,
    verified: !!(national && b.verifiedAt),
    verifiedLine: national && b.verifiedAt ? "Verified by Magpie" : null,
    verifiedExplainer: national && b.verifiedAt ? "Magpie checked that this is the real brand behind this campaign." : null,
    market: national ? null : (bizUser.market || null),
    openCampaigns: openCampaigns || [],
    // Build -378: reviews FROM creators + their summary (see
    // brandReviews378). Callers that do not compute them get
    // the empty shape, so the section is gone, never a stub.
    reviews: (reviewsData378 && reviewsData378.reviews) || [],
    reviewSummary: (reviewsData378 && reviewsData378.reviewSummary) || { count: 0, average: null },
  };
}

function campaignCardView(campaign, bizUser, myHand) {
  const b = (bizUser && bizUser.business) || {};
  return {
    id: campaign.id,
    kind: "national_campaign",
    businessId: campaign.businessId,
    brandName: brandDisplayName(bizUser),
    logoUrl: b.logoUrl || null,
    initial: (brandDisplayName(bizUser).charAt(0) || "M").toUpperCase(),
    verified: !!b.verifiedAt,
    nationalTag: "National brand",
    title: campaign.title,
    whatYouGet: campaign.whatYouGet,
    whatWeAsk: campaign.whatWeAsk,
    picksCount: campaign.picksCount,
    raiseByAt: campaign.raiseByAt,
    categories: campaign.categories || [],
    status: campaign.status,
    raiseExplainer: RAISE_EXPLAINER,
    affiliateLine: campaign.brief && campaign.brief.commissionPct ? `Affiliate: you earn ${campaign.brief.commissionPct}% of every sale made through your own code and link, on top of what you get above. The brand pays it, and Magpie takes no cut of it.` : "",
    pickedLine: "If you are picked, Magpie messages you here with the details and next steps.",
    myHand: myHand ? { status: myHand.status, line: HAND_STATE_LINES[myHand.status] || "" } : { status: "none", line: "" },
    createdAt: campaign.createdAt,
  };
}

// A creator's local numbers in every market they are listed in —
// the existing audience-markets machinery, the same numbers and
// labels a market business sees (spec §6).
function creatorMarketLines(creator, deps) {
  const total = deps.audienceTotalOf(creator.creator || {});
  return listedMarketsFor(creator).map((e) => ({
    market: e.market,
    home: !!e.home,
    localPct: e.pct,
    localCount: typeof e.pct === "number" ? Math.round((total * e.pct) / 100) : null,
    source: creator.creator && creator.creator.localAudienceSource ? creator.creator.localAudienceSource : "Self-reported",
  }));
}

function discoveryCard(creator, deps, shortlisted) {
  const c = creator.creator || {};
  return {
    creatorId: creator.id,
    name: creator.name || "",
    handle: c.handle || "",
    homeMarket: isNationalSentinelMarket(creator.market) ? null : (creator.market || null),
    city: creator.city || "",
    categories: (c.categories || []).map((x) => canonicalFromList(x, CREATOR_CATEGORIES) || x),
    categoryOther: c.categoryOther || "",
    totalAudience: deps.audienceTotalOf(c),
    markets: creatorMarketLines(creator, deps),
    shortlisted: !!shortlisted,
    hasPhoto: !!c.hasPhoto,
    affiliateOpen: c.affiliateOpen === true,
  };
}

module.exports = {
  NATIONAL_MARKET,
  NATIONAL_PUBLISH_GATE_KEY,
  AWAITING_RELEASE_STATUS,
  AWAITING_RELEASE_LINE,
  nationalPublishGateState,
  setNationalPublishGate,
  anyMarketLiveByFlag,
  TRACKING_NOTE,
  RAISE_EXPLAINER,
  HAND_STATE_LINES,
  FULFILL_STATUSES,
  VERIFY_CHECKLIST_KEYS,
  businessScopeOf,
  isNationalBusiness,
  seatRoleOf,
  isNationalSentinelMarket,
  countsTowardMarket,
  brandDisplayName,
  validateWebsiteUrl,
  websiteHostOf,
  normalizeWebsite358,
  cleanFocusMarkets,
  cleanCategories,
  campaignStatusOnRead,
  campaignOnRead,
  campaignVisibleToCreator,
  campaignHiddenReason,
  publishGateErrors,
  raiserEligibility,
  buildNationalBusinessUser,
  newCampaignRecord,
  cleanBrief351,
  briefScore351,
  affiliateCodeFor351,
  affiliateLinkFor351,
  BRIEF_PLATFORMS_351,
  BRIEF_GENDERS_351,
  brandProfileView,
  brandReviews378,
  campaignCardView,
  discoveryPopulation,
  creatorMarketLines,
  discoveryCard,
  businessCampaignView,
  handleNationalApi,
  handleAdminNationalApi,
  nationalRollup,
  adminAccountView,
  sigBusinessNational,
  sigCreatorNationalHands,
  listCampaigns,
  listAllHands,
};

// ---------- store reads (prefix lists + getMany only) ----------
async function listCampaigns() {
  const rows = await store.list("ncampaign:");
  return rows.map((r) => r.value).filter(Boolean);
}
async function listHandsForCampaign(campaignId) {
  const rows = await store.list(`nhand:${campaignId}:`);
  return rows.map((r) => r.value).filter(Boolean);
}
async function listAllHands() {
  const rows = await store.list("nhand:");
  return rows.map((r) => r.value).filter(Boolean);
}
async function listFulfillmentsForCampaign(campaignId) {
  const rows = await store.list(`nfulfill:${campaignId}:`);
  return rows.map((r) => r.value).filter(Boolean);
}
async function usersByIds(ids) {
  const uniq = [...new Set((ids || []).filter(Boolean))];
  if (!uniq.length) return new Map();
  const rows = await store.getMany(uniq.map((id) => `user:${id}`));
  const out = new Map();
  for (const r of rows) if (r.value) out.set(r.value.id, r.value);
  return out;
}
async function getCampaign(id) {
  return id ? await store.get(`ncampaign:${id}`) : null;
}
async function getHand(campaignId, creatorId) {
  return await store.get(`nhand:${campaignId}:${creatorId}`);
}
async function getFulfillment(campaignId, creatorId) {
  return await store.get(`nfulfill:${campaignId}:${creatorId}`);
}

// Discovery population: approved, finished-profile, non-tester
// creators across ALL markets (spec §6). Reuses the caller's
// memoized all-users read where the router passes one in.
async function discoveryPopulation(deps) {
  const users = await deps.allUsers();
  if (deps && deps.activationOn) {
    // Build -387: with the master flag on, an override "on"
    // includes an approved non-tester creator whose profile is
    // unfinished, and an override "off" excludes its creator.
    return users.filter((u) => u.role === "creator" && u.status === "approved" && !deps.isTester(u) && u.nationalOverride !== "off" && (deps.profileCompleteOf(u) || u.nationalOverride === "on"));
  }
  return users.filter((u) => u.role === "creator" && u.status === "approved" && !deps.isTester(u) && deps.profileCompleteOf(u));
}

function sortDiscovery(cards, focusMarkets, marketFilter) {
  const localIn = (card, m) => {
    const line = (card.markets || []).find((x) => x.market === m);
    return line && typeof line.localCount === "number" ? line.localCount : -1;
  };
  if (marketFilter) {
    // Single-market view: ranked by local reach IN that market,
    // the platform's standing ranking rule (spec §6).
    return cards.sort((a, b) => (localIn(b, marketFilter) - localIn(a, marketFilter)) || ((b.totalAudience || 0) - (a.totalAudience || 0)));
  }
  const focus = focusMarkets || [];
  if (focus.length) {
    const bestFocus = (card) => Math.max(-1, ...focus.map((m) => localIn(card, m)));
    return cards.sort((a, b) => bestFocus(b) - bestFocus(a) || ((b.totalAudience || 0) - (a.totalAudience || 0)));
  }
  return cards.sort((a, b) => (b.totalAudience || 0) - (a.totalAudience || 0));
}

// ---------- the /api/national/* handler ----------
// No-self-matching fallback (Jeff, 2026-12-14): when the caller
// did not thread the router's selfFamilyIds helper through deps
// (unit callers only — the router always threads it), build the
// family from the records in hand: the id, the linked sibling
// (one point get, mutual + same-email validated like the
// router's linkedSiblingOf), and the optional extra record (a
// seat member acting for the owner) with its sibling.
async function selfFamilyFallbackNat(user, extra) {
  const fam = new Set();
  const bases = [user];
  if (extra && extra.id !== (user && user.id)) bases.push(extra);
  for (const base of bases) {
    if (!base || !base.id) continue;
    fam.add(base.id);
    if (base.linkedAccountId) {
      try {
        const sib = await store.get(`user:${base.linkedAccountId}`);
        if (sib && sib.id !== base.id && sib.linkedAccountId === base.id
          && String(sib.email || "").toLowerCase() === String(base.email || "").toLowerCase()) fam.add(sib.id);
      } catch (e) { /* a store hiccup degrades to the pair checks */ }
    }
  }
  return fam;
}
async function familyForNat(deps, user, users, extra) {
  if (deps && typeof deps.selfFamilyIds === "function") return deps.selfFamilyIds(user, users, extra);
  return selfFamilyFallbackNat(user, extra);
}

async function handleNationalApi(ctx) {
  const { user, seg, method, event, query } = ctx;
  // No-self-matching (Jeff, 2026-12-14): work on a per-request
  // copy of deps so the family sets threaded below never leak
  // across requests sharing a deps object. (let: the activation
  // flag read below reassigns deps with activationOn threaded on.)
  let deps = ctx.deps ? { ...ctx.deps } : ctx.deps;
  const { json, err, parseBody, nowIso } = deps;
  if (!user) return err(401, "Sign in required");
  // Two-switch activation: one single-key flag read per national
  // request, carried on deps for the feed fence + publish gates.
  let activationOn = false;
  try { activationOn = await activation.nationalActivationOn(deps); } catch (e) { activationOn = false; }
  deps = { ...deps, activationOn };
  const musicLane = activation.canUseMusicNationalLane(user, activationOn);
  const b = method === "GET" ? {} : parseBody(event);
  // The viewing creator's family, computed once per request (one
  // sibling point get). campaignVisibleToCreator and the raise /
  // respond paths read it as deps.creatorSelfFamily.
  if (user.role === "creator") {
    try { deps.creatorSelfFamily = await familyForNat(deps, user); } catch (e) { deps.creatorSelfFamily = new Set([user.id]); }
  }

  // ----- creator lane: the national feed -----
  // GET /api/national/feed — open campaigns this creator may see,
  // category matches first, then newest. No hand counts, no ranks,
  // no market counts ever ride this payload (Build -177 rule).
  if (seg[1] === "feed" && method === "GET") {
    if (user.role !== "creator") return err(403, "Creators only");
    const campaigns = (await listCampaigns()).map((c) => campaignOnRead(c));
    const brands = await usersByIds(campaigns.map((c) => c.businessId));
    const myHands = new Map((await listAllHands()).filter((h) => h.creatorId === user.id).map((h) => [h.campaignId, h]));
    const visible = campaigns.filter((c) => campaignVisibleToCreator(c, brands.get(c.businessId), user, deps));
    const myCats = new Set(((user.creator && user.creator.categories) || []).map((x) => canonicalFromList(x, CREATOR_CATEGORIES) || x));
    visible.sort((a, z) => {
      const am = (a.categories || []).some((c) => myCats.has(c)) ? 1 : 0;
      const zm = (z.categories || []).some((c) => myCats.has(c)) ? 1 : 0;
      if (zm !== am) return zm - am;
      return a.createdAt < z.createdAt ? 1 : -1;
    });
    return json(200, { campaigns: visible.map((c) => campaignCardView(c, brands.get(c.businessId), myHands.get(c.id))) });
  }

  // ----- brand profile (spec §2.1) -----
  // GET /api/national/brands/:id — the profile a creator opens
  // from a campaign card. Same builder renders a market business's
  // overlapping fields; national accounts carry the fuller set.
  if (seg[1] === "brands" && seg.length === 3 && method === "GET") {
    const target = await store.get(`user:${seg[2]}`);
    if (!target || target.role !== "business" || !target.business) return err(404, "That brand is not on Magpie.");
    if (deps.isTester(target) && !deps.isTester(user) && user.role !== "admin") return err(404, "That brand is not on Magpie.");
    // Build -181 review fix: the profile itself sits behind the
    // same fence as the feed. Until now any signed-in user who
    // learned an unverified (or not-yet-approved) brand's id
    // could read its profile — self-serve signup hands the brand
    // its own id on day one, before anyone has vetted it, so
    // "invisible until verified" has to be enforced HERE, not
    // just in the feed. Owner and admin always see it. Everyone
    // else: the brand must be publicly visible (approved, and
    // for national brands verified) — or, for a creator, they
    // hold a hand on one of its campaigns, the same exception
    // the campaign page itself makes.
    const isOwner = user.id === target.id;
    if (!isOwner && user.role !== "admin") {
      const national = isNationalBusiness(target);
      const publiclyVisible = target.status === "approved" && (!national || !!(target.business && target.business.verifiedAt));
      let allowed = publiclyVisible;
      if (!allowed && user.role === "creator") {
        const myHands = (await listAllHands()).filter((h) => h.creatorId === user.id && h.businessId === target.id);
        allowed = myHands.length > 0;
      }
      if (!allowed) return err(404, "That brand is not on Magpie.");
    }
    let open = [];
    if (isNationalBusiness(target)) {
      const campaigns = (await listCampaigns()).map((c) => campaignOnRead(c)).filter((c) => c.businessId === target.id && c.status === "open");
      if (user.role === "creator") {
        open = campaigns.filter((c) => campaignVisibleToCreator(c, target, user, deps)).map((c) => ({ id: c.id, title: c.title, whatYouGet: c.whatYouGet, raiseByAt: c.raiseByAt }));
      } else if (isOwner || user.role === "admin") {
        open = campaigns.map((c) => ({ id: c.id, title: c.title, whatYouGet: c.whatYouGet, raiseByAt: c.raiseByAt }));
      } else {
        // Other signed-in viewers get the public subset only:
        // no test-only or sample campaigns ride the profile.
        open = campaigns.filter((c) => !c.testOnly && !c.sample).map((c) => ({ id: c.id, title: c.title, whatYouGet: c.whatYouGet, raiseByAt: c.raiseByAt }));
      }
    }
    return json(200, { brand: brandProfileView(target, open, await brandReviews378(target.id)) });
  }

  // ----- one campaign, creator side -----
  if (seg[1] === "campaigns" && seg.length === 3 && method === "GET" && user.role === "creator") {
    const campaign = campaignOnRead(await getCampaign(seg[2]));
    if (!campaign) return err(404, "Campaign not found");
    const brand = await store.get(`user:${campaign.businessId}`);
    if (!brand) return err(404, "Campaign not found");
    const visible = campaignVisibleToCreator(campaign, brand, user, deps);
    const hand = await getHand(campaign.id, user.id);
    // A creator who already raised a hand keeps their own page
    // even after the campaign closes or they were not picked:
    // their own record is their own data.
    if (!visible && !hand) return err(404, campaignHiddenReason(campaign, brand, user, deps));
    const fulfillment = hand && hand.status === "picked" ? await getFulfillment(campaign.id, user.id) : null;
    return json(200, {
      campaign: {
        ...campaignCardView(campaign, brand, hand),
        details: campaign.details || "",
        whatWeAskFull: campaign.whatWeAsk,
        trackingNote: campaign.trackingNote || TRACKING_NOTE,
        pickLine: `The brand picks ${campaign.picksCount} creator${campaign.picksCount === 1 ? "" : "s"} from everyone who raises a hand by the deadline.`,
      },
      brand: brandProfileView(brand, [], await brandReviews378(brand.id)),
      fulfillment: fulfillment ? { status: fulfillment.status, productPicks: fulfillment.productPicks || [], shippingName: fulfillment.shippingName || "", shippingAddress: fulfillment.shippingAddress || "", phone: fulfillment.phone || "", trackingNumber: fulfillment.trackingNumber || null, postLinks: fulfillment.postLinks || [], affiliateCode: fulfillment.affiliateCode || null, affiliateLink: fulfillment.affiliateLink || null, ordersAttributed: fulfillment.ordersAttributed != null ? fulfillment.ordersAttributed : null, revenueAttributed: fulfillment.revenueAttributed != null ? fulfillment.revenueAttributed : null } : null,
    });
  }

  // ----- raise / withdraw a hand -----
  if (seg[1] === "campaigns" && seg.length === 4 && (seg[3] === "raise" || seg[3] === "withdraw") && method === "POST") {
    if (user.role !== "creator") return err(403, "Creators only");
    const campaign = campaignOnRead(await getCampaign(seg[2]));
    if (!campaign) return err(404, "Campaign not found");
    const brand = await store.get(`user:${campaign.businessId}`);
    if (!brand) return err(404, "Campaign not found");
    const existing = await getHand(campaign.id, user.id);
    if (seg[3] === "raise") {
      if (!campaignVisibleToCreator(campaign, brand, user, deps)) return err(403, campaignHiddenReason(campaign, brand, user, deps) || "This campaign is not open right now.");
      const ts = nowIso();
      const hand = existing && existing.status !== "withdrawn"
        ? existing
        : { campaignId: campaign.id, creatorId: user.id, businessId: campaign.businessId, createdAt: existing ? existing.createdAt : ts, status: "raised", pickedAt: null, decidedBy: null };
      hand.status = "raised";
      hand.updatedAt = ts;
      await store.set(`nhand:${campaign.id}:${user.id}`, hand);
      await logEvent({ type: "national_hand_raised", actorId: user.id, actorRole: "creator", subjectId: campaign.id, market: null, data: { businessId: campaign.businessId } });
      return json(200, { hand: { status: hand.status, line: HAND_STATE_LINES.raised } });
    }
    // withdraw
    if (!existing || existing.status === "withdrawn") return json(200, { hand: { status: "none", line: "" } });
    const ts = nowIso();
    const wasPicked = existing.status === "picked";
    existing.status = "withdrawn";
    existing.updatedAt = ts;
    await store.set(`nhand:${campaign.id}:${user.id}`, existing);
    if (wasPicked) {
      const f = await getFulfillment(campaign.id, user.id);
      if (f && f.status !== "withdrawn") { f.status = "withdrawn"; f.updatedAt = ts; await store.set(`nfulfill:${campaign.id}:${user.id}`, f); }
    }
    await logEvent({ type: "national_hand_withdrawn", actorId: user.id, actorRole: "creator", subjectId: campaign.id, market: null, data: { businessId: campaign.businessId, wasPicked } });
    return json(200, { hand: { status: "withdrawn", line: HAND_STATE_LINES.withdrawn } });
  }

  // ----- Build -351: a creator answers a direct invitation -----
  // POST /api/national/campaigns/:id/respond { accept: true|false }
  // Accepting is the pick: the hand flips to picked and the gift
  // fulfillment (with the creator's affiliate code + link) is
  // created in the same step, exactly as a brand-side pick does.
  if (seg[1] === "campaigns" && seg.length === 4 && seg[3] === "respond" && method === "POST") {
    if (user.role !== "creator") return err(403, "Creators only");
    const campaign = await getCampaign(seg[2]);
    if (!campaign) return err(404, "Campaign not found");
    const brand = await store.get(`user:${campaign.businessId}`);
    if (!brand) return err(404, "Campaign not found");
    const hand = await getHand(campaign.id, user.id);
    if (!hand || hand.status !== "invited") return err(409, "There is no open invitation waiting on this campaign.");
    // No-self-matching (Jeff, 2026-12-14): an invitation from
    // your own brand never books, even if a hand record predates
    // the rule (book-set now refuses to create one).
    if (b.accept === true && ((deps.creatorSelfFamily && deps.creatorSelfFamily.has(campaign.businessId)) || selfPairSameNat(brand, user))) return err(403, "This is your own business's campaign, so you cannot take part in it yourself.");
    const ts = nowIso();
    if (b.accept === true) {
      hand.status = "picked";
      hand.pickedAt = ts;
      hand.decidedBy = hand.invitedBy || campaign.businessId;
      hand.updatedAt = ts;
      await store.set(`nhand:${campaign.id}:${user.id}`, hand);
      const existingF = await getFulfillment(campaign.id, user.id);
      if (!existingF || existingF.status === "withdrawn") {
        await store.set(`nfulfill:${campaign.id}:${user.id}`, ensureAffiliate351(newFulfillment351(campaign, user.id, campaign.businessId, ts), campaign, brand, user));
      } else if (!existingF.affiliateCode) {
        existingF.updatedAt = ts;
        await store.set(`nfulfill:${campaign.id}:${user.id}`, ensureAffiliate351(existingF, campaign, brand, user));
      }
      await deps.notifyUser(campaign.businessId, "national_invite_accepted", `${user.name || "A creator"} accepted your invitation to "${campaign.title}". Their gift and affiliate code are ready on the campaign.`, { campaignId: campaign.id });
      await logEvent({ type: "national_invite_accepted", actorId: user.id, actorRole: "creator", subjectId: campaign.id, market: null, data: { businessId: campaign.businessId } });
      return json(200, { hand: { status: "picked", line: HAND_STATE_LINES.picked } });
    }
    hand.status = "declined";
    hand.updatedAt = ts;
    await store.set(`nhand:${campaign.id}:${user.id}`, hand);
    await logEvent({ type: "national_invite_declined", actorId: user.id, actorRole: "creator", subjectId: campaign.id, market: null, data: { businessId: campaign.businessId } });
    return json(200, { hand: { status: "declined", line: HAND_STATE_LINES.declined } });
  }

  // ----- picked creator: gift fulfillment details -----
  if (seg[1] === "campaigns" && seg.length === 4 && seg[3] === "fulfillment" && method === "POST") {
    if (user.role !== "creator") return err(403, "Creators only");
    const campaign = await getCampaign(seg[2]);
    if (!campaign) return err(404, "Campaign not found");
    const hand = await getHand(campaign.id, user.id);
    if (!hand || hand.status !== "picked") return err(403, "This step opens once the brand picks you.");
    const ts = nowIso();
    const f = (await getFulfillment(campaign.id, user.id)) || { campaignId: campaign.id, creatorId: user.id, businessId: campaign.businessId, status: "pending", createdAt: ts };
    if (Array.isArray(b.productPicks)) f.productPicks = b.productPicks.map((x) => String(x || "").trim().slice(0, 120)).filter(Boolean).slice(0, 10);
    if (b.shippingName !== undefined) f.shippingName = String(b.shippingName || "").trim().slice(0, 120);
    if (b.shippingAddress !== undefined) f.shippingAddress = String(b.shippingAddress || "").trim().slice(0, 400);
    if (b.phone !== undefined) f.phone = String(b.phone || "").trim().slice(0, 40);
    if (Array.isArray(b.postLinks) && f.status === "delivered") {
      f.postLinks = b.postLinks.map((x) => String(x || "").trim().slice(0, 500)).filter(Boolean).slice(0, 5);
      if (f.postLinks.length) f.status = "posted";
    }
    f.updatedAt = ts;
    await store.set(`nfulfill:${campaign.id}:${user.id}`, f);
    return json(200, { fulfillment: { status: f.status, productPicks: f.productPicks || [], shippingName: f.shippingName || "", shippingAddress: f.shippingAddress || "", phone: f.phone || "", trackingNumber: f.trackingNumber || null, postLinks: f.postLinks || [] } });
  }

  // Everything below is the national business's own surfaces.
  if (!isNationalBusiness(user)) {
    // Music lane (activation ON + music setting): campaigns and
    // discovery only; every other national surface stays closed.
    if (musicLane && (seg[1] === "campaigns" || seg[1] === "discover")) {
      // fall through to the business surfaces below
    } else {
    // Build -351: a team-seat invitation can be seen and accepted
    // by the business account it was addressed to, before that
    // account is itself a national account.
    const seatInvitePath = seg[1] === "seats" && (seg[2] === "invites" || seg[2] === "accept");
    if (musicLane && seg[1] !== "campaigns" && seg[1] !== "discover") {
      return err(403, "That is a national account surface. Your account reaches creators in its own market.");
    }
    if (!seatInvitePath) {
      if (seg[1] === "campaigns" || seg[1] === "discover" || seg[1] === "reports" || seg[1] === "shortlist" || seg[1] === "me") {
        return err(403, "That is a national account surface. Your account reaches creators in its own market.");
      }
      return err(404, "Not found");
    }
  }

  }
  // Build -351: team seats. A seat member signs in as themselves
  // but works inside the OWNER's account: account-scoped reads
  // and writes below resolve to the owner's record (accountUser),
  // while actor fields (decidedBy, invitedBy, resultsEnteredBy,
  // log lines) keep the real signed-in user. The owner alone
  // manages the seats and the brand profile.
  let accountUser = user;
  let seatMember = false;
  if (user.business && user.business.seatOf && user.business.seatOf !== user.id) {
    const ownerRec = await store.get(`user:${user.business.seatOf}`);
    if (ownerRec && isNationalBusiness(ownerRec)) { accountUser = ownerRec; seatMember = true; }
  }
  // No-self-matching (Jeff, 2026-12-14): the acting business's
  // family is computed on the resolved OWNER (accountUser), with
  // the signed-in seat member's own family included too. Read by
  // raiserEligibility (pick, book-set, raisers) and the discovery
  // filters below as deps.buyerSelfFamily.
  try { deps.buyerSelfFamily = await familyForNat(deps, accountUser, null, seatMember ? user : null); } catch (e) { deps.buyerSelfFamily = new Set([accountUser.id]); }
  // The brand record itself rides deps too, so raiserEligibility
  // can run its pair check (same id / link / same email) against
  // the actual other side, not just the precomputed family set.
  deps.buyerAccount = accountUser;

  // ----- business home summary -----
  if (seg[1] === "me" && method === "GET") {
    // A seat member's brand mirror self-heals from the owner's
    // record, so their header never drifts from the real brand.
    if (seatMember) {
      const ob = accountUser.business || {};
      const mb = user.business || {};
      const mirror = { brandName: ob.brandName || "", businessName: ob.businessName || "", website: ob.website || "", logoUrl: ob.logoUrl || "", brandAbout: ob.brandAbout || ob.about || "", verifiedAt: ob.verifiedAt || null };
      if (Object.keys(mirror).some((k) => (mb[k] || "") !== mirror[k])) {
        user.business = { ...mb, ...mirror };
        await store.set(`user:${user.id}`, user);
      }
    }
    const campaigns = (await listCampaigns()).map((c) => campaignOnRead(c)).filter((c) => c.businessId === accountUser.id);
    const hands = (await listAllHands()).filter((h) => h.businessId === accountUser.id);
    const biz = accountUser.business || {};
    // Build -353: the caller's seat role rides the account
    // payload (one point get, members only).
    let seatRole = "owner";
    if (seatMember) {
      const mySeat = await store.get(`nseat:${accountUser.id}:${String(user.email || "").toLowerCase()}`);
      seatRole = seatRoleOf(mySeat);
    }
    return json(200, {
      account: {
        scope: "national",
        brandName: brandDisplayName(accountUser),
        businessName: biz.businessName || "",
        status: accountUser.status,
        accessState: deps.businessAccessState(accountUser),
        seatMember,
        seatRole,
        seatOwnerBrand: seatMember ? brandDisplayName(accountUser) : null,
        verified: !!biz.verifiedAt,
        verifiedAt: biz.verifiedAt || null,
        website: biz.website || "",
        logoUrl: biz.logoUrl || null,
        brandAbout: biz.brandAbout || "",
        about: biz.about || "",
        focusMarkets: biz.focusMarkets || [],
        plan: null,
      },
      counts: {
        campaigns: campaigns.length,
        open: campaigns.filter((c) => c.status === "open").length,
        awaitingRelease: campaigns.filter((c) => c.status === AWAITING_RELEASE_STATUS).length,
        draft: campaigns.filter((c) => c.status === "draft").length,
        hands: hands.filter((h) => h.status === "raised" || h.status === "picked").length,
        picks: hands.filter((h) => h.status === "picked").length,
        picksToMake: campaigns.filter((c) => (c.status === "open" || c.status === "closed")).reduce((n, c) => n + Math.max(0, (c.picksCount || 0) - hands.filter((h) => h.campaignId === c.id && h.status === "picked").length), 0),
      },
      campaigns: campaigns.map((c) => businessCampaignView(c, hands.filter((h) => h.campaignId === c.id))),
    });
  }

  // ----- business campaign list / create -----
  if (seg[1] === "campaigns" && seg.length === 2) {
    if (method === "GET") {
      const campaigns = (await listCampaigns()).map((c) => campaignOnRead(c)).filter((c) => c.businessId === accountUser.id);
      const hands = (await listAllHands()).filter((h) => h.businessId === accountUser.id);
      return json(200, { campaigns: campaigns.map((c) => businessCampaignView(c, hands.filter((h) => h.campaignId === c.id))) });
    }
    if (method === "POST") {
      const kind483 = natKind483(b);
      if (kind483.error) return err(400, kind483.error);
      const campaign = newCampaignRecord(accountUser, b, deps);
      campaign.bookingKind = kind483.bookingKind;
      campaign.kindAck = kind483.kindAck;
      await store.set(`ncampaign:${campaign.id}`, campaign);
      await logEvent({ type: "national_campaign_created", actorId: user.id, actorRole: "business", subjectId: campaign.id, market: null, data: { title: campaign.title } });
      return json(201, { campaign: businessCampaignView(campaign, []) });
    }
  }

  // ----- one campaign, business side -----
  if (seg[1] === "campaigns" && seg.length >= 3) {
    const campaign = await getCampaign(seg[2]);
    if (!campaign || campaign.businessId !== accountUser.id) return err(404, "Campaign not found");

    if (seg.length === 3 && method === "GET") {
      const hands = await listHandsForCampaign(campaign.id);
      return json(200, { campaign: businessCampaignView(campaignOnRead(campaign), hands) });
    }
    if (seg.length === 3 && method === "PATCH") {
      if (campaign.status === "completed" || campaign.status === "cancelled") return err(409, "This campaign is finished, so it no longer changes.");
      if (b.title !== undefined) campaign.title = String(b.title || "").trim().slice(0, 120);
      if (b.whatYouGet !== undefined) campaign.whatYouGet = String(b.whatYouGet || "").trim().slice(0, 300);
      if (b.whatWeAsk !== undefined) campaign.whatWeAsk = String(b.whatWeAsk || "").trim().slice(0, 300);
      if (b.picksCount !== undefined) campaign.picksCount = Math.max(0, parseInt(b.picksCount, 10) || 0);
      if (b.raiseByAt !== undefined) campaign.raiseByAt = b.raiseByAt ? String(b.raiseByAt) : null;
      if (b.details !== undefined) campaign.details = String(b.details || "").trim().slice(0, 2000);
      if (b.categories !== undefined) campaign.categories = cleanCategories(b.categories);
      if (b.focusMarkets !== undefined) campaign.focusMarkets = cleanFocusMarkets(b.focusMarkets);
      if (b.brief !== undefined) campaign.brief = cleanBrief351(b.brief);
      if (b.bookingKind !== undefined) {
        const kind483 = natKind483(b);
        if (kind483.error) return err(400, kind483.error);
        campaign.bookingKind = kind483.bookingKind;
        campaign.kindAck = kind483.kindAck;
      }
      campaign.updatedAt = nowIso();
      await store.set(`ncampaign:${campaign.id}`, campaign);
      return json(200, { campaign: businessCampaignView(campaignOnRead(campaign), await listHandsForCampaign(campaign.id)) });
    }
    if (seg.length === 4 && seg[3] === "publish" && method === "POST") {
      const current = campaignOnRead(campaign);
      if (current.status !== "draft") return err(409, "Only a draft can go out. This campaign is already " + current.status + ".");
      const errs = publishGateErrors(current, accountUser, { musicAllowed: activationOn && activation.businessMusicSetting(accountUser) && current.vertical === "music" });
      if (errs.length) return err(400, errs[0], );
      const ts = nowIso();
      // PL-17 (Build -191): the staging gate is a point read on
      // this path only (the stored setting + the market flags
      // record). Effectively on, the campaign waits for an Admin
      // release and no creator can see it; effectively off, it
      // goes straight to open exactly as before.
      const gate = await nationalPublishGateState(deps);
      campaign.reviewNote = null;
      campaign.sentBackAt = null;
      if (gate.effectiveOn) {
        campaign.status = AWAITING_RELEASE_STATUS;
        campaign.submittedAt = ts;
        campaign.publishedAt = null;
        campaign.releasedAt = null;
        campaign.releasedBy = null;
        campaign.updatedAt = ts;
        await store.set(`ncampaign:${campaign.id}`, campaign);
        await logEvent({ type: "national_campaign_awaiting_release", actorId: user.id, actorRole: "business", subjectId: campaign.id, market: null, data: { title: campaign.title, picksCount: campaign.picksCount } });
        return json(200, { campaign: businessCampaignView(campaign, await listHandsForCampaign(campaign.id)), gate });
      }
      campaign.status = "open";
      campaign.submittedAt = campaign.submittedAt || ts;
      campaign.publishedAt = ts;
      campaign.updatedAt = ts;
      await store.set(`ncampaign:${campaign.id}`, campaign);
      await logEvent({ type: "national_campaign_published", actorId: user.id, actorRole: "business", subjectId: campaign.id, market: null, data: { title: campaign.title, picksCount: campaign.picksCount } });
      return json(200, { campaign: businessCampaignView(campaign, await listHandsForCampaign(campaign.id)), gate });
    }
    if (seg.length === 4 && seg[3] === "close" && method === "POST") {
      if (campaign.status === "completed" || campaign.status === "cancelled") return err(409, "This campaign is already finished.");
      campaign.status = "closed";
      campaign.closedBy = "business";
      campaign.updatedAt = nowIso();
      await store.set(`ncampaign:${campaign.id}`, campaign);
      await logEvent({ type: "national_campaign_closed", actorId: user.id, actorRole: "business", subjectId: campaign.id, market: null, data: { by: "business" } });
      return json(200, { campaign: businessCampaignView(campaignOnRead(campaign), await listHandsForCampaign(campaign.id)) });
    }
    if (seg.length === 4 && seg[3] === "raisers" && method === "GET") {
      const hands = await listHandsForCampaign(campaign.id);
      const creators = await usersByIds(hands.map((h) => h.creatorId));
      const shortlistRows = await store.list(`nshortlist:${accountUser.id}:`);
      const shortlisted = new Set(shortlistRows.map((r) => String(r.key).slice(`nshortlist:${accountUser.id}:`.length)));
      const rows = hands.map((h) => {
        const creator = creators.get(h.creatorId);
        const elig = raiserEligibility(creator, campaign, deps);
        return {
          creatorId: h.creatorId,
          status: h.status,
          raisedAt: h.createdAt,
          eligible: elig.eligible,
          ineligibleReason: elig.eligible ? "" : elig.reason,
          creator: creator ? discoveryCard(creator, deps, shortlisted.has(h.creatorId)) : null,
          fulfillment: null,
        };
      });
      const fulfillments = await listFulfillmentsForCampaign(campaign.id);
      const fByCreator = new Map(fulfillments.map((f) => [f.creatorId, f]));
      for (const row of rows) {
        const f = fByCreator.get(row.creatorId);
        if (f) row.fulfillment = { status: f.status, trackingNumber: f.trackingNumber || null, postLinks: f.postLinks || [], ordersAttributed: f.ordersAttributed != null ? f.ordersAttributed : null, revenueAttributed: f.revenueAttributed != null ? f.revenueAttributed : null, resultNote: f.resultNote || "", affiliateCode: f.affiliateCode || null, affiliateLink: f.affiliateLink || null };
      }
      return json(200, { campaign: businessCampaignView(campaignOnRead(campaign), hands), raisers: rows });
    }
    if (seg.length === 4 && seg[3] === "pick" && method === "POST") {
      const creatorId = String(b.creatorId || "");
      const hand = await getHand(campaign.id, creatorId);
      if (!hand || hand.status !== "raised") return err(404, "That creator has not raised a hand for this campaign, or their hand is already decided.");
      const creator = await store.get(`user:${creatorId}`);
      const elig = raiserEligibility(creator, campaign, deps);
      if (!elig.eligible) return err(400, elig.reason);
      const hands = await listHandsForCampaign(campaign.id);
      const activePicks = hands.filter((h) => h.status === "picked").length;
      const current = campaignOnRead(campaign);
      if (current.status === "draft" || current.status === "cancelled") return err(409, "This campaign is not open for picks.");
      // Replacements (spec §13): after completion, a pick is only
      // a replacement — it opens when a picked creator withdrew,
      // which is exactly activePicks < picksCount.
      if (activePicks >= (campaign.picksCount || 0)) return err(409, `You have picked your ${campaign.picksCount} creator${campaign.picksCount === 1 ? "" : "s"} for this campaign. If one withdraws, you can pick a replacement here.`);
      const ts = nowIso();
      hand.status = "picked";
      hand.pickedAt = ts;
      hand.decidedBy = user.id;
      hand.updatedAt = ts;
      await store.set(`nhand:${campaign.id}:${creatorId}`, hand);
      const existingF = await getFulfillment(campaign.id, creatorId);
      if (!existingF || existingF.status === "withdrawn") {
        await store.set(`nfulfill:${campaign.id}:${creatorId}`, ensureAffiliate351(newFulfillment351(campaign, creatorId, accountUser.id, ts), campaign, accountUser, creator));
      } else if (!existingF.affiliateCode) {
        existingF.updatedAt = ts;
        await store.set(`nfulfill:${campaign.id}:${creatorId}`, ensureAffiliate351(existingF, campaign, accountUser, creator));
      }
      await deps.notifyUser(creatorId, "national_picked", `You were picked for ${brandDisplayName(accountUser)}'s campaign "${campaign.title}". Open the campaign to share where your gift should go.`, { campaignId: campaign.id });
      await logEvent({ type: "national_creator_picked", actorId: user.id, actorRole: "business", subjectId: campaign.id, market: null, data: { creatorId } });
      return json(200, { hand: { creatorId, status: "picked" }, picksMade: activePicks + 1, picksCount: campaign.picksCount });
    }
    // ----- Build -351: matches for this campaign's brief -----
    // The whole discovery population scored against the brief,
    // best first, with the hand state each creator already has on
    // this campaign. Scores are computed here and never stored.
    if (seg.length === 4 && seg[3] === "matches" && method === "GET") {
      if (deps.businessAccessState(accountUser) !== "active") return err(403, "Your account is not active yet. Matches open when Magpie activates your account.");
      // No-self-matching (Jeff, 2026-12-14): the campaign's own
      // business family never appears in its matches. The
      // population array is already loaded here, so the family
      // set extends over it by email at no new store cost.
      const population = (await discoveryPopulation(deps)).filter((c) => !(deps.buyerSelfFamily && deps.buyerSelfFamily.has(c.id)) && !selfPairSameNat(accountUser, c));
      const shortlistRows = await store.list(`nshortlist:${accountUser.id}:`);
      const shortlisted = new Set(shortlistRows.map((r) => String(r.key).slice(`nshortlist:${accountUser.id}:`.length)));
      const hands = await listHandsForCampaign(campaign.id);
      const handByCreator = new Map(hands.map((h) => [h.creatorId, h.status]));
      let scored = population.map((cr) => {
        const s = briefScore351(cr, campaign, deps);
        return { ...discoveryCard(cr, deps, shortlisted.has(cr.id)), score: s.score, reasons: s.reasons, handStatus: handByCreator.get(cr.id) || "none" };
      });
      if (campaign.brief && campaign.brief.affiliateOnly) scored = scored.filter((x) => x.affiliateOpen);
      scored.sort((a, z) => (z.score - a.score) || ((z.totalAudience || 0) - (a.totalAudience || 0)));
      const top = scored.slice(0, 50);
      const focus = campaign.focusMarkets || [];
      const totals = {
        matched: scored.length,
        combinedAudience: top.reduce((n, x) => n + (x.totalAudience || 0), 0),
        combinedFocusReach: focus.length ? top.reduce((n, x) => n + (x.markets || []).filter((m) => focus.includes(m.market)).reduce((mx, m) => Math.max(mx, m.localCount || 0), 0), 0) : null,
      };
      return json(200, { campaign: businessCampaignView(campaignOnRead(campaign), hands), brief: campaign.brief || null, matches: top, totals });
    }
    // ----- Build -351: book a matched set in one action -----
    // Each chosen creator gets an INVITED hand and a notification;
    // nobody is booked until they accept on their own page. The
    // campaign's pick count caps picked + invited together, so a
    // set can never overbook the campaign.
    if (seg.length === 4 && seg[3] === "book-set" && method === "POST") {
      const current = campaignOnRead(campaign);
      if (current.status !== "open") return err(409, "A set can be booked once the campaign is open. Publish it first, then book your matches.");
      const ids = [...new Set((Array.isArray(b.creatorIds) ? b.creatorIds : []).map((x) => String(x || "")).filter(Boolean))].slice(0, 50);
      if (!ids.length) return err(400, "Choose at least one creator to book.");
      const hands = await listHandsForCampaign(campaign.id);
      const byCreator = new Map(hands.map((h) => [h.creatorId, h]));
      const cap = campaign.picksCount || 0;
      let committed = hands.filter((h) => h.status === "picked" || h.status === "invited").length;
      const results = [];
      let invited = 0;
      for (const creatorId of ids) {
        const existing = byCreator.get(creatorId);
        if (existing && (existing.status === "picked" || existing.status === "invited" || existing.status === "raised")) { results.push({ creatorId, result: existing.status === "raised" ? "already_raised" : existing.status }); continue; }
        const creator = await store.get(`user:${creatorId}`);
        const elig = raiserEligibility(creator, campaign, deps);
        if (!elig.eligible) { results.push({ creatorId, result: "ineligible", reason: elig.reason }); continue; }
        if (campaign.brief && campaign.brief.affiliateOnly && !(creator.creator && creator.creator.affiliateOpen === true)) { results.push({ creatorId, result: "not_affiliate_open" }); continue; }
        if (cap && committed >= cap) { results.push({ creatorId, result: "over_cap" }); continue; }
        const ts = nowIso();
        const hand = { campaignId: campaign.id, creatorId, businessId: accountUser.id, status: "invited", createdAt: existing ? existing.createdAt : ts, updatedAt: ts, pickedAt: null, decidedBy: null, invitedAt: ts, invitedBy: user.id };
        await store.set(`nhand:${campaign.id}:${creatorId}`, hand);
        byCreator.set(creatorId, hand);
        committed += 1;
        invited += 1;
        await deps.notifyUser(creatorId, "national_invited", `${brandDisplayName(accountUser)} picked you from its matches for "${campaign.title}" and is inviting you directly. Open the campaign to accept or pass.`, { campaignId: campaign.id });
        await logEvent({ type: "national_creator_invited", actorId: user.id, actorRole: "business", subjectId: campaign.id, market: null, data: { creatorId } });
        results.push({ creatorId, result: "invited" });
      }
      await logEvent({ type: "national_set_booked", actorId: user.id, actorRole: "business", subjectId: campaign.id, market: null, data: { invited, requested: ids.length } });
      return json(200, { results, invited, campaign: businessCampaignView(campaignOnRead(campaign), await listHandsForCampaign(campaign.id)) });
    }
    if (seg.length === 4 && seg[3] === "complete-picks" && method === "POST") {
      const current = campaignOnRead(campaign);
      if (current.status !== "open" && current.status !== "closed") return err(409, "Picks can only be finished on an open or closed campaign.");
      const hands = await listHandsForCampaign(campaign.id);
      const ts = nowIso();
      let flipped = 0;
      for (const h of hands) {
        if (h.status !== "raised" && h.status !== "invited") continue;
        h.status = "not_picked";
        h.decidedBy = user.id;
        h.updatedAt = ts;
        await store.set(`nhand:${campaign.id}:${h.creatorId}`, h);
        flipped += 1;
        await deps.notifyUser(h.creatorId, "national_not_picked", `${brandDisplayName(accountUser)} picked its creators for "${campaign.title}". You are first in line for their next campaign.`, { campaignId: campaign.id });
      }
      campaign.status = "completed";
      campaign.completedAt = ts;
      campaign.updatedAt = ts;
      await store.set(`ncampaign:${campaign.id}`, campaign);
      await logEvent({ type: "national_picks_completed", actorId: user.id, actorRole: "business", subjectId: campaign.id, market: null, data: { notPicked: flipped } });
      return json(200, { campaign: businessCampaignView(campaign, await listHandsForCampaign(campaign.id)), notPicked: flipped });
    }
    if (seg.length === 5 && seg[3] === "fulfillment" && method === "PATCH") {
      const creatorId = seg[4];
      const f = await getFulfillment(campaign.id, creatorId);
      if (!f) return err(404, "No gift is being fulfilled for that creator yet. Picks come first.");
      if (b.status !== undefined) {
        if (!FULFILL_STATUSES.includes(b.status)) return err(400, "Fulfillment status must be one of: " + FULFILL_STATUSES.join(", ") + ".");
        f.status = b.status;
      }
      if (b.trackingNumber !== undefined) f.trackingNumber = String(b.trackingNumber || "").trim().slice(0, 80) || null;
      if (b.opsNote !== undefined) f.opsNote = String(b.opsNote || "").trim().slice(0, 500);
      // Build -351: the brand enters its own attributed sales,
      // the same fields Admin entered before (the admin route is
      // unchanged). The numbers are the brand's store's own count
      // of sales through each creator's code, labeled that way on
      // every surface that shows them.
      let resultsTouched = false;
      if (b.ordersAttributed !== undefined) { const n = Number(b.ordersAttributed); f.ordersAttributed = Number.isFinite(n) && n >= 0 ? Math.round(n) : null; resultsTouched = true; }
      if (b.revenueAttributed !== undefined) { const n = Number(b.revenueAttributed); f.revenueAttributed = Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; resultsTouched = true; }
      if (b.resultNote !== undefined) { f.resultNote = String(b.resultNote || "").trim().slice(0, 500); resultsTouched = true; }
      if (resultsTouched && (f.ordersAttributed != null || f.revenueAttributed != null)) f.resultsEnteredBy = user.id;
      f.updatedAt = nowIso();
      if (resultsTouched) await logEvent({ type: "national_results_entered", actorId: user.id, actorRole: "business", subjectId: campaign.id, market: null, data: { creatorId, ordersAttributed: f.ordersAttributed, revenueAttributed: f.revenueAttributed } });
      await store.set(`nfulfill:${campaign.id}:${creatorId}`, f);
      return json(200, { fulfillment: f });
    }
    return err(404, "Not found");
  }

  // ----- discovery across all markets (spec §6) -----
  if (seg[1] === "discover" && method === "GET") {
    if (deps.businessAccessState(accountUser) !== "active") return err(403, "Your account is not active yet. Finding creators opens when Magpie activates your account.");
    const marketFilter = query.market ? (MARKETS.find((m) => m.name === normalizeMarketName(String(query.market))) || {}).name || null : null;
    if (query.market && !marketFilter) return err(400, "That is not one of the Magpie markets.");
    const catWanted = query.category ? (canonicalFromList(String(query.category), CREATOR_CATEGORIES) || String(query.category)) : null;
    const q = String(query.q || "").trim().toLowerCase();
    // No-self-matching (Jeff, 2026-12-14): the brand never
    // discovers its own creator side.
    const population = (await discoveryPopulation(deps)).filter((c) => !(deps.buyerSelfFamily && deps.buyerSelfFamily.has(c.id)) && !selfPairSameNat(accountUser, c));
    const shortlistRows = await store.list(`nshortlist:${accountUser.id}:`);
    const shortlisted = new Set(shortlistRows.map((r) => String(r.key).slice(`nshortlist:${accountUser.id}:`.length)));
    let cards = population.map((c) => discoveryCard(c, deps, shortlisted.has(c.id)));
    if (marketFilter) cards = cards.filter((card) => (card.markets || []).some((x) => x.market === marketFilter));
    if (catWanted) cards = cards.filter((card) => (card.categories || []).includes(catWanted));
    if (query.affiliate === "1" || query.affiliate === "true") cards = cards.filter((card) => card.affiliateOpen);
    if (q) cards = cards.filter((card) => `${card.name} ${card.handle} ${card.categoryOther || ""} ${(card.categories || []).join(" ")}`.toLowerCase().includes(q));
    const focus = (campaign0Focus(accountUser)) || [];
    cards = sortDiscovery(cards, focus, marketFilter);
    return json(200, {
      creators: cards.slice(0, 200),
      total: cards.length,
      markets: MARKETS.map((m) => m.name),
      categories: CREATOR_CATEGORIES,
      focusMarkets: (accountUser.business && accountUser.business.focusMarkets) || [],
      marketFilter: marketFilter || null,
    });
  }

  // ----- shortlist (spec §6): the business's own working list.
  // It notifies nobody and shows nowhere on the creator's side.
  if (seg[1] === "shortlist") {
    if (method === "GET") {
      const rows = await store.list(`nshortlist:${accountUser.id}:`);
      const creators = await usersByIds(rows.map((r) => String(r.key).slice(`nshortlist:${accountUser.id}:`.length)));
      const cards = [...creators.values()].map((c) => discoveryCard(c, deps, true));
      return json(200, { creators: cards });
    }
    if (method === "POST") {
      const creatorId = String(b.creatorId || "");
      const target = await store.get(`user:${creatorId}`);
      if (!target || target.role !== "creator") return err(404, "Creator not found");
      // No-self-matching (Jeff, 2026-12-14): no shortlisting your
      // own creator side.
      if (b.on !== false && ((deps.buyerSelfFamily && deps.buyerSelfFamily.has(creatorId)) || selfPairSameNat(accountUser, target))) return err(403, "That creator is your own account on the other side, so it cannot be shortlisted for your brand.");
      if (b.on === false) { await store.del(`nshortlist:${accountUser.id}:${creatorId}`); return json(200, { creatorId, shortlisted: false }); }
      await store.set(`nshortlist:${accountUser.id}:${creatorId}`, { businessId: accountUser.id, creatorId, createdAt: nowIso() });
      return json(200, { creatorId, shortlisted: true });
    }
  }

  // ----- reporting (spec §11) -----
  if (seg[1] === "reports" && method === "GET") {
    const campaigns = (await listCampaigns()).map((c) => campaignOnRead(c)).filter((c) => c.businessId === accountUser.id);
    const hands = (await listAllHands()).filter((h) => h.businessId === accountUser.id);
    const creators = await usersByIds(hands.map((h) => h.creatorId));
    const perCampaign = [];
    for (const c of campaigns) {
      const ch = hands.filter((h) => h.campaignId === c.id);
      const fulfillments = await listFulfillmentsForCampaign(c.id);
      const fStates = {};
      for (const f of fulfillments) fStates[f.status] = (fStates[f.status] || 0) + 1;
      const attributed = fulfillments.reduce((acc, f) => ({ orders: acc.orders + (Number(f.ordersAttributed) || 0), revenue: acc.revenue + (Number(f.revenueAttributed) || 0) }), { orders: 0, revenue: 0 });
      perCampaign.push({
        id: c.id, title: c.title, status: c.status, picksCount: c.picksCount,
        hands: ch.filter((h) => h.status === "raised" || h.status === "picked" || h.status === "not_picked").length,
        picks: ch.filter((h) => h.status === "picked").length,
        fulfillmentStates: fStates,
        attributed: { orders: attributed.orders, revenue: attributed.revenue, source: "Reported by the brand's store" },
      });
    }
    // Per-market breakdowns, both views labeled: where raisers
    // live (home market) and every market they are listed in.
    const byHome = {};
    const byListed = {};
    for (const h of hands) {
      if (h.status === "withdrawn" || h.status === "invited" || h.status === "declined") continue;
      const creator = creators.get(h.creatorId);
      if (!creator) continue;
      const home = isNationalSentinelMarket(creator.market) ? "Not listed yet" : (creator.market || "Not listed yet");
      byHome[home] = byHome[home] || { market: home, hands: 0, picks: 0 };
      byHome[home].hands += 1;
      if (h.status === "picked") byHome[home].picks += 1;
      for (const line of creatorMarketLines(creator, deps)) {
        byListed[line.market] = byListed[line.market] || { market: line.market, hands: 0, picks: 0 };
        byListed[line.market].hands += 1;
        if (h.status === "picked") byListed[line.market].picks += 1;
      }
    }
    return json(200, {
      campaigns: perCampaign,
      totals: {
        campaigns: campaigns.length,
        hands: hands.filter((h) => h.status === "raised" || h.status === "picked" || h.status === "not_picked").length,
        picks: hands.filter((h) => h.status === "picked").length,
      },
      byHomeMarket: Object.values(byHome).sort((a, z) => z.hands - a.hands),
      byListedMarket: Object.values(byListed).sort((a, z) => z.hands - a.hands),
      homeMarketLabel: "By the market each creator calls home",
      listedMarketLabel: "By every market each creator is listed in (a creator can count in more than one)",
      resultsLabel: "Sales numbers are reported by the brand's store and entered by the brand or the Magpie team. They are not live-synced.",
    });
  }

  // ----- Build -351: team seats -----
  // The owner invites team members by email. An invited person
  // signs in (or signs up) with that email, accepts, and from
  // then on works inside the owner's account: campaigns, briefs,
  // matches, booking and reports all resolve to the owner above.
  // The owner alone invites and removes; a member can leave.
  // Build -353 adds roles on the seat record: an admin manages
  // member seats, a member manages none, and only the owner
  // changes roles (see the management block below).
  if (seg[1] === "seats") {
    const myEmail = String(user.email || "").toLowerCase();
    if (seg[2] === "invites" && method === "GET") {
      if (user.role !== "business") return json(200, { invites: [] });
      const rows = await store.list("nseat:");
      const mine = [];
      for (const r of rows) {
        const s = r.value;
        if (!s || s.status !== "invited" || s.email !== myEmail) continue;
        const ownerRec = await store.get(`user:${s.businessId}`);
        mine.push({ businessId: s.businessId, brand: ownerRec ? brandDisplayName(ownerRec) : "A national brand", invitedAt: s.createdAt });
      }
      return json(200, { invites: mine });
    }
    if (seg[2] === "accept" && method === "POST") {
      if (user.role !== "business") return err(400, "Team seats belong to business accounts. Sign in with a business account for this email, then accept from here.");
      const businessId = String(b.businessId || "");
      const seat = businessId ? await store.get(`nseat:${businessId}:${myEmail}`) : null;
      if (!seat || seat.status !== "invited") return err(404, "That invitation is not waiting for this account.");
      if (user.business && user.business.seatOf) return err(409, "This account already sits on a team. Leave that team first, then accept this one.");
      const ownerRec = await store.get(`user:${businessId}`);
      if (!ownerRec || !isNationalBusiness(ownerRec)) return err(404, "That brand account is no longer there.");
      const ownCampaigns = (await listCampaigns()).filter((c) => c.businessId === user.id);
      if (isNationalBusiness(user) && ownCampaigns.length) return err(409, "This account runs its own national campaigns, so it cannot also sit on another brand's team. Use a separate account for the seat.");
      if (user.business && user.business.scope === "market" && user.business.planId) return err(409, "This account runs its own local business on Magpie, so it cannot also sit on a national team. Use a separate account for the seat.");
      // Stash the member's own pre-accept business on the seat
      // record BEFORE the mirror overwrites it, so removal or
      // leave can restore exactly what was there (Build -353
      // fix pass, review M2).
      seat.priorBusiness = user.business ? JSON.parse(JSON.stringify(user.business)) : null;
      const ob = ownerRec.business || {};
      user.business = { ...(user.business || {}), scope: "national", seatOf: businessId, brandName: ob.brandName || "", businessName: ob.businessName || "", website: ob.website || "", logoUrl: ob.logoUrl || "", brandAbout: ob.brandAbout || ob.about || "", verifiedAt: ob.verifiedAt || null };
      await store.set(`user:${user.id}`, user);
      seat.status = "accepted";
      seat.memberId = user.id;
      seat.acceptedAt = nowIso();
      seat.updatedAt = nowIso();
      await store.set(`nseat:${businessId}:${myEmail}`, seat);
      await deps.notifyUser(ownerRec.id, "national_seat_joined", `${user.name || myEmail} joined your team. They can now work in your national dashboard: campaigns, briefs and reports.`, {}).catch(() => {});
      await logEvent({ type: "national_seat_accepted", actorId: user.id, actorRole: "business", subjectId: businessId, market: null, data: { email: myEmail } });
      return json(200, { ok: true, brand: brandDisplayName(ownerRec) });
    }
    if (seg[2] === "leave" && method === "POST") {
      if (!seatMember) return err(400, "This account is not sitting on a team.");
      const key = `nseat:${accountUser.id}:${myEmail}`;
      const seat = await store.get(key);
      if (seat) { seat.status = "left"; seat.updatedAt = nowIso(); await store.set(key, seat); }
      user.business = restoredNationalBusiness(user, seat);
      await store.set(`user:${user.id}`, user);
      await logEvent({ type: "national_seat_left", actorId: user.id, actorRole: "business", subjectId: accountUser.id, market: null, data: { email: myEmail } });
      return json(200, { ok: true });
    }
    // Seat management (Build -353 roles): the owner manages
    // everything and is the only one who changes roles or adds
    // and removes admins. An admin manages MEMBER seats only
    // (invite as member, remove members). A member manages
    // nothing. The viewer's own role resolves from their seat
    // record with one point get; a record with no role reads
    // as "member" (the pre-roles migration rule).
    if (!isNationalBusiness(accountUser)) return err(404, "Not found");
    let viewerRole = "owner";
    if (seatMember) {
      const mySeat = await store.get(`nseat:${accountUser.id}:${myEmail}`);
      viewerRole = seatRoleOf(mySeat);
    }
    if (seg[2] === "role" && method === "POST") {
      if (viewerRole !== "owner") return err(403, "Only the account owner changes team roles.");
      const email = String(b.email || "").trim().toLowerCase();
      const role = String(b.role || "").trim().toLowerCase();
      if (role !== "admin" && role !== "member") return err(400, "A seat is an admin or a member. Pick one of those.");
      const key = `nseat:${accountUser.id}:${email}`;
      const seat = await store.get(key);
      if (!seat || seat.status === "removed" || seat.status === "left") return err(404, "That email is not on your team list.");
      seat.role = role;
      seat.updatedAt = nowIso();
      await store.set(key, seat);
      await logEvent({ type: "national_seat_role", actorId: user.id, actorRole: "business", subjectId: accountUser.id, market: null, data: { email, role } });
      return json(200, { ok: true, seat: { email, role } });
    }
    if (viewerRole === "member") return err(403, "Only the account owner and admins manage the team seats.");
    if (seg.length === 2 && method === "GET") {
      const rows = await store.list(`nseat:${accountUser.id}:`);
      const seats = [];
      for (const r of rows) {
        const s = r.value;
        if (!s || s.status === "left" || s.status === "removed") continue;
        let memberName = "";
        if (s.memberId) { const m = await store.get(`user:${s.memberId}`); memberName = m ? (m.name || "") : ""; }
        seats.push({ email: s.email, status: s.status, role: seatRoleOf(s), memberName, invitedAt: s.createdAt, acceptedAt: s.acceptedAt || null });
      }
      seats.sort((a, z) => String(a.email).localeCompare(String(z.email)));
      return json(200, { seats, viewerRole });
    }
    if (seg.length === 2 && method === "POST") {
      const email = String(b.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err(400, "Enter the team member's email address.");
      if (email === String(accountUser.email || "").toLowerCase()) return err(400, "That is your own email. You are already the owner of this account.");
      let role = String(b.role || "member").trim().toLowerCase();
      if (role !== "admin" && role !== "member") return err(400, "A seat is an admin or a member. Pick one of those.");
      if (role === "admin" && viewerRole !== "owner") return err(403, "Only the account owner adds an admin. Admins can invite members.");
      const key = `nseat:${accountUser.id}:${email}`;
      const existing = await store.get(key);
      if (existing && (existing.status === "invited" || existing.status === "accepted")) return err(409, "That email is already on your team list.");
      const seat = { businessId: accountUser.id, email, role, status: "invited", invitedBy: user.id, memberId: null, createdAt: nowIso(), updatedAt: nowIso(), acceptedAt: null };
      await store.set(key, seat);
      const idx = await store.get(`email:${email}`).catch(() => null);
      if (idx && idx.userId) await deps.notifyUser(idx.userId, "national_seat_invite", `${brandDisplayName(accountUser)} invited you to join their team on Magpie. Open your dashboard to accept.`, {}).catch(() => {});
      await logEvent({ type: "national_seat_invited", actorId: user.id, actorRole: "business", subjectId: accountUser.id, market: null, data: { email, role } });
      return json(201, { seat: { email, status: "invited", role, invitedAt: seat.createdAt } });
    }
    if (seg.length === 2 && method === "DELETE") {
      const email = String(b.email || "").trim().toLowerCase();
      const key = `nseat:${accountUser.id}:${email}`;
      const seat = await store.get(key);
      if (!seat || seat.status === "removed" || seat.status === "left") return err(404, "That email is not on your team list.");
      if (viewerRole === "admin" && seatRoleOf(seat) === "admin") return err(403, "Admins can remove member seats. Only the account owner removes an admin.");
      seat.status = "removed";
      seat.updatedAt = nowIso();
      await store.set(key, seat);
      if (seat.memberId) {
        const m = await store.get(`user:${seat.memberId}`);
        if (m && m.business && m.business.seatOf === accountUser.id) {
          m.business = restoredNationalBusiness(m, seat);
          await store.set(`user:${m.id}`, m);
        }
      }
      await logEvent({ type: "national_seat_removed", actorId: user.id, actorRole: "business", subjectId: accountUser.id, market: null, data: { email } });
      return json(200, { ok: true });
    }
    return err(404, "Not found");
  }

  return err(404, "Not found");
}

function campaign0Focus(user) {
  return (user.business && user.business.focusMarkets) || [];
}

// The business's own view of its campaign: hand counts included —
// the no-counts rule binds creator surfaces, not a business's view
// of its own campaign (spec §5.1).
function businessCampaignView(campaign, hands) {
  const list = hands || [];
  // PL-17: the brand always sees its true state in plain words.
  let brandStateLine = "";
  if (campaign.status === AWAITING_RELEASE_STATUS) brandStateLine = AWAITING_RELEASE_LINE;
  else if (campaign.status === "draft" && campaign.reviewNote) brandStateLine = "Magpie sent this campaign back to draft. " + campaign.reviewNote;
  else if (campaign.status === "draft" && campaign.sentBackAt) brandStateLine = "Magpie sent this campaign back to draft. Edit it and publish again when it is ready.";
  return {
    ...campaign,
    status: campaign.status,
    awaitingRelease: campaign.status === AWAITING_RELEASE_STATUS,
    brandStateLine,
    handCount: list.filter((h) => h.status === "raised" || h.status === "picked").length,
    raisedCount: list.filter((h) => h.status === "raised").length,
    pickedCount: list.filter((h) => h.status === "picked").length,
    invitedCount: list.filter((h) => h.status === "invited").length,
    declinedCount: list.filter((h) => h.status === "declined").length,
    notPickedCount: list.filter((h) => h.status === "not_picked").length,
    withdrawnCount: list.filter((h) => h.status === "withdrawn").length,
    publishChecks: null,
  };
}

// ---------- the /api/admin/national/* handler (spec §10) ----------
async function nationalRollup(deps) {
  const users = await deps.allUsers();
  const accounts = users.filter((u) => isNationalBusiness(u));
  const campaigns = (await listCampaigns()).map((c) => campaignOnRead(c));
  const hands = await listAllHands();
  const byStatus = {};
  for (const c of campaigns) byStatus[c.status] = (byStatus[c.status] || 0) + 1;
  // Brand-never-picks nudge (spec §13): campaigns whose deadline
  // passed 14+ days ago with no picks made. Surfaced in the admin
  // roll-up so the team can close them out; raisers flip to
  // not_picked when the campaign is closed from here.
  const staleNoPicks = [];
  const now = Date.now();
  for (const c of campaigns) {
    if (c.status !== "closed" || !c.raiseByAt) continue;
    if (now - Date.parse(c.raiseByAt) < 14 * 24 * 3600 * 1000) continue;
    const ch = hands.filter((h) => h.campaignId === c.id);
    if (ch.length && !ch.some((h) => h.status === "picked")) staleNoPicks.push({ campaignId: c.id, title: c.title, businessId: c.businessId, raiseByAt: c.raiseByAt, handsWaiting: ch.filter((h) => h.status === "raised").length });
  }
  return {
    accounts: accounts.length,
    verifiedAccounts: accounts.filter((u) => u.business && u.business.verifiedAt).length,
    campaignsByStatus: byStatus,
    campaigns: campaigns.length,
    hands: hands.filter((h) => h.status === "raised" || h.status === "picked").length,
    picks: hands.filter((h) => h.status === "picked").length,
    staleNoPicks,
  };
}

async function handleAdminNationalApi(ctx) {
  const { user, seg, method, event, deps } = ctx;
  const { json, err, parseBody, nowIso } = deps;
  // seg: ["admin", "national", ...]

  if (seg.length === 2 && method === "GET") {
    const users = await deps.allUsers();
    const accounts = users.filter((u) => isNationalBusiness(u)).map((u) => adminAccountView(u));
    const campaigns = (await listCampaigns()).map((c) => campaignOnRead(c));
    const brands = await usersByIds(campaigns.map((c) => c.businessId));
    const hands = await listAllHands();
    const gate = await nationalPublishGateState(deps);
    const view = (c) => ({ ...businessCampaignView(c, hands.filter((h) => h.campaignId === c.id)), brandName: brands.get(c.businessId) ? brandDisplayName(brands.get(c.businessId)) : "", verified: !!(brands.get(c.businessId) && brands.get(c.businessId).business && brands.get(c.businessId).business.verifiedAt) });
    return json(200, {
      rollup: await nationalRollup(deps),
      gate,
      // PL-17: the pre-publish review queue. Awaiting campaigns
      // only, oldest first, each row carrying everything an Admin
      // needs to release or send it back.
      releaseQueue: campaigns.filter((c) => c.status === AWAITING_RELEASE_STATUS)
        .sort((a, z) => String(a.submittedAt || a.createdAt || "") < String(z.submittedAt || z.createdAt || "") ? -1 : 1)
        .map((c) => ({ ...view(c), submittedAt: c.submittedAt || c.createdAt || null })),
      accounts,
      campaigns: campaigns.map(view),
      markets: MARKETS.map((m) => m.name),
    });
  }

  // PL-17: Admin releases or re-arms the stored hold. This flips
  // stored state only; a live market still overrides it (the
  // effective state in the response says so truthfully).
  if (seg.length === 3 && seg[2] === "publish-gate" && method === "POST") {
    const b = parseBody(event);
    const on = b.hold !== undefined ? !!b.hold : (b.on !== undefined ? !!b.on : b.state !== "off");
    await setNationalPublishGate(on, user.id, nowIso);
    const gate = await nationalPublishGateState(deps);
    await logEvent({ type: on ? "national_publish_gate_armed" : "national_publish_gate_released", actorId: user.id, actorRole: "admin", subjectId: null, market: null, data: { effectiveOn: gate.effectiveOn, anyMarketLive: gate.anyMarketLive } });
    return json(200, { gate });
  }

  // PL-17: release one held campaign. It goes open under all the
  // existing fences (approved and finished creators only).
  if (seg.length === 5 && seg[2] === "campaigns" && seg[4] === "release" && method === "POST") {
    const campaign = await getCampaign(seg[3]);
    if (!campaign) return err(404, "Campaign not found");
    if (campaign.status !== AWAITING_RELEASE_STATUS) return err(409, "Only a campaign waiting for release can be released. This campaign is " + campaign.status + ".");
    const ts = nowIso();
    campaign.status = "open";
    campaign.publishedAt = ts;
    campaign.releasedAt = ts;
    campaign.releasedBy = user.id;
    campaign.updatedAt = ts;
    await store.set(`ncampaign:${campaign.id}`, campaign);
    if (deps.notifyUser) await deps.notifyUser(campaign.businessId, "national_campaign_released", `Your campaign "${campaign.title}" is now open. Creators who are approved and have finished their profile can raise a hand.`, { campaignId: campaign.id });
    await logEvent({ type: "national_campaign_released", actorId: user.id, actorRole: "admin", subjectId: campaign.id, market: null, data: { title: campaign.title, businessId: campaign.businessId } });
    return json(200, { campaign: businessCampaignView(campaignOnRead(campaign), await listHandsForCampaign(campaign.id)) });
  }

  // PL-17: send one held campaign back to the brand as a draft,
  // with a plain reason the brand can see on its own list.
  if (seg.length === 5 && seg[2] === "campaigns" && seg[4] === "send-back" && method === "POST") {
    const campaign = await getCampaign(seg[3]);
    if (!campaign) return err(404, "Campaign not found");
    if (campaign.status !== AWAITING_RELEASE_STATUS) return err(409, "Only a campaign waiting for release can be sent back. This campaign is " + campaign.status + ".");
    const b = parseBody(event);
    const ts = nowIso();
    campaign.status = "draft";
    campaign.sentBackAt = ts;
    campaign.reviewNote = String(b.reason || b.note || "").trim().slice(0, 500) || null;
    campaign.submittedAt = null;
    campaign.updatedAt = ts;
    await store.set(`ncampaign:${campaign.id}`, campaign);
    if (deps.notifyUser) await deps.notifyUser(campaign.businessId, "national_campaign_sent_back", `Magpie sent your campaign "${campaign.title}" back to draft.${campaign.reviewNote ? " Note from the Magpie team: " + campaign.reviewNote : " Open your campaigns list, edit it, and publish again when it is ready."}`, { campaignId: campaign.id });
    await logEvent({ type: "national_campaign_sent_back", actorId: user.id, actorRole: "admin", subjectId: campaign.id, market: null, data: { title: campaign.title, businessId: campaign.businessId, reason: campaign.reviewNote } });
    return json(200, { campaign: businessCampaignView(campaignOnRead(campaign), await listHandsForCampaign(campaign.id)) });
  }

  // Create a national account (spec §10). Admin only; lands
  // pending in the same review pipeline as any business. No email
  // is sent automatically — first contact is by hand.
  if (seg.length === 3 && seg[2] === "accounts" && method === "POST") {
    const b = parseBody(event);
    const email = String(b.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return err(400, "A valid email is required");
    const name = deps.plausibleBizName ? deps.plausibleBizName(b.businessName || b.brandName || "") : String(b.businessName || b.brandName || "").trim();
    if (!name) return err(400, "Give the business its real name — creators see it on every campaign.");
    const website = validateWebsiteUrl(b.website);
    if (!website.ok) return err(400, website.error);
    const existing = await store.get(`email:${email}`);
    if (existing) return err(409, "An account with this email already exists. One email is one account on Magpie, so this brand needs its own email or the existing account's owner.");
    // Same website host already on a national account: a warning,
    // not a block (an agency may run two brands) — spec §13.
    const users = await deps.allUsers();
    const sameHost = users.filter((u) => isNationalBusiness(u) && websiteHostOf(u.business.website) === website.host).map((u) => ({ id: u.id, brandName: brandDisplayName(u), email: u.email }));
    const record = buildNationalBusinessUser({ ...b, email, businessName: name, brandName: b.brandName || name, website: website.url }, deps);
    await store.set(`user:${record.id}`, record);
    await store.set(`email:${email}`, { userId: record.id });
    await logEvent({ type: "national_account_created", actorId: user.id, actorRole: "admin", subjectId: record.id, market: null, data: { brandName: record.business.brandName, websiteHost: website.host } });
    return json(201, { account: adminAccountView(record), sameWebsiteWarning: sameHost.length ? sameHost : null });
  }

  if (seg.length === 5 && seg[2] === "accounts") {
    const target = await store.get(`user:${seg[3]}`);
    if (!target || target.role !== "business" || !target.business) return err(404, "Business not found");
    const action = seg[4];

    if (action === "verify" && method === "POST") {
      if (!isNationalBusiness(target)) return err(400, "Only a national account carries the Verified brand check.");
      const b = parseBody(event);
      if (b.verified === false) {
        target.business = { ...target.business, verifiedAt: null, verifiedBy: null, verifyChecklist: null };
        target.updatedAt = nowIso();
        await store.set(`user:${target.id}`, target);
        await logEvent({ type: "national_brand_unverified", actorId: user.id, actorRole: "admin", subjectId: target.id, market: null, data: {} });
        return json(200, { account: adminAccountView(target) });
      }
      const checklist = b.checklist || {};
      const missing = VERIFY_CHECKLIST_KEYS.filter((k) => checklist[k] !== true);
      if (missing.length) return err(400, "Finish the verification checklist first: the website resolves and belongs to the brand, the brand name matches the site, and a real product or store exists at the other end.");
      target.business = { ...target.business, verifiedAt: nowIso(), verifiedBy: user.id, verifyChecklist: { websiteResolves: true, nameMatches: true, storeExists: true } };
      target.updatedAt = nowIso();
      await store.set(`user:${target.id}`, target);
      await logEvent({ type: "national_brand_verified", actorId: user.id, actorRole: "admin", subjectId: target.id, market: null, data: { checklist: target.business.verifyChecklist } });
      return json(200, { account: adminAccountView(target) });
    }

    if (action === "convert" && method === "POST") {
      if (isNationalBusiness(target)) return err(409, "This account is already a national account.");
      const offers = (await store.list("offer:")).map((r) => r.value).filter((o) => o && o.businessId === target.id);
      if (offers.length) return err(409, `This business has ${offers.length} offer${offers.length === 1 ? "" : "s"} on record, so it cannot convert to a national account in this build. Conversion is only for accounts with no offers yet.`);
      const b = parseBody(event);
      const oldPlan = { plan: target.business.plan || null, planName: target.business.planName || null, planPriceMonthly: target.business.planPriceMonthly != null ? target.business.planPriceMonthly : null, market: target.market };
      const website = b.website ? validateWebsiteUrl(b.website) : { ok: true, url: target.business.website || "" };
      if (!website.ok) return err(400, website.error);
      target.business = {
        ...target.business,
        scope: "national",
        brandName: String(b.brandName || target.business.brandName || target.business.businessName || "").trim().slice(0, 120),
        website: website.url || target.business.website || "",
        logoUrl: String(b.logoUrl !== undefined ? b.logoUrl : target.business.logoUrl || "").trim().slice(0, 500),
        brandAbout: String(b.brandAbout !== undefined ? b.brandAbout : target.business.brandAbout || target.business.about || "").trim().slice(0, 600),
        focusMarkets: b.focusMarkets !== undefined ? cleanFocusMarkets(b.focusMarkets) : cleanFocusMarkets(target.business.focusMarkets),
        verifiedAt: null, verifiedBy: null, verifyChecklist: null,
        plan: null, planName: null, planPriceMonthly: null, planMinMonths: null,
        billingStatus: "National account. No plan yet: Magpie will share plan options before anything is ever charged.",
        planSelectedAt: null,
      };
      target.market = NATIONAL_MARKET;
      target.city = "";
      // A national account has no territory: any partner stamp
      // comes off, and is preserved in the audit event (spec §7.5).
      const oldPartnerId = target.partnerId || null;
      delete target.partnerId;
      target.updatedAt = nowIso();
      await store.set(`user:${target.id}`, target);
      await logEvent({ type: "national_account_converted", actorId: user.id, actorRole: "admin", subjectId: target.id, market: null, data: { fromMarket: oldPlan.market, oldPlan, oldPartnerId } });
      return json(200, { account: adminAccountView(target) });
    }
    return err(404, "Not found");
  }

  // Campaign moderation (spec §10): close a campaign with an
  // admin note. Closing flips waiting raisers to not_picked with
  // the standard close-out, so nobody waits in silence.
  if (seg.length === 5 && seg[2] === "campaigns" && seg[4] === "close" && method === "POST") {
    const campaign = await getCampaign(seg[3]);
    if (!campaign) return err(404, "Campaign not found");
    const b = parseBody(event);
    const ts = nowIso();
    const hands = await listHandsForCampaign(campaign.id);
    let flipped = 0;
    for (const h of hands) {
      if (h.status !== "raised") continue;
      h.status = "not_picked";
      h.decidedBy = user.id;
      h.updatedAt = ts;
      await store.set(`nhand:${campaign.id}:${h.creatorId}`, h);
      flipped += 1;
      await deps.notifyUser(h.creatorId, "national_not_picked", `A Magpie campaign you raised your hand for has closed. You are first in line for the brand's next campaign.`, { campaignId: campaign.id });
    }
    campaign.status = "closed";
    campaign.closedBy = "admin";
    campaign.adminNote = String(b.note || "").trim().slice(0, 500) || null;
    campaign.updatedAt = ts;
    await store.set(`ncampaign:${campaign.id}`, campaign);
    await deps.notifyUser(campaign.businessId, "national_campaign_closed", `Magpie closed your campaign "${campaign.title}". ${campaign.adminNote ? "Note from the Magpie team: " + campaign.adminNote : "Open your campaigns list for details."}`, { campaignId: campaign.id });
    await logEvent({ type: "national_campaign_admin_closed", actorId: user.id, actorRole: "admin", subjectId: campaign.id, market: null, data: { note: campaign.adminNote, notPicked: flipped } });
    return json(200, { campaign: businessCampaignView(campaignOnRead(campaign), await listHandsForCampaign(campaign.id)), notPicked: flipped });
  }

  // Attributed results entry (spec §4.3): admin/ops enter what the
  // brand's store reported. Labeled as brand-store-reported on
  // every surface that shows it; never presented as live-synced.
  if (seg.length === 5 && seg[2] === "campaigns" && seg[4] === "results" && method === "POST") {
    const campaign = await getCampaign(seg[3]);
    if (!campaign) return err(404, "Campaign not found");
    const b = parseBody(event);
    const creatorId = String(b.creatorId || "");
    const f = await getFulfillment(campaign.id, creatorId);
    if (!f) return err(404, "No fulfillment record for that creator on this campaign.");
    if (b.ordersAttributed !== undefined) { const n = Number(b.ordersAttributed); f.ordersAttributed = Number.isFinite(n) && n >= 0 ? Math.round(n) : null; }
    if (b.revenueAttributed !== undefined) { const n = Number(b.revenueAttributed); f.revenueAttributed = Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; }
    if (b.resultNote !== undefined) f.resultNote = String(b.resultNote || "").trim().slice(0, 500);
    if (f.ordersAttributed != null || f.revenueAttributed != null) f.resultsEnteredBy = user.id;
    f.updatedAt = nowIso();
    await store.set(`nfulfill:${campaign.id}:${creatorId}`, f);
    await logEvent({ type: "national_results_entered", actorId: user.id, actorRole: "admin", subjectId: campaign.id, market: null, data: { creatorId, ordersAttributed: f.ordersAttributed, revenueAttributed: f.revenueAttributed } });
    return json(200, { fulfillment: f });
  }

  return err(404, "Not found");
}

function adminAccountView(u) {
  const b = u.business || {};
  return {
    id: u.id,
    email: u.email,
    scope: "national",
    brandName: brandDisplayName(u),
    businessName: b.businessName || "",
    website: b.website || "",
    websiteHost: websiteHostOf(b.website) || null,
    logoUrl: b.logoUrl || null,
    status: u.status,
    accessState: b.accessState === "active" ? "active" : "founding",
    verified: !!b.verifiedAt,
    verifiedAt: b.verifiedAt || null,
    verifiedBy: b.verifiedBy || null,
    focusMarkets: b.focusMarkets || [],
    market: NATIONAL_MARKET,
    plan: null,
    createdAt: u.createdAt,
  };
}

// ---------- Maggie (Sig) scoped facts (spec §8) ----------
// A national business's Maggie reads its own records only: its
// campaigns, hands, picks, fulfillments. No other business, no
// platform aggregates, no creator private data beyond the
// shipping details a PICKED creator submitted for their own gift.
async function sigBusinessNational(user) {
  if (!isNationalBusiness(user)) return null;
  const campaigns = (await listCampaigns()).map((c) => campaignOnRead(c)).filter((c) => c.businessId === user.id);
  const hands = (await listAllHands()).filter((h) => h.businessId === user.id);
  const out = {
    scope: "national",
    brandName: brandDisplayName(user),
    verified: !!(user.business && user.business.verifiedAt),
    campaigns: campaigns.map((c) => ({
      title: c.title, status: c.status, picksCount: c.picksCount,
      hands: hands.filter((h) => h.campaignId === c.id && (h.status === "raised" || h.status === "picked")).length,
      picks: hands.filter((h) => h.campaignId === c.id && h.status === "picked").length,
      raiseByAt: c.raiseByAt || null,
    })),
  };
  return out;
}

// A creator's own national hands are the creator's own data:
// brand, campaign, and their own state in plain words. Other
// creators' hands and hand counts never appear here.
async function sigCreatorNationalHands(user) {
  if (!user || user.role !== "creator") return [];
  const hands = (await listAllHands()).filter((h) => h.creatorId === user.id);
  if (!hands.length) return [];
  const campaigns = await store.getMany(hands.map((h) => `ncampaign:${h.campaignId}`));
  const campaignById = new Map(campaigns.map((r) => [r.value && r.value.id, r.value]));
  const brands = await usersByIds(hands.map((h) => h.businessId));
  return hands.map((h) => {
    const c = campaignById.get(h.campaignId);
    const brand = brands.get(h.businessId);
    return {
      brandName: brand ? brandDisplayName(brand) : "A national brand",
      campaignTitle: c ? c.title : "A campaign",
      status: h.status,
      line: HAND_STATE_LINES[h.status] || "",
    };
  });
}
