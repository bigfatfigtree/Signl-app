// Magpie Data Moat (Build -330, Jeff, 2026-12-12).
// Pure computation only: no store, no network, no invented numbers.
// Every function returns null / empty when its inputs are not real
// stored records, and every aggregate carries its n so a reader can
// see how thin or thick the data behind it is.
//
// 1. OUTCOMES: one structured record per completed campaign,
//    assembled in the router from the booking, its post (Build
//    -326/-328 metrics), the register/redemption tally (the -226
//    report) and the business's own confirmed outcome tap.
// 2. PRICE INDEX: medians over real outcome + listed-rate records,
//    grouped market x business category x audience band. Public
//    display is gated (PUBLIC_MIN_N) and held in the router/UI.
// 3. AUDIENCE HISTORY: append-only per-creator snapshots; trend is
//    computed only when at least two real snapshots exist.
// 4. QUALITY + MATCHING: the quality score below, and the ranked
//    reasons. Weights are documented here and surfaced in the
//    admin view; the UI never claims more than these inputs.
//
// QUALITY SCORE (0-100), inputs we actually hold:
//   35% local audience share (the creator's local % in the market
//       being scored; home market uses localAudiencePct)
//   15% verification level of that share: platform-verified 100,
//       screenshot-confirmed 70, self-reported 40, none 0
//   15% profile completeness (profileCompleteOf fraction x 100)
//   15% responsiveness: share of the creator's applications /
//       messages answered, when a real denominator exists;
//       neutral 50 when there is no history yet (labeled as such)
//   20% posting reliability: on-time share of delivered posts,
//       with a no-show counting as 0 for that visit; neutral 50
//       when no visit has been redeemed yet (labeled as such)
// Campaign outcomes feed reliability + a separate outcomes summary
// (avg worth-it share, median views) shown alongside the score;
// they do not silently move the score until at least 3 outcomes
// exist for that creator, at which point worth-it share replaces
// half the reliability weight (documented in score parts).

function num(v) { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
function clamp100(n) { return Math.max(0, Math.min(100, Math.round(n))); }
function medianOf(nums) {
  const a = (nums || []).filter((n) => Number.isFinite(n)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Math.round(((a[m - 1] + a[m]) / 2) * 10) / 10;
}

function audienceBand(totalAudience) {
  const n = num(totalAudience);
  if (n === null || n <= 0) return "Not set";
  if (n < 5000) return "Under 5k";
  if (n < 25000) return "5k to 25k";
  if (n < 100000) return "25k to 100k";
  return "100k and up";
}

const WORTH = ["worth_it", "not_worth_it"];
function cleanOutcomeInput(body) {
  const b = body || {};
  const worthIt = WORTH.includes(b.worthIt) ? b.worthIt : null;
  const kind = ["redemptions", "bookings", "visits", "sales", "other", null].includes(b.outcomeKind || null) ? (b.outcomeKind || null) : null;
  let count = num(b.outcomeCount);
  if (count !== null) { count = Math.floor(count); if (count < 0 || count > 1000000) count = null; }
  if (!worthIt && !kind && count === null) return null;
  return { worthIt, outcomeKind: kind, outcomeCount: count };
}

function costPer1000Cents(costCents, views) {
  const c = num(costCents); const v = num(views);
  if (c === null || !v || v <= 0) return null;
  return Math.round((c / v) * 1000);
}

// Snapshot of one creator's audience facts, in the exact shape the
// append-only history stores (audsnap:{creatorId}:{yyyy-mm-dd}).
function audienceSnapshot330(user, atIso) {
  const c = (user && user.creator) || {};
  const perMarket = {};
  const raw = Array.isArray(c.audienceMarkets) ? c.audienceMarkets : [];
  for (const e of raw) { if (e && e.market && num(e.pct) !== null) perMarket[e.market] = num(e.pct); }
  const av = c.audienceVerification || null;
  return {
    creatorId: user.id,
    at: atIso,
    date: String(atIso || "").slice(0, 10),
    market: user.market || null,
    localAudiencePct: num(c.localAudiencePct),
    localAudienceSource: c.localAudienceSource || null,
    perMarket,
    totalAudience: num(c.totalAudience) || 0,
    stack: c.audienceStack && typeof c.audienceStack === "object" ? c.audienceStack : {},
    verificationState: av ? (av.status || "checked") : (c.localAudienceSource && c.localAudienceSource !== "Self-reported" ? c.localAudienceSource : "self_reported"),
    screenshotConfirmedAt: (c.audienceScreenshot && c.audienceScreenshot.confirmedAt) || null,
  };
}

// Trend from an ordered snapshot list. Null unless >=2 snapshots
// on different days with a local % on both ends.
function audienceTrend330(snaps) {
  const s = (snaps || []).filter((x) => x && num(x.localAudiencePct) !== null).sort((a, b) => String(a.at) < String(b.at) ? -1 : 1);
  if (s.length < 2) return null;
  const first = s[0]; const last = s[s.length - 1];
  if (first.date === last.date) return null;
  const delta = Math.round((num(last.localAudiencePct) - num(first.localAudiencePct)) * 10) / 10;
  const audDelta = (num(last.totalAudience) || 0) - (num(first.totalAudience) || 0);
  return {
    snapshots: s.length, fromDate: first.date, toDate: last.date,
    localPctFrom: num(first.localAudiencePct), localPctTo: num(last.localAudiencePct), localPctDelta: delta,
    audienceDelta: audDelta,
    line: delta > 0 ? `Local audience up ${delta} pts since ${first.date}` : delta < 0 ? `Local audience down ${Math.abs(delta)} pts since ${first.date}` : `Local audience steady since ${first.date}`,
  };
}

function verificationPoints330(creator) {
  const c = creator || {};
  if (c.audienceVerification && c.audienceVerification.status === "verified") return { points: 100, label: "Platform-verified" };
  if (c.audienceScreenshot && c.audienceScreenshot.confirmedAt) return { points: 70, label: "Screenshot-confirmed" };
  if (c.localAudienceSource && /screenshot/i.test(c.localAudienceSource)) return { points: 70, label: "Screenshot-confirmed" };
  if (c.localAudienceSource && /verified/i.test(c.localAudienceSource)) return { points: 100, label: "Platform-verified" };
  if (num(c.localAudiencePct) !== null) return { points: 40, label: "Self-reported" };
  return { points: 0, label: "No local % yet" };
}

const QUALITY_WEIGHTS = { local: 0.35, verification: 0.15, completeness: 0.15, responsiveness: 0.15, reliability: 0.20 };
function computeQuality330(input) {
  const i = input || {};
  const localPct = num(i.localPct);
  if (localPct === null) return null;
  const ver = verificationPoints330(i.creator || {});
  const completeness = i.completeness === null || i.completeness === undefined ? null : clamp100(num(i.completeness) || 0);
  const respDen = num(i.responsivenessDen) || 0;
  const resp = respDen > 0 ? clamp100((100 * (num(i.responsivenessNum) || 0)) / respDen) : 50;
  const delivered = num(i.delivered) || 0;
  let reliability = 50; let relBasis = "No visits yet";
  if (delivered > 0) { reliability = clamp100((100 * (num(i.onTime) || 0)) / delivered); relBasis = `${i.onTime || 0} of ${delivered} posts on time`; }
  const outcomes = i.outcomes || [];
  let outcomePart = null;
  if (outcomes.length >= 3) {
    const w = outcomes.filter((o) => o.worthIt === "worth_it").length;
    const rated = outcomes.filter((o) => o.worthIt).length;
    if (rated > 0) outcomePart = clamp100((100 * w) / rated);
  }
  let relWeight = QUALITY_WEIGHTS.reliability; let outWeight = 0;
  if (outcomePart !== null) { relWeight = QUALITY_WEIGHTS.reliability / 2; outWeight = QUALITY_WEIGHTS.reliability / 2; }
  const score = clamp100(
    QUALITY_WEIGHTS.local * clamp100(localPct) +
    QUALITY_WEIGHTS.verification * ver.points +
    QUALITY_WEIGHTS.completeness * (completeness === null ? 50 : completeness) +
    QUALITY_WEIGHTS.responsiveness * resp +
    relWeight * reliability + outWeight * (outcomePart || 0)
  );
  const reasons = [];
  reasons.push(`${Math.round(localPct)}% local audience`);
  if (ver.points >= 70) reasons.push(`Local % ${ver.label.toLowerCase()}`);
  if (delivered > 0 && reliability >= 80) reasons.push("Posts on time");
  if (outcomePart !== null && outcomePart >= 67) reasons.push("Businesses said worth it");
  if (completeness !== null && completeness >= 100) reasons.push("Profile complete");
  return { score, reasons: reasons.slice(0, 3), parts: { localPct, verification: ver, completeness, responsiveness: resp, responsivenessBasis: respDen > 0 ? `${i.responsivenessNum || 0} of ${respDen} answered` : "No messages yet", reliability, reliabilityBasis: relBasis, outcomeWorthItPct: outcomePart, outcomesCounted: outcomes.length }, weights: QUALITY_WEIGHTS };
}

const PUBLIC_MIN_N = 5;
function computePriceIndex330(rows) {
  // rows: {market, category, band, listedRate, paidAmount, costCents, views, cpmCents}
  const cells = new Map();
  for (const r of rows || []) {
    if (!r || !r.market || !r.category) continue;
    const key = `${r.market}|${r.category}|${r.band || "Not set"}`;
    if (!cells.has(key)) cells.set(key, { market: r.market, category: r.category, band: r.band || "Not set", n: 0, listed: [], paid: [], cpms: [], views: [] });
    const cell = cells.get(key); cell.n += 1;
    if (num(r.listedRate) > 0) cell.listed.push(num(r.listedRate));
    if (num(r.paidAmount) > 0) cell.paid.push(num(r.paidAmount));
    if (num(r.cpmCents) !== null) cell.cpms.push(num(r.cpmCents));
    if (num(r.views) > 0) cell.views.push(num(r.views));
  }
  const out = [...cells.values()].map((c) => {
    const n = c.n;
    return {
      market: c.market, category: c.category, band: c.band,
      records: n, paidRecords: c.paid.length, listedRecords: c.listed.length,
      medianListedRate: medianOf(c.listed), medianPaid: medianOf(c.paid),
      medianCostPer1000Views: c.cpms.length ? medianOf(c.cpms) / 100 : null,
      medianViews: medianOf(c.views),
      publicEligible: n >= PUBLIC_MIN_N,
    };
  }).sort((a, b) => b.records - a.records);
  return { cells: out, publicMinN: PUBLIC_MIN_N, totalRecords: (rows || []).length };
}

module.exports = { audienceBand, cleanOutcomeInput, costPer1000Cents, audienceSnapshot330, audienceTrend330, verificationPoints330, computeQuality330, QUALITY_WEIGHTS, computePriceIndex330, medianOf, PUBLIC_MIN_N };
