// Magpie Street Team (music buyer door) — Build: streetteam (on -388).
// Music is a SETTING on the business side of the same account:
// business.musicSetting === true (the exact field the activation
// build, ahead of this one in the ship queue, wires into
// PATCH /api/me/profile). This module NEVER invents a second flag.
//
// Kinds: "artist" (simple business-style account, music on),
// "label" (roster account: many artists under one login, modeled
// on the national business account shape), "promoter" (business
// account, music on, rooms + dates).
//
// LOADER RULE: this module is PURE. It performs zero store reads.
// Every function works from the user record the caller already
// loaded (the session user on /auth/me and the streetteam routes),
// so it adds no per-get latency to any request path.
"use strict";

const MUSIC_KINDS = ["artist", "label", "promoter"];

function isMusicKind(v) { return MUSIC_KINDS.includes(v); }

// The one fence every music surface uses, server and (mirrored)
// client: a business account whose music setting is on.
function musicSettingOf(user) {
  return !!(user && user.role === "business" && user.business && user.business.musicSetting === true);
}

function musicKindOf(user) {
  if (!musicSettingOf(user)) return null;
  const k = user.business.musicKind;
  return isMusicKind(k) ? k : "artist";
}

const cleanStr = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const cleanList = (v, maxItems, maxLen) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").map((x) => x.trim().slice(0, maxLen)).filter(Boolean).slice(0, maxItems) : []);

function cleanArtistRow(a) {
  if (!a || typeof a !== "object") return null;
  const name = cleanStr(a.name, 80);
  if (!name) return null;
  return {
    name,
    genre: cleanStr(a.genre, 60),
    homeBase: cleanStr(a.homeBase, 80),
    musicLinks: cleanStr(a.musicLinks, 300),
    spotifyUrl: cleanStr(a.spotifyUrl, 300),
  };
}

function cleanRoomRow(r) {
  if (!r || typeof r !== "object") return null;
  const name = cleanStr(r.name, 80);
  if (!name) return null;
  const cap = Math.max(0, Math.min(100000, parseInt(r.capacity, 10) || 0));
  return { name, capacity: cap };
}

function cleanDateRow(d) {
  if (!d || typeof d !== "object") return null;
  const title = cleanStr(d.title, 120);
  if (!title) return null;
  return {
    title,
    kind: ["release", "show", "merch"].includes(d.kind) ? d.kind : "show",
    date: cleanStr(d.date, 40),
    city: cleanStr(d.city, 80),
    venue: cleanStr(d.venue, 80),
    artistName: cleanStr(d.artistName, 80),
    ticketUrl: cleanStr(d.ticketUrl, 400),
    tracking: d.tracking === "code-tracked" ? "code-tracked" : d.tracking === "click-only" ? "click-only" : "",
  };
}

// Sanitize the music profile a signup (or a profile save) carries.
// Input is the raw request body's musicProfile (or the body itself
// for the flat signup fields); output is always a complete shape.
function sanitizeMusicProfile(src, kind) {
  const s = src && typeof src === "object" ? src : {};
  const roster = (Array.isArray(s.roster) ? s.roster : []).map(cleanArtistRow).filter(Boolean).slice(0, 60);
  const rooms = (Array.isArray(s.rooms) ? s.rooms : []).map(cleanRoomRow).filter(Boolean).slice(0, 40);
  const dates = (Array.isArray(s.dates) ? s.dates : []).map(cleanDateRow).filter(Boolean).slice(0, 120);
  return {
    displayName: cleanStr(s.displayName, 80),
    contactName: cleanStr(s.contactName, 80),
    secondSeat: cleanStr(s.secondSeat, 80),
    genre: cleanStr(s.genre, 60),
    homeBase: cleanStr(s.homeBase, 80),
    musicLinks: cleanStr(s.musicLinks, 300),
    roster: kind === "label" ? roster : [],
    rooms: kind === "promoter" ? rooms : [],
    dates,
    spotifyUrl: cleanStr(s.spotifyUrl, 300),
    smartLinkUrl: cleanStr(s.smartLinkUrl, 400),
    smartLinkLabel: cleanStr(s.smartLinkLabel, 80),
    bandsintownApproved: s.bandsintownApproved === true,
    moments: (Array.isArray(s.moments) ? s.moments : []).map((mm) => mm && typeof mm === "object" ? { what: cleanStr(mm.what, 200), link: cleanStr(mm.link, 400), city: cleanStr(mm.city, 80), at: cleanStr(mm.at, 40) } : null).filter((mm) => mm && mm.what).slice(0, 40),
    fitFlags: cleanList(s.fitFlags, 200, 80),
    ownNumbers: (Array.isArray(s.ownNumbers) ? s.ownNumbers : []).map((n) => n && typeof n === "object" ? { label: cleanStr(n.label, 80), value: cleanStr(n.value, 80), at: cleanStr(n.at, 40) } : null).filter((n) => n && n.label).slice(0, 20),
  };
}

// The /auth/me music payload. Returns null for every account that
// is not a music account, so a plain creator or business payload
// carries NO music key at all (role fencing, proven by the suite).
function musicPayloadFor(user) {
  if (!musicSettingOf(user)) return null;
  const kind = musicKindOf(user);
  const p = sanitizeMusicProfile(user.business.musicProfile, kind);
  return {
    kind,
    label: kind === "label" ? "Label account" : kind === "promoter" ? "Promoter account" : "Artist account",
    displayName: p.displayName || user.business.businessName || user.name || "",
    contactName: p.contactName || user.name || "",
    secondSeat: p.secondSeat || "",
    genre: p.genre,
    homeBase: p.homeBase || user.city || "",
    musicLinks: p.musicLinks,
    roster: p.roster,
    rooms: p.rooms,
    dates: p.dates,
    spotifyUrl: p.spotifyUrl,
    smartLinkUrl: p.smartLinkUrl,
    smartLinkLabel: p.smartLinkLabel,
    bandsintownApproved: p.bandsintownApproved,
    moments: p.moments,
    fitFlags: p.fitFlags,
    ownNumbers: p.ownNumbers,
  };
}

// The Street Team home payload (GET /api/streetteam/home): the
// same payload, plus the standing business terms every music
// buyer shares with every other business on Magpie.
function musicHomeFor(user) {
  const base = musicPayloadFor(user);
  if (!base) return null;
  const b = user.business || {};
  return {
    ...base,
    market: user.market || null,
    freeFirstCampaign: b.freeFirstCampaign || b.freeCampaignEntitlement || null,
    terms: {
      creatorKeepsPct: 97,
      licenseDays: 90,
      firstCampaignFree: true,
      firstCampaignNote: "Your first campaign is free. You still pay or comp the creator.",
      offersOpen: true,
    },
  };
}

function cleanMusicCampaign(mc) {
  if (!mc || typeof mc !== "object") return null;
  const use = ["release", "show", "merch"].includes(mc.use) ? mc.use : null;
  if (!use) return null;
  const s = (v, n) => cleanStr(v, n);
  const dr = mc.dateRef && typeof mc.dateRef === "object" ? { title: s(mc.dateRef.title, 120), date: s(mc.dateRef.date, 40), city: s(mc.dateRef.city, 80), venue: s(mc.dateRef.venue, 80) } : null;
  return {
    arm: "streetteam", use,
    artistName: s(mc.artistName, 80),
    dateRef: dr,
    format: use === "release" && ["single", "ep", "album"].includes(mc.format) ? mc.format : null,
    showType: use === "show" ? s(mc.showType, 60) : null,
    song: mc.song && typeof mc.song === "object" ? { title: s(mc.song.title, 120), tiktokSoundUrl: s(mc.song.tiktokSoundUrl, 400), instagramAudioUrl: s(mc.song.instagramAudioUrl, 400), mayUseSong: true } : null,
    links: mc.links && typeof mc.links === "object" ? { presaveUrl: s(mc.links.presaveUrl, 400), ticketUrl: s(mc.links.ticketUrl, 400), storeUrl: s(mc.links.storeUrl, 400), smartLinkUrl: s(mc.links.smartLinkUrl, 400) } : {},
    product: use === "merch" && mc.product && typeof mc.product === "object" ? { name: s(mc.product.name, 120), price: Math.max(0, Number(mc.product.price) || 0), stock: Math.max(0, parseInt(mc.product.stock, 10) || 0) } : null,
    offersMix: cleanList(mc.offersMix, 12, 200),
    tracking: mc.tracking === "code-tracked" ? "code-tracked" : "click-only",
  };
}
module.exports = { MUSIC_KINDS, isMusicKind, musicSettingOf, musicKindOf, sanitizeMusicProfile, musicPayloadFor, musicHomeFor, cleanArtistRow, cleanRoomRow, cleanDateRow, cleanMusicCampaign };
