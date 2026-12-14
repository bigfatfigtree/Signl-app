// Magpie Local Affiliate (Build -383, Jeff, 2026-12-14).
// Feature Build 2: the LOCAL affiliate lane from
// affiliate-local-solution-2026-12-12/SOLUTION.md, v1.
//
// The creator's code is the receipt. A local business turns on
// an affiliate offer (a preset customer perk + a preset
// commission), a creator accepts and gets her own code on the
// Build -351 rails (the national lane's code/link builders in
// lib/national.js: handle + suffix code, the business's website
// with ?ref=CODE as the tracked link), a follower says the code
// at the counter, staff tap it in on the Counter rail and type
// the ticket total, and that tap is the record. The campaign
// report both sides read shows visits, sales and commission
// owed, computed from the same redemption records by the same
// functions, so the numbers cannot drift apart. The business
// pays the creator monthly off that report; Magpie moves no
// money in this lane.
//
// MAGPIE'S CUT IS ZERO, in code and in copy (Jeff's standing
// rule): the commission owed to the creator is the FULL
// commission % of the ticket total the business entered. Every
// redemption record stores magpieCut: 0 and creatorEarns equal
// to the whole commission. There is no platform percentage,
// skim or deduction anywhere in this module.
//
// Records (prefixes owned by this module):
//   affoffer:{offerId}                 the local affiliate offer:
//     { id, businessId, businessName, market, kind:
//       "affiliate_local", perk: { id, kind, pct, amount, label },
//       commissionPct, status: "open" | "off", staffBriefing,
//       createdAt, updatedAt }
//   affofferbybiz:{businessId}:{offerId}  { offerId } the
//       business's own offers index (one bounded prefix read)
//   affaccept:{offerId}:{creatorId}    one creator's acceptance:
//     { offerId, creatorId, creatorName, creatorHandle,
//       businessId, code, link, status: "active", acceptedAt }
//   affacceptbycreator:{creatorId}:{offerId}  { offerId } the
//       creator's own acceptances index
//   affcode-by-code:{NORMAL}           { offerId, creatorId }
//       typed-entry lookup index (NORMAL is the code with the
//       dash and spaces removed, uppercased — the walkin.js
//       index discipline)
//   affredeem:{offerId}:{creatorId}:{id}  one counter redemption:
//     { id, offerId, creatorId, businessId, market, code,
//       ticketTotal, commissionPct, commissionOwed, creatorEarns,
//       magpieCut: 0, redeemedAt, via: "owner" | "staff" | "admin" }
// Redemption keys carry offer + creator so one creator's totals
// on one offer are ONE bounded prefix read of her own records,
// and an offer's totals are one bounded prefix read of the
// offer's records (the LOADER RULE: never a scan of the whole
// affredeem: prefix, never a serial per-key loop).
//
// Rules from the design, enforced here:
//   - Perks come from PRESETS only (percent off first); a free
//     -form perk never validates.
//   - Commission is 5, 10 or 15% only, 10 presented as the
//     standard; a free-entry percent never validates.
//   - One code per ticket: a redemption names exactly ONE code
//     for ONE ticket total; a request carrying two codes is
//     refused, and the same code tapped again with the same
//     ticket total inside 10 minutes is the same ticket being
//     re-tapped (deduped, writes nothing).
//   - A creator cannot redeem her own code.
//   - Commission is computed on the ticket total the business
//     entered, per redemption, rounded to cents when the tap
//     lands; totals are sums of the stored per-redemption
//     amounts, identical on both sides by construction.

const crypto = require("crypto");
const national = require("./national.js");

const AFFILIATE_COMMISSION_PRESETS_383 = [5, 10, 15];
const AFFILIATE_COMMISSION_STANDARD_383 = 10;
const AFFILIATE_STAFF_BRIEFING_383 = "When someone says a creator's name, tap it in.";
const AFFILIATE_DEDUPE_MS_383 = 10 * 60 * 1000;
const AFFILIATE_MAX_TICKET_383 = 100000;

// Percent-off presets first (the design's preset order), then
// dollars off, then a free add-on. The id is the whole perk:
// a business picks a preset, never types a perk.
const AFFILIATE_PERK_PRESETS_383 = [
  { id: "pct5", kind: "percent_off", pct: 5, amount: null, label: "5% off" },
  { id: "pct10", kind: "percent_off", pct: 10, amount: null, label: "10% off" },
  { id: "pct15", kind: "percent_off", pct: 15, amount: null, label: "15% off" },
  { id: "pct20", kind: "percent_off", pct: 20, amount: null, label: "20% off" },
  { id: "dollars5", kind: "dollars_off", pct: null, amount: 5, label: "$5 off" },
  { id: "dollars10", kind: "dollars_off", pct: null, amount: 10, label: "$10 off" },
  { id: "free_addon", kind: "free_addon", pct: null, amount: null, label: "A free add-on" },
];

function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

function perkPreset383(id) {
  return AFFILIATE_PERK_PRESETS_383.find((p) => p.id === String(id || "")) || null;
}

// The perk a business picked, or null. Accepts the preset id
// directly, or a { perkId } / { id } shape; anything else —
// free text, a typed percent, a typed amount — is not a perk.
function cleanPerk383(input) {
  if (!input) return null;
  const id = typeof input === "string" ? input : (input.perkId || input.id || null);
  const preset = perkPreset383(id);
  if (!preset) return null;
  // A preset id carrying DIFFERENT numbers than the preset is a
  // free-form perk wearing a preset's name: refuse it.
  if (typeof input === "object") {
    if (input.pct !== undefined && input.pct !== null && Number(input.pct) !== preset.pct) return null;
    if (input.amount !== undefined && input.amount !== null && Number(input.amount) !== preset.amount) return null;
    if (input.kind !== undefined && input.kind !== preset.kind) return null;
  }
  return { id: preset.id, kind: preset.kind, pct: preset.pct, amount: preset.amount, label: preset.label };
}

// The commission a business picked, or null. Presets only:
// any other number (7, 12, 1, 20) is a free entry and refuses.
function cleanCommission383(input) {
  const n = Number(input);
  return AFFILIATE_COMMISSION_PRESETS_383.includes(n) ? n : null;
}

function affiliateCodeIndexKey383(code) {
  return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// The stacked cost line the setup flow shows before the offer
// turns on (the design: perk + commission in plain words).
function stackedLine383(perk, commissionPct) {
  if (!perk) return "";
  const perkPart = perk.kind === "percent_off" ? `${perk.pct}% off for the customer` : perk.kind === "dollars_off" ? `$${perk.amount} off for the customer` : "a free add-on for the customer";
  return `${perkPart}, and ${commissionPct}% of the ticket to the creator. Magpie takes no cut of it.`;
}

function offerView383(offer) {
  if (!offer) return null;
  return {
    id: offer.id,
    businessId: offer.businessId,
    businessName: offer.businessName,
    market: offer.market,
    kind: "affiliate",
    perk: offer.perk,
    perkLabel: offer.perk ? offer.perk.label : "",
    commissionPct: offer.commissionPct,
    status: offer.status,
    staffBriefing: offer.staffBriefing || AFFILIATE_STAFF_BRIEFING_383,
    stackedLine: stackedLine383(offer.perk, offer.commissionPct),
    noCutLine: "Magpie takes no cut of affiliate earnings. The business pays the creator monthly off this report.",
    createdAt: offer.createdAt,
    updatedAt: offer.updatedAt,
  };
}

// Create (or re-validate) a local affiliate offer for a local
// business. Pure validation + record build; the router owns
// auth and storage of the returned record via saveOffer383.
function buildOffer383(businessUser, input, nowIso) {
  const b = input || {};
  const perk = cleanPerk383(b.perk !== undefined ? b.perk : b.perkId);
  if (!perk) return { error: "Pick a customer perk from the preset list.", status: 400 };
  const commissionPct = cleanCommission383(b.commissionPct);
  if (commissionPct === null) return { error: "Pick a commission from the presets: 5%, 10% (the standard) or 15%.", status: 400 };
  const ts = nowIso || new Date().toISOString();
  return {
    offer: {
      id: crypto.randomUUID(),
      businessId: businessUser.id,
      businessName: (businessUser.business && businessUser.business.businessName) || businessUser.name || "",
      market: businessUser.market || null,
      kind: "affiliate_local",
      perk,
      commissionPct,
      status: "open",
      staffBriefing: AFFILIATE_STAFF_BRIEFING_383,
      createdAt: ts,
      updatedAt: ts,
    },
  };
}

async function saveOffer383(store, offer) {
  await store.set(`affoffer:${offer.id}`, offer);
  await store.set(`affofferbybiz:${offer.businessId}:${offer.id}`, { offerId: offer.id });
  return offer;
}

async function offerById383(store, offerId) {
  if (!offerId) return null;
  return (await store.get(`affoffer:${offerId}`)) || null;
}

// A business's own offers: one bounded prefix read of its index,
// then one getMany for the records (never a serial loop).
async function offersForBusiness383(store, businessId) {
  const idx = await store.list(`affofferbybiz:${businessId}:`);
  const ids = idx.map((r) => r.value && r.value.offerId).filter(Boolean);
  if (!ids.length) return [];
  const rows = await store.getMany(ids.map((id) => `affoffer:${id}`));
  return rows.map((r) => r.value).filter(Boolean);
}

// Every open affiliate offer (the creator board read): one
// prefix list of the affoffer: records themselves, the
// allOffers() pattern.
async function openOffers383(store) {
  const rows = await store.list("affoffer:");
  return rows.map((r) => r.value).filter((o) => o && o.status === "open");
}

// A creator accepts an open offer: her code is minted on the
// -351 rails (same builder the national lane uses, keyed to
// this offer), and her tracked link is the business's website
// with ?ref=CODE when the business has one. Idempotent: a
// second accept returns the existing acceptance untouched.
async function acceptOffer383(store, offer, creatorUser, businessUser, nowIso) {
  const existing = await store.get(`affaccept:${offer.id}:${creatorUser.id}`);
  if (existing) return { acceptance: existing, created: false };
  const code = national.affiliateCodeFor351(creatorUser, { id: offer.id });
  const link = national.affiliateLinkFor351(businessUser || {}, code);
  const acceptance = {
    offerId: offer.id,
    creatorId: creatorUser.id,
    creatorName: creatorUser.name || "",
    creatorHandle: (creatorUser.creator && creatorUser.creator.handle) || "",
    businessId: offer.businessId,
    code,
    link,
    status: "active",
    acceptedAt: nowIso || new Date().toISOString(),
  };
  await store.set(`affaccept:${offer.id}:${creatorUser.id}`, acceptance);
  await store.set(`affacceptbycreator:${creatorUser.id}:${offer.id}`, { offerId: offer.id });
  await store.set(`affcode-by-code:${affiliateCodeIndexKey383(code)}`, { offerId: offer.id, creatorId: creatorUser.id });
  return { acceptance, created: true };
}

async function acceptanceFor383(store, offerId, creatorId) {
  if (!offerId || !creatorId) return null;
  return (await store.get(`affaccept:${offerId}:${creatorId}`)) || null;
}

// A creator's acceptances: her own index prefix, then getMany.
async function acceptancesForCreator383(store, creatorId) {
  const idx = await store.list(`affacceptbycreator:${creatorId}:`);
  const ids = idx.map((r) => r.value && r.value.offerId).filter(Boolean);
  if (!ids.length) return [];
  const rows = await store.getMany(ids.map((id) => `affaccept:${id}:${creatorId}`));
  return rows.map((r) => r.value).filter(Boolean);
}

// An offer's acceptances: one bounded prefix read.
async function acceptancesForOffer383(store, offerId) {
  const rows = await store.list(`affaccept:${offerId}:`);
  return rows.map((r) => r.value).filter(Boolean);
}

// THE totals. One function, both sides: visits = redemption
// count, sales = the sum of the ticket totals the business
// entered, commissionOwed = the sum of the stored
// per-redemption commissions (each already the FULL preset %
// of its ticket, Magpie's cut zero). The business report sums
// these per-creator rows; the creator's own line is the same
// row for her acceptance. Same records, same sums.
async function totalsForAcceptance383(store, offerId, creatorId) {
  const rows = await store.list(`affredeem:${offerId}:${creatorId}:`);
  let sales = 0;
  let commissionOwed = 0;
  for (const r of rows) {
    const v = r.value || {};
    sales += Number(v.ticketTotal) || 0;
    commissionOwed += Number(v.commissionOwed) || 0;
  }
  return { visits: rows.length, sales: round2(sales), commissionOwed: round2(commissionOwed) };
}

async function reportForOffer383(store, offer) {
  const acceptances = await acceptancesForOffer383(store, offer.id);
  // One bounded prefix read of the offer's own redemption
  // records, grouped by creator in memory (the LOADER RULE: no
  // serial per-creator loop). The sums are over the same stored
  // per-redemption fields totalsForAcceptance383 sums, so a
  // creator's row here equals her own totals read exactly.
  const redeemRows = await store.list(`affredeem:${offer.id}:`);
  const byCreator = new Map();
  for (const r of redeemRows) {
    const v = r.value || {};
    if (!v.creatorId) continue;
    const cur = byCreator.get(v.creatorId) || { visits: 0, sales: 0, commissionOwed: 0 };
    cur.visits += 1;
    cur.sales += Number(v.ticketTotal) || 0;
    cur.commissionOwed += Number(v.commissionOwed) || 0;
    byCreator.set(v.creatorId, cur);
  }
  const creators = [];
  let visits = 0;
  let sales = 0;
  let commissionOwed = 0;
  for (const a of acceptances) {
    const raw = byCreator.get(a.creatorId) || { visits: 0, sales: 0, commissionOwed: 0 };
    const t = { visits: raw.visits, sales: round2(raw.sales), commissionOwed: round2(raw.commissionOwed) };
    visits += t.visits;
    sales += t.sales;
    commissionOwed += t.commissionOwed;
    creators.push({
      creatorId: a.creatorId,
      creatorName: a.creatorName,
      creatorHandle: a.creatorHandle,
      code: a.code,
      link: a.link,
      visits: t.visits,
      sales: t.sales,
      commissionOwed: t.commissionOwed,
    });
  }
  return {
    offer: offerView383(offer),
    totals: { visits, sales: round2(sales), commissionOwed: round2(commissionOwed) },
    creators,
    settleLine: "The business pays each creator monthly off this report. Magpie takes no cut of affiliate earnings.",
  };
}

// The one counter redemption. Input is ONE creator code plus
// the ticket total the staff member typed; the tap is the
// record. Validates, in order: exactly one code (one code per
// ticket), a real ticket total, the code is real, the offer is
// on, the code belongs to THIS business, and the person
// redeeming is not the creator herself. Commission = the full
// preset % of the entered ticket total; magpieCut is stored
// as 0 on every record.
async function redeemAffiliate383(store, args) {
  const a = args || {};
  const nowMs = typeof a.nowMs === "number" ? a.nowMs : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const codes = Array.isArray(a.codes) ? a.codes.map((c) => String(c || "").trim()).filter(Boolean) : null;
  if (codes && codes.length > 1) return { ok: false, status: 400, error: "One code per ticket. Enter the one creator code for this ticket." };
  const codeInput = String((codes && codes[0]) || a.code || "").trim();
  if (!codeInput) return { ok: false, status: 400, error: "Enter the creator's affiliate code." };
  const ticketTotal = round2(a.ticketTotal);
  if (!Number.isFinite(ticketTotal) || ticketTotal <= 0) return { ok: false, status: 400, error: "Type the ticket total from the register." };
  if (ticketTotal > AFFILIATE_MAX_TICKET_383) return { ok: false, status: 400, error: "That ticket total looks too large. Check it against the register and try again." };
  const idx = await store.get(`affcode-by-code:${affiliateCodeIndexKey383(codeInput)}`);
  if (!idx || !idx.offerId || !idx.creatorId) return { ok: false, status: 404, error: "That code does not match any affiliate code. Check it and try again." };
  const acceptance = await acceptanceFor383(store, idx.offerId, idx.creatorId);
  if (!acceptance || acceptance.status !== "active") return { ok: false, status: 404, error: "That code does not match any affiliate code. Check it and try again." };
  const offer = await offerById383(store, idx.offerId);
  if (!offer) return { ok: false, status: 404, error: "That code does not match any affiliate code. Check it and try again." };
  if (offer.status !== "open") return { ok: false, status: 409, error: "That business's affiliate offer is off right now, so this code cannot be redeemed." };
  if (a.businessId && offer.businessId !== a.businessId) {
    return { ok: false, status: 403, error: "That code belongs to a different business, so it cannot be redeemed here." };
  }
  if (a.actorId && a.actorId === acceptance.creatorId) {
    return { ok: false, status: 403, error: "A creator cannot redeem her own code." };
  }
  // Same ticket re-tap guard: the same code with the same
  // ticket total inside the window is the same ticket.
  const prior = (await store.list(`affredeem:${offer.id}:${acceptance.creatorId}:`)).map((r) => r.value).filter(Boolean);
  const dupe = prior.find((r) => Number(r.ticketTotal) === ticketTotal && nowMs - Date.parse(r.redeemedAt || "") < AFFILIATE_DEDUPE_MS_383);
  if (dupe) {
    const t = await totalsForAcceptance383(store, offer.id, acceptance.creatorId);
    return { ok: true, deduped: true, offer, acceptance, totals: t };
  }
  const commissionOwed = round2((ticketTotal * Number(offer.commissionPct || 0)) / 100);
  const redemption = {
    id: crypto.randomUUID(),
    offerId: offer.id,
    creatorId: acceptance.creatorId,
    businessId: offer.businessId,
    market: offer.market || null,
    code: acceptance.code,
    ticketTotal,
    commissionPct: offer.commissionPct,
    commissionOwed,
    creatorEarns: commissionOwed,
    magpieCut: 0,
    redeemedAt: nowIso,
    via: a.via === "staff" || a.via === "admin" ? a.via : "owner",
  };
  await store.set(`affredeem:${offer.id}:${acceptance.creatorId}:${redemption.id}`, redemption);
  const totals = await totalsForAcceptance383(store, offer.id, acceptance.creatorId);
  return { ok: true, deduped: false, redemption, offer, acceptance, totals };
}

module.exports = {
  AFFILIATE_COMMISSION_PRESETS_383,
  AFFILIATE_COMMISSION_STANDARD_383,
  AFFILIATE_PERK_PRESETS_383,
  AFFILIATE_STAFF_BRIEFING_383,
  AFFILIATE_DEDUPE_MS_383,
  round2,
  cleanPerk383,
  cleanCommission383,
  affiliateCodeIndexKey383,
  stackedLine383,
  offerView383,
  buildOffer383,
  saveOffer383,
  offerById383,
  offersForBusiness383,
  openOffers383,
  acceptOffer383,
  acceptanceFor383,
  acceptancesForCreator383,
  acceptancesForOffer383,
  totalsForAcceptance383,
  reportForOffer383,
  redeemAffiliate383,
};
