"use strict";
// Music Fit v1 (AUDIENCE-MATCHING.md): evidence from what a creator posts
// and how their audience responded. Pure extraction + scoring here; the
// sync walk at the bottom is the only store/network toucher and it uses
// getMany/list/set only, never a serial per-key loop.
const HALF_LIFE_DAYS = 182; const MIN_POSTS = 5; const MAX_AGE_DAYS = 365;
function engagement(p) { return (Number(p.likeCount)||0) + (Number(p.commentCount)||0) + (Number(p.shareCount)||0); }
function median(nums) { if (!nums.length) return 0; const s=[...nums].sort((a,b)=>a-b); return s[Math.floor(s.length/2)] || 0; }
function namesFromText(text, dictionary) {
  const out=[]; const low=String(text||"").toLowerCase();
  for (const name of Object.keys(dictionary||{})) { if (name && low.includes(name.toLowerCase())) out.push(name); }
  return out;
}
// payloads: {platform, videos:[{id, at/create_time, title, description/video_description, tags, topicCategories, categoryId, likeCount, commentCount, shareCount, viewCount, copyrightOwners[], mediaAudioType}]}
function extractEvidence(payload, dictionary) {
  const posts=[]; const vids=(payload&&payload.videos)||[];
  const med = median(vids.map(engagement)) || 1;
  for (const v of vids) {
    const at = v.at || v.create_time || v.publishedAt || null;
    const resp = Math.min(3, engagement(v)/med);
    const found=new Map();
    const add=(name, confidence, genres)=>{ if(name && !found.has(name.toLowerCase())) found.set(name.toLowerCase(), {artistName:name, confidence, genres:genres||[]}); };
    // YouTube topic categories: platform-stamped, highest confidence
    for (const tc of v.topicCategories||[]) {
      const slug=String(tc).split("/").pop().replace(/_/g," ");
      for (const n of namesFromText(slug, dictionary)) add(n, 1, (dictionary[n]||{}).genres);
      if (/music/i.test(slug) && !/^(music|music video)$/i.test(slug.trim())) { /* genre-only topic handled by dictionary genres below */ }
    }
    for (const o of v.copyrightOwners||[]) for (const n of namesFromText(o, dictionary)) add(n, 1, (dictionary[n]||{}).genres);
    const caption = [v.title, v.description, v.video_description].filter(Boolean).join(" ");
    for (const n of namesFromText(caption, dictionary)) add(n, 0.7, (dictionary[n]||{}).genres);
    for (const t of v.tags||[]) for (const n of namesFromText(t, dictionary)) add(n, 0.5, (dictionary[n]||{}).genres);
    const isMusic = Number(v.categoryId)===10 || (v.topicCategories||[]).some((t)=>/music/i.test(String(t))) || v.mediaAudioType==="MUSIC" || found.size>0;
    if (!isMusic) continue;
    for (const f of found.values()) posts.push({ platform: payload.platform, at, artistKey: f.artistName.toLowerCase(), artistName: f.artistName, genres: f.genres||[], responseRatio: Math.round(resp*100)/100, confidence: f.confidence });
    if (!found.size && isMusic) posts.push({ platform: payload.platform, at, artistKey: "", artistName: "", genres: [], responseRatio: Math.round(resp*100)/100, confidence: 0.4 });
  }
  return posts;
}
function scoreEvidence(posts, now) {
  const t = now ? new Date(now).getTime() : Date.now();
  const fresh = (posts||[]).filter((p)=>{ if(!p.at) return true; const age=(t-new Date(p.at).getTime())/86400000; return age <= MAX_AGE_DAYS; });
  const identified = fresh.filter((p)=>p.artistKey);
  if (identified.length < MIN_POSTS) return { label: "none", strength: null, genres: [], artists: [], identifiedCount: identified.length, belowBar: true };
  const byGenre={}, byArtist={};
  for (const p of identified) {
    const ageDays = p.at ? Math.max(0,(t-new Date(p.at).getTime())/86400000) : 0;
    const w = Math.pow(0.5, ageDays/HALF_LIFE_DAYS) * Math.min(3, Number(p.responseRatio)||1) * (Number(p.confidence)||0.5);
    for (const g of p.genres||[]) byGenre[g]=(byGenre[g]||0)+w;
    byArtist[p.artistKey]=(byArtist[p.artistKey]||0)+w;
  }
  const genres = Object.entries(byGenre).sort((a,b)=>b[1]-a[1]).map(([g,s])=>({genre:g, score: Math.round(s*100)/100}));
  const artists = Object.entries(byArtist).sort((a,b)=>b[1]-a[1]).map(([k,s])=>({artistKey:k, score: Math.round(s*100)/100}));
  const top = genres.length ? genres[0].score : (artists.length?artists[0].score:0);
  return { label: top >= 4 ? "Strong" : "Some", strength: top >= 4 ? "Strong" : "Some", genres, artists, identifiedCount: identified.length, belowBar: false };
}
// Buyer-facing line ONLY: match statement, below-bar statement, or nothing.
function fitLineFor(evidence, brief) {
  if (!evidence || !Array.isArray(evidence.posts)) return null;
  const s = scoreEvidence(evidence.posts, evidence.scoredAt);
  if (s.belowBar) return "Not enough music history yet";
  const b = brief || {};
  const wantGenres = (b.genres||[]).map((g)=>String(g).toLowerCase());
  const wantArtists = (b.artistName ? [String(b.artistName).toLowerCase()] : []).concat((b.artists||[]).map((a)=>String(a).toLowerCase()));
  const gHit = s.genres.some((g)=>wantGenres.includes(g.genre.toLowerCase()));
  const aHit = s.artists.some((a)=>wantArtists.includes(a.artistKey));
  if ((wantGenres.length||wantArtists.length) && (gHit||aHit)) return "Fits your sound";
  if (!wantGenres.length && !wantArtists.length && s.genres.length) return "Fits your sound";
  return null;
}
function decorationFor(evidence, brief, flagged) {
  if (flagged) return { genres: evidence && evidence.genres ? evidence.genres : [], fitLine: null, fitHidden: true };
  const genres = evidence && Array.isArray(evidence.posts) ? [...new Set(evidence.posts.flatMap((p)=>p.genres||[]))].slice(0,4) : [];
  return { genres, fitLine: fitLineFor(evidence, brief), fitHidden: false };
}
async function runMusicFitSync(opts) {
  const o = opts||{}; const store = o.store || require("./store");
  const mb = require("./musicbrainz");
  const creators = o.creators || ((await store.list("user:")).map((r)=>r.value).filter((u)=>u && u.role==="creator"));
  const dictionary = o.dictionary || {};
  // Resolve dictionary artists through MusicBrainz (cached) when names lack genres
  for (const name of Object.keys(dictionary)) { if (!dictionary[name].genres) { const r = await mb.resolveArtist(store, name, o.fetchImpl); if (r) dictionary[name]={genres:r.genres}; } }
  // One batched read for every creator's prior fit record (D9):
  // no serial per-creator reads anywhere in this walk.
  const prevRows = await store.getMany(creators.map((c) => `musicfit:${c.id}`));
  const prevById = {};
  for (const r of prevRows || []) if (r && r.value) prevById[r.value.creatorId || String(r.key || "").slice("musicfit:".length)] = r.value;
  let updated=0;
  for (const c of creators) {
    const payloads = o.payloadsFor ? await o.payloadsFor(c) : [];
    let posts=[]; for (const p of payloads||[]) posts = posts.concat(extractEvidence(p, dictionary));
    if (!posts.length && !o.payloadsFor) continue;
    const prev = prevById[c.id] || null;
    if (!posts.length && !prev) continue;
    const merged = posts.length ? posts : prev.posts;
    const scored = scoreEvidence(merged);
    await store.set(`musicfit:${c.id}`, { creatorId: c.id, posts: merged, genres: scored.genres, artists: scored.artists, strength: scored.strength, scoredAt: new Date().toISOString() });
    updated++;
  }
  return { updated };
}
module.exports = { extractEvidence, scoreEvidence, fitLineFor, decorationFor, runMusicFitSync, MIN_POSTS };
