"use strict";
// MusicBrainz artist resolution, cached at mbartist:<normalized name>.
// Network ONLY from the sync walk and best-effort at campaign creation,
// never on a request/read path. Reads via getMany, writes via set.
const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
function base() { return process.env.MUSICBRAINZ_API_BASE || "https://musicbrainz.org/ws/2"; }
async function resolveArtist(store, name, fetchImpl) {
  const key = norm(name); if (!key) return null;
  const rows = await store.getMany([`mbartist:${key}`]);
  const hit = rows && rows[0] && rows[0].value;
  if (hit) return hit;
  const f = fetchImpl || globalThis.fetch; if (!f) return null;
  try {
    const url = `${base()}/artist/?query=${encodeURIComponent(name)}&fmt=json&limit=1`;
    const res = await f(url, { headers: { "User-Agent": "MagpieStreetTeam/1.0", Accept: "application/json" } });
    if (!res || !res.ok) return null;
    const data = await res.json();
    const a = data && Array.isArray(data.artists) ? data.artists[0] : null;
    if (!a) return null;
    const tags = (Array.isArray(a.tags) ? a.tags : []).slice().sort((x, y) => (y.count || 0) - (x.count || 0)).map((t) => t.name).filter(Boolean).slice(0, 8);
    const rec = { name: a.name || name, mbid: a.id || null, genres: tags, resolvedAt: new Date().toISOString() };
    await store.set(`mbartist:${key}`, rec);
    return rec;
  } catch (e) { return null; }
}
module.exports = { resolveArtist, normName: norm, musicBrainzBase: base };
