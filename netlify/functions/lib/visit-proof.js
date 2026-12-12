// Magpie Proof of Visit (Build -333, Jeff, 2026-12-12).
//
// Piece 1 of Proprietary Build Set 2: a completion of the
// existing booking check-in, not a rebuild. Check-in already
// stamps booking.checkinAt, notifies the business, and feeds
// the comp redemption triggers. This module adds ONE thing:
// at check-in the creator's client sends her current
// geolocation (browser geolocation, permission-based, best
// effort), and the server compares it against the business's
// location and stores the outcome on the booking:
//
//   booking.visitProof = { verified, distanceM, at, method }
//
//   verified   true ONLY when a usable fix landed within the
//              verification radius of the business anchor.
//   distanceM  the haversine distance in meters, or null when
//              no honest distance exists.
//   at         the check-in instant (ISO).
//   method     "geo" when a real fix was compared, "none"
//              when there was nothing honest to compare.
//
// BUSINESS LOCATION, HONESTLY SOURCED: business records carry
// NO latitude/longitude and NO street address. What exists:
//   1. Precise coordinates on the business record itself
//      (business.lat/lng, business.geo, or business.location),
//      if a record ever carries them. None do today; the lane
//      is here so an admin- or business-set pin verifies at
//      full precision the moment one exists.
//   2. The business's 5-digit ZIP, resolved through the same
//      Census ZCTA centroid table the Build -31 proximity
//      bands use (lib/zip-centroids.json). A ZIP centroid is
//      an area anchor, not a storefront pin.
//   3. Nothing usable: method "none", never verified.
//
// THE RADIUS: VERIFIED_RADIUS_M = 250 meters from a PRECISE
// anchor. A ZIP-centroid anchor keeps the same 250 m radius
// on purpose: widening it to cover a whole ZIP would
// "verify" creators who were never at the business, and a
// false verified badge is worse than a missed one. The honest
// cost, stated plainly: ZIP-only businesses will seldom see
// the badge until a precise pin exists on their record.
// False negatives over false positives, always.
//
// FIX QUALITY GATES (a fix that cannot prove presence does
// not): accuracy worse than MAX_ACCURACY_M (250 m, the same
// as the radius: a fix whose own error circle is wider than
// the verification circle proves nothing), a fix timestamp
// more than STALE_FIX_MS (5 minutes) from the check-in
// instant in either direction, or out-of-range coordinates
// all land unverified. Denied or unavailable location is not
// an error and never blocks check-in: it stores method
// "none" and the visit proceeds exactly as it did before.

const ZIP_CENTROIDS = require("./zip-centroids.json");

const VERIFIED_RADIUS_M = 250;
const MAX_ACCURACY_M = 250;
const STALE_FIX_MS = 5 * 60 * 1000;

function validLatLng(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
    && !(lat === 0 && lng === 0);
}

// Haversine distance in meters between two {lat, lng} points.
function distanceMeters(a, b) {
  if (!a || !b || !validLatLng(a.lat, a.lng) || !validLatLng(b.lat, b.lng)) return null;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

function zipCentroid333(zip) {
  const z = String(zip || "").trim();
  if (!/^\d{5}$/.test(z)) return null;
  const c = ZIP_CENTROIDS[z];
  return Array.isArray(c) && validLatLng(c[0], c[1]) ? { lat: c[0], lng: c[1] } : null;
}

// The best business location the record honestly supports:
// { lat, lng, anchor: "record" | "zip" } or null.
function businessLocation333(businessUser) {
  const b = (businessUser && businessUser.business) || {};
  const candidates = [
    { lat: b.lat, lng: b.lng },
    b.geo && typeof b.geo === "object" ? { lat: b.geo.lat, lng: b.geo.lng } : null,
    b.location && typeof b.location === "object" ? { lat: b.location.lat, lng: b.location.lng } : null,
  ];
  for (const c of candidates) {
    if (c && validLatLng(Number(c.lat), Number(c.lng))) {
      return { lat: Number(c.lat), lng: Number(c.lng), anchor: "record" };
    }
  }
  const zc = zipCentroid333(b.zip);
  if (zc) return { ...zc, anchor: "zip" };
  return null;
}

// Normalize whatever the client sent into a fix, or null.
// Accepts { lat, lng, accuracy, timestamp } (the browser
// GeolocationCoordinates shape, flattened) or nested
// { coords: { latitude, longitude, accuracy }, timestamp }.
function normalizeFix333(raw) {
  if (!raw || typeof raw !== "object") return null;
  const c = raw.coords && typeof raw.coords === "object" ? raw.coords : raw;
  const lat = Number(c.lat !== undefined ? c.lat : c.latitude);
  const lng = Number(c.lng !== undefined ? c.lng : (c.lon !== undefined ? c.lon : c.longitude));
  if (!validLatLng(lat, lng)) return null;
  const accRaw = c.accuracy !== undefined ? Number(c.accuracy) : NaN;
  const tsRaw = raw.timestamp !== undefined ? raw.timestamp : c.timestamp;
  const ts = typeof tsRaw === "number" ? tsRaw : (tsRaw ? Date.parse(tsRaw) : NaN);
  return {
    lat,
    lng,
    accuracy: Number.isFinite(accRaw) && accRaw >= 0 ? accRaw : null,
    timestamp: Number.isFinite(ts) ? ts : null,
  };
}

// The one comparison. Pure: fix + business location + the
// check-in instant in, visitProof out. Never throws, never
// invents: anything short of a clean in-radius fix is
// unverified, with the reason carried for the audit trail
// (the report page reads only `verified`).
function computeVisitProof333(rawFix, businessLoc, atIso) {
  const at = atIso || new Date().toISOString();
  const base = { verified: false, distanceM: null, at, method: "none" };
  const fix = normalizeFix333(rawFix);
  if (!fix) return { ...base, reason: "no_fix" };
  if (!businessLoc || !validLatLng(businessLoc.lat, businessLoc.lng)) {
    return { ...base, reason: "no_business_location" };
  }
  const distanceM = distanceMeters(fix, businessLoc);
  const proof = { ...base, method: "geo", distanceM };
  if (fix.accuracy === null || fix.accuracy > MAX_ACCURACY_M) {
    return { ...proof, reason: "fix_too_inaccurate" };
  }
  if (fix.timestamp === null || Math.abs(Date.parse(at) - fix.timestamp) > STALE_FIX_MS) {
    return { ...proof, reason: "fix_stale" };
  }
  if (distanceM === null) return { ...proof, reason: "no_fix" };
  if (distanceM <= VERIFIED_RADIUS_M) {
    return { ...proof, verified: true, reason: "in_radius" };
  }
  return { ...proof, reason: "out_of_radius" };
}

// The stored shape is exactly the four contracted fields;
// the reason stays off the booking record (it is derivable
// and the event log carries it at check-in time).
function visitProofForStorage333(proof) {
  if (!proof) return null;
  return {
    verified: proof.verified === true,
    distanceM: typeof proof.distanceM === "number" ? proof.distanceM : null,
    at: proof.at || null,
    method: proof.method === "geo" ? "geo" : "none",
  };
}

module.exports = {
  VERIFIED_RADIUS_M,
  MAX_ACCURACY_M,
  STALE_FIX_MS,
  distanceMeters,
  zipCentroid333,
  businessLocation333,
  normalizeFix333,
  computeVisitProof333,
  visitProofForStorage333,
};
