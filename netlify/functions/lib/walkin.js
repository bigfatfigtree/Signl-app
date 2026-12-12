// Magpie Walk-in Codes (Build -334, Jeff, 2026-12-12).
// Piece 2 of Proprietary Build Set 2: the pitch already
// promises businesses "every visit has its own code scanned
// at the register." This module makes the product true.
//
// One walk-in code per booking, minted when the booking is
// created (the confirmed moment in the existing lifecycle;
// the router calls ensureWalkinCode334 from
// createBookingForOffer, and the booking payload lazily
// ensures one for live bookings that predate this build, the
// couponSpend precedent in withPostState). The creator shows
// the code (QR + big type) on her booking card and shares it
// with her audience; every customer who shows it at the
// business is one walk-in, redeemed by the business with one
// server call, by scan or by typing the code.
//
// Records (the data-moat outcome layer reads exactly these):
//   walkcode:{codeId}            the code record:
//     { codeId, bookingId, code, createdAt, status, expiresAt }
//   walkcode-by-code:{NORMAL}    { codeId, bookingId } typed-
//                                entry lookup index (NORMAL is
//                                the code with the dash and
//                                spaces removed, uppercased)
//   walkcode-booking:{bookingId} { codeId } one code per
//                                booking index
//   walkin:{bookingId}:{id}      one redemption record:
//     { id, bookingId, creatorId, businessId, market, codeId,
//       redeemedAt, source: "scan" | "entry" }
// Redemption keys carry the booking id so a booking's count
// is ONE bounded prefix read of its own records (the LOADER
// RULE: listKeys over walkin:{bookingId}:, never a scan of
// the whole walkin: prefix and never a serial per-key loop).
//
// The QR payload is signed, the campaign-report token
// discipline carried one step further: the report token is an
// unguessable id resolved through a server index; the walk-in
// payload is `v1.<base64url json>.<base64url HMAC-SHA256>`
// over { codeId, bookingId, exp }, keyed by
// WALKIN_SIGNING_SECRET when set and by a domain-separated
// hash otherwise (the square.js loyaltyKey pattern), AND the
// server-side code record must still exist, match the
// booking, be active and be unexpired before anything
// counts. A forged payload fails the signature; a copied
// payload for another business fails the business check.
//
// Expiry: a code lives for the visit and the crowd it sends
// back: 30 days past the later of the booking's redeem-by
// and post deadline, or 45 days from minting when the booking
// carries neither. The human code uses the house unambiguous
// alphabet (CODE_CHARS in the router: no I, L, O, 0 or 1), 8
// characters in two groups of four, easy to read aloud and
// type: "K7QX-9MDP".
//
// Double-tap guard: a redemption of the same code within 60
// seconds of the previous counted one is the same customer
// at the register, not a second walk-in: it answers success
// with deduped: true and writes nothing.

const crypto = require("crypto");

const WALKIN_CHARS_334 = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const WALKIN_DEDUPE_MS_334 = 60 * 1000;
const WALKIN_DEFAULT_DAYS_334 = 45;
const WALKIN_TAIL_DAYS_334 = 30;

function walkinSecret334() {
  const env = process.env.WALKIN_SIGNING_SECRET || "";
  if (env) return crypto.createHash("sha256").update(`magpie-walkin:${env}`).digest();
  return crypto.createHash("sha256").update("magpie-walkin-codes-v1").digest();
}

function newWalkinCodeText334() {
  let raw = "";
  for (let i = 0; i < 8; i++) raw += WALKIN_CHARS_334[crypto.randomInt(WALKIN_CHARS_334.length)];
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

// Any way a person or a scanner hands the code back (typed
// with or without the dash, lowercase, stray spaces) resolves
// to the one canonical grouped form, or null when the shape
// is not a walk-in code at all.
function normalizeWalkinCode334(input) {
  const raw = String(input || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (raw.length !== 8) return null;
  for (const ch of raw) if (!WALKIN_CHARS_334.includes(ch)) return null;
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}
function walkinIndexKey334(code) {
  return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function b64url(buf) {
  return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s) {
  return Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function signWalkinPayload334(fields) {
  const body = { v: 1, codeId: fields.codeId, bookingId: fields.bookingId, exp: fields.exp };
  const payload = b64url(JSON.stringify(body));
  const sig = b64url(crypto.createHmac("sha256", walkinSecret334()).update(`walkin.${payload}`).digest());
  return `walkin.${payload}.${sig}`;
}

// { ok: true, codeId, bookingId, exp } or { ok: false }.
// Signature or shape failures are all the same plain "no":
// the caller words it kindly without leaking which check bit.
function verifyWalkinPayload334(str) {
  const s = String(str || "").trim();
  const parts = s.split(".");
  if (parts.length !== 3 || parts[0] !== "walkin") return { ok: false };
  const want = b64url(crypto.createHmac("sha256", walkinSecret334()).update(`walkin.${parts[1]}`).digest());
  const gotBuf = Buffer.from(parts[2]);
  const wantBuf = Buffer.from(want);
  if (gotBuf.length !== wantBuf.length || !crypto.timingSafeEqual(gotBuf, wantBuf)) return { ok: false };
  let body = null;
  try { body = JSON.parse(b64urlDecode(parts[1]).toString("utf8")); } catch (e) { body = null; }
  if (!body || body.v !== 1 || !body.codeId || !body.bookingId) return { ok: false };
  return { ok: true, codeId: String(body.codeId), bookingId: String(body.bookingId), exp: body.exp || null };
}

function looksLikeWalkinPayload334(input) {
  return /^walkin\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(String(input || "").trim());
}

function walkinExpiryFor334(booking, createdAtIso) {
  const created = Date.parse(createdAtIso) || Date.now();
  const tails = [booking && booking.redeemBy, booking && booking.postDeadline]
    .map((v) => (v ? Date.parse(v) : NaN))
    .filter((n) => Number.isFinite(n));
  const base = tails.length ? Math.max(...tails) + WALKIN_TAIL_DAYS_334 * 86400000 : created + WALKIN_DEFAULT_DAYS_334 * 86400000;
  return new Date(base).toISOString();
}

// Mint (once) the booking's walk-in code. Returns the code
// record. Idempotent: a booking that already has a code gets
// the same one back, so every creation path and every lazy
// ensure agree on ONE code per booking.
async function ensureWalkinCode334(store, booking, opts) {
  if (!booking || !booking.id) return null;
  const o = opts || {};
  const idx = await store.get(`walkcode-booking:${booking.id}`);
  if (idx && idx.codeId) {
    const existing = await store.get(`walkcode:${idx.codeId}`);
    if (existing) return existing;
  }
  const createdAt = o.nowIso || new Date().toISOString();
  let code = null;
  for (let attempt = 0; attempt < 12 && !code; attempt++) {
    const candidate = newWalkinCodeText334();
    const taken = await store.get(`walkcode-by-code:${walkinIndexKey334(candidate)}`);
    if (!taken) code = candidate;
  }
  if (!code) throw new Error("Could not allocate a walk-in code");
  const rec = {
    codeId: crypto.randomUUID(),
    bookingId: booking.id,
    code,
    createdAt,
    status: "active",
    expiresAt: o.expiresAt || walkinExpiryFor334(booking, createdAt),
  };
  await store.set(`walkcode:${rec.codeId}`, rec);
  await store.set(`walkcode-by-code:${walkinIndexKey334(code)}`, { codeId: rec.codeId, bookingId: booking.id });
  await store.set(`walkcode-booking:${booking.id}`, { codeId: rec.codeId });
  return rec;
}

async function walkinCodeForBooking334(store, bookingId) {
  if (!bookingId) return null;
  const idx = await store.get(`walkcode-booking:${bookingId}`);
  if (!idx || !idx.codeId) return null;
  return (await store.get(`walkcode:${idx.codeId}`)) || null;
}

// One booking's walk-in count: a bounded keys-only read of
// that booking's own redemption prefix.
async function countWalkins334(store, bookingId) {
  if (!bookingId) return 0;
  const keys = typeof store.listKeys === "function"
    ? await store.listKeys(`walkin:${bookingId}:`)
    : (await store.list(`walkin:${bookingId}:`)).map((r) => r.key);
  return keys.length;
}

// The booking-payload view: the code to show plus the count.
// Mints lazily for live bookings that predate the build (the
// couponSpend precedent); cancelled and expired bookings get
// the read-only view of whatever they already hold.
async function walkinViewForBooking334(store, booking) {
  if (!booking || !booking.id) return null;
  let rec = await walkinCodeForBooking334(store, booking.id);
  if (!rec && (booking.status === "booked" || booking.status === "redeemed" || booking.status === "completed")) {
    try { rec = await ensureWalkinCode334(store, booking); } catch (e) { rec = null; }
  }
  if (!rec) return null;
  const walkins = await countWalkins334(store, booking.id);
  return { code: rec.code, status: rec.status, expiresAt: rec.expiresAt || null, walkins };
}

function walkinQrSvg334(payload) {
  const qrcode = require("qrcode-generator");
  const qr = qrcode(0, "M");
  qr.addData(String(payload));
  qr.make();
  return qr.createSvgTag({ cellSize: 6, margin: 8, scalable: true });
}

// The one redemption call. Input is the signed payload (a
// scan) or the human code (typed entry). Validates, in
// order: the credential is real, the code record is active
// and unexpired, the booking behind it belongs to THIS
// business. A code from another business never redeems and
// the answer never names that business. Every failure is a
// plain kind message the business side can show as-is.
// opts.nowMs exists for the battery's dedupe-window proof;
// production callers pass nothing.
async function redeemWalkin334(store, args) {
  const a = args || {};
  const nowMs = typeof a.nowMs === "number" ? a.nowMs : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const input = String(a.input || "").trim();
  if (!input) return { ok: false, status: 400, error: "Enter the walk-in code, or scan the QR." };
  let rec = null;
  let source = a.source === "scan" ? "scan" : "entry";
  if (looksLikeWalkinPayload334(input)) {
    source = "scan";
    const v = verifyWalkinPayload334(input);
    if (!v.ok) return { ok: false, status: 400, error: "That QR code could not be verified. Type the code from the customer's screen instead." };
    rec = await store.get(`walkcode:${v.codeId}`);
    if (!rec || rec.bookingId !== v.bookingId) return { ok: false, status: 404, error: "That QR code does not match any walk-in code. Type the code from the customer's screen instead." };
  } else {
    const code = normalizeWalkinCode334(input);
    if (!code) return { ok: false, status: 400, error: "That does not look like a walk-in code. Codes are 8 letters and numbers, like K7QX-9MDP. Check it and try again." };
    const idx = await store.get(`walkcode-by-code:${walkinIndexKey334(code)}`);
    if (!idx || !idx.codeId) return { ok: false, status: 404, error: "That code does not match any walk-in code. Check it and try again." };
    rec = await store.get(`walkcode:${idx.codeId}`);
    if (!rec) return { ok: false, status: 404, error: "That code does not match any walk-in code. Check it and try again." };
  }
  if (rec.status !== "active") return { ok: false, status: 409, error: "That walk-in code is no longer active. Ask the creator for a current code." };
  if (rec.expiresAt && nowMs > Date.parse(rec.expiresAt)) return { ok: false, status: 409, error: "That walk-in code has expired. Ask the creator for a current code." };
  const booking = await store.get(`booking:${rec.bookingId}`);
  if (!booking) return { ok: false, status: 404, error: "That code does not match any walk-in code. Check it and try again." };
  if (a.businessId && booking.businessId !== a.businessId) {
    return { ok: false, status: 403, error: "That code belongs to a different business, so it cannot be redeemed here." };
  }
  // Double-tap guard: the same code counted inside the last
  // minute is the same customer at the register.
  const rows = (await store.list(`walkin:${booking.id}:`)).map((r) => r.value).filter((r) => r && r.codeId === rec.codeId);
  const last = rows.reduce((acc, r) => {
    const t = Date.parse(r.redeemedAt || "");
    return Number.isFinite(t) && (acc === null || t > acc) ? t : acc;
  }, null);
  if (last !== null && nowMs - last < WALKIN_DEDUPE_MS_334) {
    return { ok: true, deduped: true, walkins: await countWalkins334(store, booking.id), booking, code: rec };
  }
  const redemption = {
    id: crypto.randomUUID(),
    bookingId: booking.id,
    creatorId: booking.creatorId,
    businessId: booking.businessId,
    market: booking.market || null,
    codeId: rec.codeId,
    redeemedAt: nowIso,
    source,
  };
  await store.set(`walkin:${booking.id}:${redemption.id}`, redemption);
  return { ok: true, deduped: false, redemption, walkins: await countWalkins334(store, booking.id), booking, code: rec };
}

module.exports = {
  WALKIN_CHARS_334,
  WALKIN_DEDUPE_MS_334,
  newWalkinCodeText334,
  normalizeWalkinCode334,
  walkinIndexKey334,
  signWalkinPayload334,
  verifyWalkinPayload334,
  looksLikeWalkinPayload334,
  walkinExpiryFor334,
  ensureWalkinCode334,
  walkinCodeForBooking334,
  countWalkins334,
  walkinViewForBooking334,
  walkinQrSvg334,
  redeemWalkin334,
};
