"use strict";
// Street Team connections (CONNECTOR-PROGRAM section 1 pattern):
// stconn:<userId>:<provider> records, tokens enc:v1 server-side only,
// publicState() is the only client shape, disconnect deletes at once.
const crypto = require("crypto");
const square = require("./square");
const enc = square._test.encryptSecret; const dec = square._test.decryptSecret;
const key = (uid, p) => `stconn:${uid}:${p}`;
async function getConn(store, uid, provider) { const rows = await store.getMany([key(uid, provider)]); return rows && rows[0] ? rows[0].value : null; }
function publicState(rec, provider) {
  if (!rec) return { provider, connected: false };
  return { provider, connected: true, connectedAs: rec.connectedAs || null, connectedAt: rec.connectedAt || null };
}
async function saveConn(store, uid, provider, data) {
  const rec = { userId: uid, provider, connectedAs: data.connectedAs || null, accessTokenEnc: data.accessToken ? enc(data.accessToken) : null, refreshTokenEnc: data.refreshToken ? enc(data.refreshToken) : null, connectedAt: new Date().toISOString() };
  if (data.accessToken && !rec.accessTokenEnc) return null; // no key material: refuse to store
  await store.set(key(uid, provider), rec); return rec;
}
async function disconnect(store, uid, provider) { if (store.del) await store.del(key(uid, provider)); else await store.set(key(uid, provider), null); return true; }
function eventbriteConfigured() { return !!(process.env.EVENTBRITE_CLIENT_ID && process.env.EVENTBRITE_CLIENT_SECRET); }
function ebBase() { return process.env.EVENTBRITE_API_BASE || "https://www.eventbriteapi.com/v3"; }
function ebAuthBase() { return process.env.EVENTBRITE_AUTH_BASE || "https://www.eventbrite.com/oauth/authorize"; }
async function startEventbrite(store, uid) {
  if (!eventbriteConfigured()) return { available: false, note: "Eventbrite is not set up on Magpie yet. Your dates still run on Magpie tracked links, labeled click-only." };
  const state = crypto.randomBytes(18).toString("hex");
  await store.set(`ststate:${state}`, { userId: uid, provider: "eventbrite", expiresAt: Date.now() + 10*60*1000 });
  const redirect = `${process.env.APP_URL || ""}/api/streetteam/connections/eventbrite/callback`;
  return { available: true, state, authorizeUrl: `${ebAuthBase()}?response_type=code&client_id=${encodeURIComponent(process.env.EVENTBRITE_CLIENT_ID)}&redirect_uri=${encodeURIComponent(redirect)}&state=${state}` };
}
async function consumeState(store, state) {
  if (!state) return null; const rows = await store.getMany([`ststate:${state}`]); const rec = rows && rows[0] ? rows[0].value : null;
  if (store.del) await store.del(`ststate:${state}`);
  if (!rec || rec.expiresAt < Date.now()) return null; return rec;
}
async function exchangeEventbrite(store, uid, code, fetchImpl) {
  const f = fetchImpl || globalThis.fetch;
  const res = await f(`${ebBase()}/oauth/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", client_id: process.env.EVENTBRITE_CLIENT_ID, client_secret: process.env.EVENTBRITE_CLIENT_SECRET, code, redirect_uri: `${process.env.APP_URL || ""}/api/streetteam/connections/eventbrite/callback` }).toString() });
  if (!res.ok) return null; const tok = await res.json();
  let connectedAs = null;
  try { const me = await (fetchImpl||globalThis.fetch)(`${ebBase()}/users/me/`, { headers: { Authorization: `Bearer ${tok.access_token}` } }); if (me.ok) { const mj = await me.json(); connectedAs = mj.name || (mj.emails && mj.emails[0] && mj.emails[0].email) || null; } } catch (e) {}
  const rec = await saveConn(store, uid, "eventbrite", { accessToken: tok.access_token, refreshToken: tok.refresh_token, connectedAs });
  return rec;
}
async function createPromoCode(store, uid, eventId, code, fetchImpl) {
  const rec = await getConn(store, uid, "eventbrite"); if (!rec || !rec.accessTokenEnc) return null;
  const token = dec(rec.accessTokenEnc); if (!token) return null;
  const f = fetchImpl || globalThis.fetch;
  const res = await f(`${ebBase()}/events/${encodeURIComponent(eventId)}/promotional_codes/`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ promotional_code: { code, quantity_available: 0 } }) });
  if (!res.ok) return null; return await res.json();
}
// Eventbrite sales read-back (D6): for one connected account, read
// the event's promotional codes from the Eventbrite API and return
// the quantity_sold Eventbrite reports for the given code, or null
// when anything is unavailable. Never throws.
async function fetchPromoCodeSales(store, uid, eventId, code, fetchImpl) {
  if (!eventId || !code) return null;
  const rec = await getConn(store, uid, "eventbrite"); if (!rec || !rec.accessTokenEnc) return null;
  const token = dec(rec.accessTokenEnc); if (!token) return null;
  const f = fetchImpl || globalThis.fetch; if (!f) return null;
  try {
    const res = await f(`${ebBase()}/events/${encodeURIComponent(eventId)}/promotional_codes/`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const j = await res.json();
    const list = (j && (j.promotional_codes || j.promotionalCodes)) || (Array.isArray(j) ? j : []);
    const hit = (Array.isArray(list) ? list : []).find((pc) => pc && String(pc.code) === String(code));
    if (!hit) return null;
    const n = Number(hit.quantity_sold !== undefined ? hit.quantity_sold : hit.quantitySold);
    return Number.isFinite(n) ? n : null;
  } catch (e) { return null; }
}
function eventIdFromLink(link) {
  if (!link) return null;
  if (link.eventbriteEventId) return String(link.eventbriteEventId);
  const u = String(link.targetUrl || "");
  const m = u.match(/events\/(\d+)/) || u.match(/-(\d{6,})(?:[/?#]|$)/);
  return m ? m[1] : null;
}
// The sync walk: every stlink carrying an Eventbrite promo code gets
// its salesReported refreshed from Eventbrite and stamped with
// salesReportedAt. A failure on any link leaves that link's prior
// value untouched and never breaks the walk. Rides only the gated
// metrics trigger; never a request/read path.
async function runEventbriteSalesSync(opts) {
  const o = opts || {}; const store = o.store || require("./store");
  const rows = (await store.list("stlink:")) || [];
  let checked = 0, updated = 0;
  for (const r of rows) {
    const link = r && r.value;
    if (!link || !link.code || !link.businessId) continue;
    checked++;
    try {
      const sold = await fetchPromoCodeSales(store, link.businessId, eventIdFromLink(link), link.code, o.fetchImpl);
      if (typeof sold === "number") { await store.set(`stlink:${link.id}`, { ...link, salesReported: sold, salesReportedAt: new Date().toISOString() }); updated++; }
    } catch (e) { /* prior value stands */ }
  }
  return { checked, updated };
}
async function bandsintownLookup(artistName, fetchImpl) {
  if (!process.env.BANDSINTOWN_APP_ID) return { available: false, note: "Bandsintown lookup is not set up on Magpie yet." };
  const base = process.env.BANDSINTOWN_API_BASE || "https://rest.bandsintown.com";
  const f = fetchImpl || globalThis.fetch;
  try {
    const r = await f(`${base}/artists/${encodeURIComponent(artistName)}?app_id=${encodeURIComponent(process.env.BANDSINTOWN_APP_ID)}`);
    if (r.status === 404) return { available: true, found: false };
    if (!r.ok) return { available: true, found: false };
    const a = await r.json(); if (!a || !a.name) return { available: true, found: false };
    const er = await f(`${base}/artists/${encodeURIComponent(artistName)}/events?app_id=${encodeURIComponent(process.env.BANDSINTOWN_APP_ID)}`);
    const events = er.ok ? await er.json() : [];
    return { available: true, found: true, artist: { name: a.name }, events: (Array.isArray(events)?events:[]).map((e)=>({ title: e.title || `${a.name} live`, date: e.datetime || "", city: (e.venue && e.venue.city) || "", venue: (e.venue && e.venue.name) || "" })) };
  } catch (e) { return { available: true, found: false }; }
}
async function spotifyOembed(url, fetchImpl) {
  const f = fetchImpl || globalThis.fetch; if (!f || !url) return null;
  try { const r = await f(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`); if (!r.ok) return null; const j = await r.json(); return { title: j.title || null, thumbnailUrl: j.thumbnail_url || null }; } catch (e) { return null; }
}
module.exports = { getConn, publicState, saveConn, disconnect, eventbriteConfigured, startEventbrite, consumeState, exchangeEventbrite, createPromoCode, fetchPromoCodeSales, runEventbriteSalesSync, bandsintownLookup, spotifyOembed, _key: key };
