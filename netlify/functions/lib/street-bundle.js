// Street Bundle (Build -332, Jeff, 2026-12-12). Piece 4 of
// Proprietary Build Set 2: an Uber-Pool-style pooled buy for
// neighboring businesses, SELLER-ACTIVATED ONLY.
//
// The shape, in Jeff's words and constraints:
//   - A seller (a partner-portal user, an admin, or a biz-dev
//     seat) builds a bundle: 2 or more businesses in the same
//     market, one creator, one tour date.
//   - The creator does ONE tour day. Each business gets its own
//     booking, its own post, and its own campaign report (the
//     router mints those through the existing createBookingForOffer
//     path and stamps bundleId on each booking).
//   - The creator's day rate splits across the businesses:
//     equal split by default, seller-adjustable before
//     activation, and the shares always sum to the rate exactly
//     (cent-exact; the rounding remainder lands on the earliest
//     stops, never lost, never invented).
//   - Money follows the existing paid lane exactly: each
//     business pays its share + 3%, the creator keeps 97% of the
//     total rate, paid when the bookings complete. The per-share
//     math below mirrors router paidMath() cent for cent because
//     each bundle booking IS a paid booking at cashRate = share.
//   - Businesses never build or manage a bundle. Their whole
//     surface is ONE card on their dashboard (see businessCard332).
//     Creators see ONE tour itinerary card (see itinerary332).
//
// Records:
//   bundle:{uuid}  the bundle (shape built in the router's
//                  create handler; this module owns the math
//                  and the three read views)
//   booking:{uuid} existing booking + bundleId, bundleStop
//                  (1-based stop order), bundleShare (dollars)
//   offer:{uuid}   one synthetic paid direct offer per stop,
//                  status "filled", streetBundleId stamped; it
//                  exists so the booking runs the exact paid
//                  offer lane every other paid booking runs.

function toCents332(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}
function toDollars332(cents) {
  return Math.round(Number(cents) || 0) / 100;
}

// The paid lane split for one share, identical rounding to the
// router's paidMath: business pays share + 3%, creator keeps
// 97% of the share, Magpie's fee is 6% of the share.
function shareMath332(share) {
  const r = Math.round(Number(share) * 100) / 100;
  return {
    rate: r,
    businessTotal: Math.round(r * 1.03 * 100) / 100,
    creatorNet: Math.round(r * 0.97 * 100) / 100,
    platformFee: Math.round(r * 0.06 * 100) / 100,
  };
}

// Split a day rate across businesses.
//   businessIds: ordered ids (the tour order)
//   custom: optional map { businessId: dollars } or array of
//     dollars aligned with businessIds. When given, every share
//     must be a positive amount and the shares must sum to the
//     rate exactly (to the cent) or the split is refused.
// Returns { shares: [{ businessId, share }], error }.
function splitShares332(rate, businessIds, custom) {
  const rateCents = toCents332(rate);
  if (rateCents === null || rateCents <= 0) return { shares: null, error: "The creator has not listed a paid rate, so a street bundle cannot be priced." };
  const ids = Array.isArray(businessIds) ? [...new Set(businessIds.filter((x) => typeof x === "string" && x))] : [];
  if (ids.length < 2) return { shares: null, error: "A street bundle needs at least two businesses." };
  if (custom && (typeof custom === "object")) {
    const raw = Array.isArray(custom) ? custom : ids.map((id) => custom[id]);
    if (raw.length !== ids.length || raw.some((v) => v === undefined || v === null || v === "")) {
      return { shares: null, error: "Give a share for every business in the bundle, or leave shares blank for an equal split." };
    }
    const cents = raw.map((v) => toCents332(v));
    if (cents.some((c) => c === null || c <= 0)) return { shares: null, error: "Every share must be a positive amount." };
    const sum = cents.reduce((s, c) => s + c, 0);
    if (sum !== rateCents) {
      return { shares: null, error: `Shares must add up to the creator's rate of $${toDollars332(rateCents).toFixed(2)}. Yours add up to $${toDollars332(sum).toFixed(2)}.` };
    }
    return { shares: ids.map((id, i) => ({ businessId: id, share: toDollars332(cents[i]) })), error: null };
  }
  const base = Math.floor(rateCents / ids.length);
  let remainder = rateCents - base * ids.length;
  const shares = ids.map((id) => {
    let c = base;
    if (remainder > 0) { c += 1; remainder -= 1; }
    return { businessId: id, share: toDollars332(c) };
  });
  return { shares, error: null };
}

// Bundle-level totals, summed from the per-share paid math the
// bookings themselves carry, so the bundle can never tell a
// different money story from its bookings.
function bundleTotals332(bundle) {
  const stops = (bundle && Array.isArray(bundle.stops)) ? bundle.stops : [];
  let rate = 0, businessTotal = 0, creatorNet = 0, platformFee = 0;
  for (const s of stops) {
    const m = shareMath332(s.share || 0);
    rate += m.rate; businessTotal += m.businessTotal; creatorNet += m.creatorNet; platformFee += m.platformFee;
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  return { rate: r2(rate), businessTotal: r2(businessTotal), creatorNet: r2(creatorNet), platformFee: r2(platformFee), stops: stops.length };
}

// The ONE business-facing view: everything the single dashboard
// card is allowed to say. Their share, their share plus the 3%
// business side, their visit, and their report link when a post
// has landed. Nothing else about the bundle (no other stops, no
// other businesses' shares) ever reaches a business.
function businessCard332(bundle, booking, post) {
  if (!bundle || !booking) return null;
  const stop = (bundle.stops || []).find((s) => s.businessId === booking.businessId) || null;
  const share = stop ? Number(stop.share) : Number(booking.bundleShare || 0);
  const m = shareMath332(share);
  return {
    kind: "street_bundle",
    bundleId: bundle.id,
    bookingId: booking.id,
    title: "Street bundle",
    creatorName: bundle.creatorName || booking.creatorName || "Your creator",
    creatorHandle: bundle.creatorHandle || booking.creatorHandle || "",
    visitDate: bundle.visitDate || booking.visitDate || "",
    share: m.rate,
    businessTotal: m.businessTotal,
    status: booking.status || "booked",
    redeemedAt: booking.redeemedAt || null,
    reportUrl: post && post.reportToken ? `/report/${post.reportToken}` : null,
    postUrl: post ? (post.url || null) : null,
  };
}

// The ONE creator-facing view: the tour as a single itinerary,
// stops in order, with the day total the creator keeps.
function itinerary332(bundle, bookings) {
  if (!bundle) return null;
  const byId = new Map((bookings || []).map((b) => [b.id, b]));
  const stops = (bundle.stops || []).map((s, i) => {
    const bk = s.bookingId ? byId.get(s.bookingId) : null;
    const m = shareMath332(s.share || 0);
    return {
      stop: i + 1,
      businessId: s.businessId,
      businessName: s.businessName || (bk && bk.businessName) || "A business",
      bookingId: s.bookingId || null,
      share: m.rate,
      creatorNet: m.creatorNet,
      status: bk ? (bk.status || "booked") : (bundle.status === "active" ? "booked" : "planned"),
      code: bk ? (bk.code || null) : null,
      redeemedAt: bk ? (bk.redeemedAt || null) : null,
    };
  });
  const totals = bundleTotals332(bundle);
  return {
    kind: "street_bundle",
    bundleId: bundle.id,
    title: "Street bundle tour",
    visitDate: bundle.visitDate || "",
    market: bundle.market || "",
    status: bundle.status || "draft",
    totalRate: totals.rate,
    creatorNet: totals.creatorNet,
    stops,
  };
}

// The seller view: the full bundle, shares and booking links,
// for the partner portal and admin. This is the only view that
// names every business and every share.
function sellerView332(bundle, bookings) {
  if (!bundle) return null;
  const itin = itinerary332(bundle, bookings);
  const totals = bundleTotals332(bundle);
  return {
    id: bundle.id,
    status: bundle.status || "draft",
    title: bundle.title || "Street bundle",
    market: bundle.market || "",
    visitDate: bundle.visitDate || "",
    creatorId: bundle.creatorId || null,
    creatorName: bundle.creatorName || "",
    creatorHandle: bundle.creatorHandle || "",
    createdBy: bundle.createdBy || null,
    createdByRole: bundle.createdByRole || null,
    createdAt: bundle.createdAt || null,
    activatedAt: bundle.activatedAt || null,
    rate: totals.rate,
    businessTotal: totals.businessTotal,
    creatorNet: totals.creatorNet,
    platformFee: totals.platformFee,
    stops: itin.stops,
  };
}

module.exports = { toCents332, toDollars332, shareMath332, splitShares332, bundleTotals332, businessCard332, itinerary332, sellerView332 };
