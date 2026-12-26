// Server-rendered share/index meta for public creator profiles
// (Jeff's ruling, 2026-10-23: approved + profile-complete creator
// pages are indexable and carry real title/OG meta in the served
// HTML, not just after client JS runs).
//
// Pure functions only: the router decides WHO qualifies (the exact
// same lookup the /api/c/<handle> route uses, so the page and the
// API can never disagree) and hands this module the profile facts;
// this module only rewrites the app shell's head. Anything that is
// not an approved, complete profile gets the shell back untouched
// (generic title, noindex), exactly as before.

const { videoEmbedFor } = require("./video-embed");

function escHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Title and description mirror the client-side share shell
// (applyProfileShareShell in public/app.js) so the server-rendered
// head and the in-app head never tell two different stories.
// Build -207: a stored handle that fails the parser's shape test
// (legacy share-URL tails like "_r=1&_t=..." stored before Build
// -151 hardened the parser) never renders on a public page. The
// record's routing slug (data-profile-handle) is untouched; only
// display strings are gated, mirroring the client's handleLabel.
const META_HANDLE_SHAPE = /^[A-Za-z0-9._-]{2,40}$/;
function metaHandle(h) {
  const v = String(h == null ? "" : h).trim().replace(/^@+/, "");
  return META_HANDLE_SHAPE.test(v) ? v : "";
}

function profilePageMeta(profile) {
  const place = profile.place || "";
  const mh = metaHandle(profile.handle);
  const title = `${profile.name}${mh ? ` (@${mh})` : ""} on Magpie${place ? ` | ${place}` : ""}`;
  const pct = typeof profile.localAudiencePct === "number" ? profile.localAudiencePct : null;
  // Multi-market (2026-11-01): the other markets the creator is
  // listed in ride the description when they are real (the
  // router only passes listed markets: home plus shares at or
  // above the listing floor). At most two are named, strongest
  // first (listedMarketsFor already orders them that way).
  // Wording is "listed", never "ranked" (Jeff, 2026-11-15,
  // Build -177: no rank language on creator-facing surfaces).
  const others = (Array.isArray(profile.listedMarkets) ? profile.listedMarkets : [])
    .filter((e) => e && !e.home && typeof e.pct === "number")
    .slice(0, 2);
  const also = others.length
    ? ` Also listed in ${others.map((e) => `${e.market} (${e.pct}% of their audience)`).join(" and ")}.`
    : "";
  const description = `${profile.name} is a founding creator on Magpie in ${place || "their market"}${profile.tierBand ? ` (${profile.tierBand} tier)` : ""}.${pct !== null ? ` ${pct}% of their audience is local.` : ""}${also} Local businesses comp creators for honest posts.`;
  return { title, description };
}

// Structured data for the profile page (SEO/AEO audit, 2026-10-25):
// a ProfilePage whose mainEntity is the creator as a Person, built
// ONLY from the same already-public facts the meta tags carry
// (name, handle, place, tier/local reach via the description,
// cover photo). JSON.stringify output is safe inside a <script>
// block once "</" is neutralized, so a hostile name can never
// break out of the tag.
//
// Multi-market + rate card (2026-11-01): three additions, each
// only when the router hands over the real fact: the creator's
// categories as knowsAbout; the markets they are ranked in as
// the service area of their booking offer; and their listed
// paid rate as that offer's price (the rate card is public on
// the finished profile, so the offer states exactly what the
// page states). No rate listed means no offer node at all:
// structured data never invents a price.
function profileJsonLd(profile, meta, canonical, image) {
  const person = {
    "@type": "Person",
    name: String(profile.name || ""),
    alternateName: metaHandle(profile.handle) ? `@${metaHandle(profile.handle)}` : String(profile.name || ""),
    url: canonical,
    description: meta.description,
  };
  if (image) person.image = image;
  if (profile.place) person.homeLocation = { "@type": "Place", name: String(profile.place) };
  const categories = (Array.isArray(profile.categories) ? profile.categories : []).filter((x) => typeof x === "string" && x);
  if (categories.length) person.knowsAbout = categories;
  const listed = (Array.isArray(profile.listedMarkets) ? profile.listedMarkets : [])
    .filter((e) => e && typeof e.market === "string" && e.market);
  // Build -495: quote mode lists no price anywhere, structured
  // data included; the Offer is simply not emitted.
  if (typeof profile.paidRate === "number" && profile.paidRate > 0 && profile.rateDisplay !== "quote") {
    const service = {
      "@type": "Service",
      name: "Paid creator booking: one post plus one story",
      provider: { "@type": "Person", name: String(profile.name || ""), alternateName: metaHandle(profile.handle) ? `@${metaHandle(profile.handle)}` : String(profile.name || "") },
    };
    if (listed.length) service.areaServed = listed.map((e) => ({ "@type": "Place", name: String(e.market) }));
    if (categories.length) service.serviceType = categories;
    person.makesOffer = {
      "@type": "Offer",
      price: profile.paidRate,
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      itemOffered: service,
    };
  }
  const ld = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: canonical,
    name: meta.title,
    description: meta.description,
    mainEntity: person,
  };
  return JSON.stringify(ld).replace(/<\//g, "<\\/");
}

// ---------- server-rendered profile body (Build -64) ----------
// The finished profile used to arrive as an empty shell: the
// served body was literally "Loading Magpie..." and every fact
// waited on the ~1.4 MB app bundle plus an API call (UX audit
// B1, the flagship fix of this build). The router now hands this
// module the same tier-0 payload the client renders from, and
// the profile's core content ships IN the HTML: photo-first
// header, chips, local reach, the audience bar, one merged Work
// grid, the rate card, and the booking CTA. The app bundle is
// deferred on these pages, so first paint never waits on it;
// when the app boots it re-renders the same page from the API
// exactly as before. Copy here mirrors renderPublicProfile in
// public/app.js on purpose: plain words only, no level/proof
// internals, no founding-sequence chip.
const WORK_SEG_COLORS = ["#006AFC", "#03C9AB", "#2FE07E", "#019BFC", "#5F7265", "#006AFC"];

function normWorkUrl(u) {
  return String(u || "").replace(/\/+$/, "").toLowerCase();
}

// One merged Work list (Build -64): the portfolio sample, the
// featured posts, and the creator's own best-work links were
// three near-identical sections; they are one grid now. Embeds
// first (they carry the real imagery), then link tiles, deduped
// by URL so a post the creator both featured and listed appears
// once.
// Build -79: a best-work link that parses as a video (the shared
// parser in lib/video-embed.js; the router also stamps the same
// descriptor on the card as w.embed) joins the embeds, so the
// video itself shows on the profile and plays in place. A link
// the parser does not know stays the tile it has always been.
function profileWorkItems(p) {
  const items = [];
  const seen = new Set();
  if (p.portfolioSample && p.portfolioSample.url) {
    const emb = videoEmbedFor(p.portfolioSample.url);
    items.push({ kind: "embed", url: p.portfolioSample.url, embedUrl: (emb && emb.embedUrl) || p.portfolioSample.embedUrl, embedAspect: (emb && emb.aspect) || "portrait", platform: (emb && emb.platform) || p.primaryPlatformLabel || "Instagram", tag: "Portfolio sample" });
    seen.add(normWorkUrl(p.portfolioSample.url));
  }
  for (const f of Array.isArray(p.featuredPosts) ? p.featuredPosts : []) {
    if (!f || !f.url || seen.has(normWorkUrl(f.url))) continue;
    const emb = videoEmbedFor(f.url);
    items.push({ kind: "embed", url: f.url, embedUrl: (emb && emb.embedUrl) || f.embedUrl, embedAspect: (emb && emb.aspect) || "portrait", platform: (emb && emb.platform) || p.primaryPlatformLabel || "Instagram", tag: "Featured post" });
    seen.add(normWorkUrl(f.url));
  }
  for (const w of Array.isArray(p.pastWork) ? p.pastWork : []) {
    if (!w || !w.url || seen.has(normWorkUrl(w.url))) continue;
    const emb = w.embed || videoEmbedFor(w.url);
    if (emb && emb.embedUrl) {
      items.push({ kind: "embed", url: w.url, embedUrl: emb.embedUrl, embedAspect: emb.aspect || "portrait", platform: emb.platform || w.platform || "", tag: emb.platform || w.platform || "Video" });
    } else {
      items.push({ kind: "tile", url: w.url, label: w.label || "Watch", platform: w.platform || "" });
    }
    seen.add(normWorkUrl(w.url));
  }
  return items;
}

function profileWorkHtml(p) {
  const items = profileWorkItems(p);
  if (!items.length) return "";
  const cells = items.map((it) => {
    if (it.kind === "embed") {
      return `<div class="work-cell${it.embedAspect === "wide" ? " wide" : ""}"><div class="work-ph"><span class="work-ph-mark">${escHtml(it.platform || "Video")}</span><span class="work-ph-note">Post loading</span></div><iframe src="${escHtml(it.embedUrl || "")}" loading="lazy" frameborder="0" scrolling="no" allowtransparency="true" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="${escHtml(it.tag)}${metaHandle(p.handle) ? ` by @${escHtml(metaHandle(p.handle))}` : ""}" onload="this.parentNode.classList.add('on')"></iframe><span class="work-tag">${escHtml(it.tag)}</span></div>`;
    }
    return `<a class="work-cell tile" href="${escHtml(it.url)}" target="_blank" rel="noopener"><span class="work-ph-mark">${escHtml(it.platform || "Post")}</span><span class="work-tile-label">${escHtml(it.label)}</span><span class="work-go">View post</span></a>`;
  }).join("");
  return `
      <h3 class="bookme-h">Work</h3>
      <div class="work-grid">${cells}</div>
      <p class="small muted">Posts ${escHtml(p.name)} picked to show their work. They are the creator's own posts, not Magpie visits.</p>`;
}

// ---------- profile header facts (Build -66) ----------
// Jeff (2026-11-01): the profile's top bar answers two things
// next to the name and photo: where else this creator is (quick
// links to their socials) and how big they are, local first.
// Both facts ride the book-me payload at every tier now (see
// bookMePayload in the router); this module only renders them.
// Links come from the payload's socialLinks, which the router
// builds from stored handles only, so a platform with nothing
// on the record simply never appears here. The local number is
// the home-market share on this public page (the in-app render
// swaps in the browsed market's share; the big block below
// keeps its Self-reported label either way), and the followers
// number is the stacked total in compact form. A fact that does
// not exist renders nothing: no zero, no placeholder.
function fmtFollowers(n) {
  const v = Math.floor(Number(n) || 0);
  if (v >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
  if (v >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(v);
}

// ---------- Build -68: viewed market, follower counts, first name ----------
// The headline local number is keyed to the market the viewer
// is looking in. This public page has no signed-in viewer, so
// the only context is a ?market= the router passes through as
// p.viewMarket; it counts only when the creator is actually
// listed there (a listedMarkets entry), and anything else
// falls back to the home share, exactly like the in-app
// render. Counts are arithmetic on the creator's own
// self-reported share and total: pct of total, compact format.
function profileViewOf(p) {
  const listed = (Array.isArray(p.listedMarkets) ? p.listedMarkets : []).filter((m) => m && typeof m.pct === "number");
  const homeEntry = listed.find((m) => m.home) || null;
  const home = { market: homeEntry ? homeEntry.market : (p.market || ""), pct: typeof p.localAudiencePct === "number" ? p.localAudiencePct : (homeEntry ? homeEntry.pct : null), home: true };
  const cand = typeof p.viewMarket === "string" ? p.viewMarket.trim().toLowerCase() : "";
  if (cand) {
    const hit = listed.find((m) => String(m.market).toLowerCase() === cand);
    if (hit) return { market: hit.market, pct: hit.pct, home: !!hit.home };
  }
  return home;
}
function followersForPct(pct, total) {
  if (typeof pct !== "number" || typeof total !== "number" || !(total > 0)) return null;
  return fmtFollowers(Math.round((pct / 100) * total));
}
// The public name line: first name only (Build -68), pronouns
// beside it when the creator set them. A record with no real
// first name (missing, or the name is just the handle) renders
// exactly as it did before.
function profileDisplayName(p) {
  if (p.firstName) return p.pronouns ? `${p.firstName} · ${p.pronouns}` : String(p.firstName);
  return p.name || "";
}

function profileHeaderSocialsHtml(p) {
  const links = (Array.isArray(p.socialLinks) ? p.socialLinks : []).filter((s) => s && s.url && s.label);
  if (!links.length) return "";
  return `<div class="bookme-socials-row">${links.map((s) => `<a class="bm-soc" href="${escHtml(s.url)}" target="_blank" rel="noopener">${escHtml(s.label)}${ARROW_373}</a>`).join("")}</div>`;
}

// Build -361: one shared social URL builder (server mirror of
// app.js k361SocialUrl — the two must never diverge). Source
// order: (1) a stored platform link URL that is a real http(s)
// URL wins; a stored "url" that is only handle-shaped is
// treated as a handle; (2) build from the handle with the
// canonical per-platform pattern. Handles may be stored with
// or without a leading @. Anything else returns "" and the row
// stays plain text — a URL is never invented.
// Build -373: the pattern table is complete (Jeff's standing
// rule: every channel shows the handle AND links out). LinkedIn,
// Twitch, Pinterest, Reddit, Kick, Threads, Bluesky, Patreon,
// Substack and website join the original six; custom platforms
// link when the handle is URL/domain-shaped. Discord and
// Spotify CANNOT be formed from a handle (they need a numeric
// user ID / an artist ID), so those rows stay plain — a link is
// never faked.
const SOCIAL_HOSTS_361 = { instagram: "https://instagram.com/", tiktok: "https://tiktok.com/@", youtube: "https://youtube.com/@", facebook: "https://facebook.com/", x: "https://x.com/", snapchat: "https://snapchat.com/add/", linkedin: "https://www.linkedin.com/in/", twitch: "https://www.twitch.tv/", pinterest: "https://www.pinterest.com/", reddit: "https://www.reddit.com/user/", kick: "https://kick.com/", threads: "https://www.threads.net/@", patreon: "https://www.patreon.com/" };
function domainHref373(bare) {
  return /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(bare) ? "https://" + bare : "";
}
function socialUrl361(platform, handle, url) {
  let u = String(url || "").trim();
  let h = String(handle || "").trim();
  if (u && !/^https?:\/\//i.test(u)) { if (!h) h = u; u = ""; }
  if (u) return u;
  if (!h) return "";
  if (/^https?:\/\//i.test(h)) return h;
  const bare = h.replace(/^@+/, "").replace(/\/+$/, "");
  if (!bare) return "";
  const p = String(platform || "").toLowerCase();
  if (p === "substack") return /^[A-Za-z0-9-]+$/.test(bare) ? "https://" + bare + ".substack.com" : "";
  if (p === "bluesky") { if (/[\s/]/.test(bare)) return ""; return "https://bsky.app/profile/" + (bare.includes(".") ? bare : bare + ".bsky.social"); }
  if (p === "website") return domainHref373(bare);
  const host = SOCIAL_HOSTS_361[p];
  if (host) { if (/[\s/]/.test(bare)) return ""; return host + bare; }
  if (p === "discord" || p === "spotify") return "";
  // Custom platform: a URL/domain-shaped handle links; a plain
  // handle stays plain text.
  return domainHref373(bare);
}
// Build -373: the out-link affordance carried by every linked
// channel row/item, so a linked row reads as a link at a glance.
const ARROW_373 = `<span class="k373-arrow" aria-hidden="true">&#8599;</span>`;
// One everywhere row: the whole row is the tap target when the
// channel resolves to a real URL (Build -361); otherwise the
// row renders exactly as before, as plain text.
function channelRow361(inner, href) {
  return href
    ? `<a class="k356-prow k361-prow-link" href="${escHtml(href)}" target="_blank" rel="noopener">${inner}${ARROW_373}</a>`
    : `<div class="k356-prow">${inner}</div>`;
}

function profileHeaderStatsHtml(p) {
  const stats = [];
  const view = profileViewOf(p);
  if (typeof view.pct === "number") {
    const cnt = followersForPct(view.pct, p.totalAudience);
    stats.push(`<div class="bm-stat bm-stat-local"><span class="bm-num">${view.pct}%</span><span class="bm-lbl">${view.home ? "local" : `local · ${escHtml(view.market)}`}</span>${cnt ? `<span class="bm-sub">${cnt} followers</span>` : ""}</div>`);
  }
  if (typeof p.totalAudience === "number" && p.totalAudience > 0) {
    stats.push(`<div class="bm-stat bm-stat-fol"><span class="bm-num">${fmtFollowers(p.totalAudience)}</span><span class="bm-lbl">followers</span></div>`);
  }
  if (!stats.length) return "";
  return `<div class="bookme-stats">${stats.join("")}</div>`;
}

// Photo gallery row (Build -92): the client render shows the
// creator's extra photos as a row under the cover
// (galleryRowHtml in public/app.js); the server body carries
// the same row so a no-JS visitor sees the same profile.
// Fewer than two photos renders nothing, exactly like the
// client.
function profileGalleryHtml(p) {
  const list = (Array.isArray(p.photos) ? p.photos : []).filter(Boolean);
  if (list.length < 2) return "";
  return `<div class="gal-row">${list.slice(1).map((src) => `<img class="gal-row-img" src="${escHtml(src)}" alt="" loading="lazy">`).join("")}</div>`;
}

// ---------- Build -362: badge emblems + languages (server
// mirror of app.js k362* — the two must never diverge) ----------
// The Founding Creator label is ONE string per renderer; the
// stored charter flag never moves. Tier facts come from the
// app's own tier table (lib/markets.js TIERS): the band is set
// automatically from the creator's TOTAL followers across
// every platform. Explainer copy reuses the app's existing
// Charter answer (founding class, approved before their market
// launched, the seal is permanent, new paid offers seen 24
// hours before everyone else) in plain words.
const K362_FOUNDING_LABEL = "Founding Creator";
const K362_TIER_RANGES = { Headliners: "15,000 or more", Locals: "2,000 to 15,000", Neighbors: "500 to 2,000" };
function badge362(o) {
  return `<span class="k362-badge"><span class="k362-med"><i>${o.glyph}</i></span><span class="k362-bl"><span class="k362-t">${escHtml(o.label)}</span>${o.sub ? `<span class="k362-s">${escHtml(o.sub)}</span>` : ""}</span><button type="button" class="k362-info" onclick="return k362BadgeInfo(event,this)" aria-label="What the ${escHtml(o.label)} badge means">i</button><span class="k362-pop" hidden>${o.explain}</span></span>`;
}
function foundingBadge362() {
  return badge362({ glyph: "&#10022;", label: K362_FOUNDING_LABEL, sub: "Founding class", explain: `<b>${K362_FOUNDING_LABEL}:</b> one of the first creators approved on Magpie in their market, before it launched. The badge is permanent, and founding creators see new paid offers 24 hours before everyone else.` });
}
function tierBadge362(tier) {
  const range = K362_TIER_RANGES[tier] || "";
  return badge362({ glyph: "&#9733;", label: tier, sub: range ? `${range} total followers` : "", explain: `<b>${escHtml(tier)}:</b> ${tier === "Headliners" ? "Magpie's top tier. " : ""}Magpie sets each creator's tier automatically from their total followers across all their platforms${range ? `: ${escHtml(range)} total followers is ${escHtml(tier)}` : ""}. Nobody picks their own tier.` });
}
// Languages line for the masthead: spelled out in full beside
// the identity; unset = the element is entirely gone.
function langs362(languages) {
  const list = (Array.isArray(languages) ? languages : []).filter(Boolean);
  if (!list.length) return "";
  const bold = list.map((x) => `<b>${escHtml(x)}</b>`);
  const joined = bold.length === 1 ? bold[0] : bold.slice(0, -1).join(", ") + " &amp; " + bold[bold.length - 1];
  return `<div class="k362-langs"><span class="k362-langs-tick"></span><span class="k362-langs-lab">Posts in</span><span class="k362-langs-vals">${joined}</span></div>`;
}

function profileBodyHtml(p, place) {
  // Build -356: the server render carries the same press-kit
  // design as the client render (public/app.js renderPublicProfile),
  // from the same payload, so the served page and the hydrated
  // page are one page. Data parity: every block the old body
  // carried has a home below; a block with no data is absent.
  const initial = escHtml((String(p.name || "?").trim().charAt(0) || "?").toUpperCase());
  const firstName = p.firstName || String(p.name || "this creator").trim().split(" ")[0] || "this creator";
  const total = Number(p.totalAudience || 0);
  const view = profileViewOf(p);
  const bd = p.audienceBreakdown;
  const breakdown = bd && Array.isArray(bd.segments) && bd.segments.length ? `
      <div style="margin:14px 0 0">
        <p class="small" style="margin:6px 0 0;color:#A9C6DE">Where their audience lives: ${[...bd.segments].sort((a, b) => (a.market === view.market ? -1 : b.market === view.market ? 1 : b.pct - a.pct)).map((s) => { const cnt = followersForPct(s.pct, total); return `${escHtml(s.market)} ${Number(s.pct) || 0}%${cnt ? ` &middot; ${cnt} followers` : ""}`; }).join(" &middot; ")}${bd.elsewherePct > 0 ? ` &middot; everywhere else ${bd.elsewherePct}%` : ""}. ${(() => { const vSegs = bd.segments.filter((s) => s.verified).map((s) => escHtml(s.market)); const isShot = (p.localAudienceSource || "") === "Instagram screenshot"; const shotStale = isShot && p.localAudienceAsOf && (Date.now() - Date.parse(p.localAudienceAsOf) > 45 * 86400000); const shotLine = "From the creator's Instagram audience screenshot, confirmed by the creator." + (shotStale ? " That screenshot is more than 45 days old." : ""); const vSrc = p.verificationSource || "Instagram"; return vSegs.length === 0 ? (isShot ? shotLine : "Self-reported by the creator.") : vSegs.length === bd.segments.length ? `Verified from ${vSrc}.` : isShot ? `${vSegs.join(" and ")} verified from Instagram; the rest comes from the creator's Instagram audience screenshot, confirmed by the creator.` : `${vSegs.join(" and ")} verified from ${vSrc}; the rest is self-reported by the creator.`; })()}</p>
      </div>` : "";
  const regularsTotal = p.proof && typeof p.proof.customersCounted === "number" ? p.proof.customersCounted + (typeof p.proof.cameBacks === "number" ? p.proof.cameBacks : 0) : 0;
  const proof = p.proof && (p.proof.visitsCompleted > 0 || regularsTotal > 0) ? `
      <div class="wcard k356-card" style="margin:0"><p style="margin:0"><span class="badge ok">Verified on Magpie</span></p>${p.proof.visitsCompleted > 0 ? `<p style="margin:8px 0 0"><strong>${p.proof.visitsCompleted} visit${p.proof.visitsCompleted === 1 ? "" : "s"} completed</strong> &middot; ${p.proof.onTimePosts} on time</p>` : ""}${regularsTotal > 0 ? `<p style="margin:8px 0 0"><strong>${regularsTotal.toLocaleString("en-US")} Regulars brought in</strong> &middot; real customers counted at the register through this creator's code.</p>` : ""}<p class="small muted" style="margin:6px 0 0">From this creator's real Magpie visits, counted by Magpie, not claimed by the creator.</p></div>` : "";
  // Build -382: the Standard Visit is a ONE-LINER (Jeff,
  // 2026-12-13), same as the client renderer: one line under
  // the Rates card, with the FULL wording (the heading, every
  // Standard Visit row, and the complete Standard Visit
  // summary text) in the .svpop popover. The server page has
  // no JS toggle, so the popover renders open (no hidden
  // attribute) and the info glyph is a plain span here.
  const visitIncludes = p.visitIncludes ? `
      <div class="svline"><span class="sv-i">i</span><span><b>The Standard Visit</b> &mdash; what a comped visit includes</span></div><div class="svpop"><div class="svh">Every comped visit includes</div><div class="deal-rows">
        <div class="drow"><span class="dk">Post</span><span class="dv">1 post/reel + 1 story &middot; within 48h &middot; live 30 days</span></div>
        <div class="drow"><span class="dk">Comp rights</span><span class="dv">Native share only, creator tagged</span></div>
        <div class="drow"><span class="dk">Paid adds</span><span class="dv">Repost + ad use for 90 days</span></div>
        <div class="drow"><span class="dk">Ownership</span><span class="dv">Creators own their content. Nobody edits it.</span></div>
      </div>
        <div class="svfullh">The Standard Visit, in full</div>
        <p class="svfull">${escHtml(p.visitIncludes)}</p>
      </div>` : "";
  const engN = (v) => Number(v || 0).toLocaleString("en-US");
  const eng = p.engagement && p.engagement.postsWithMetrics >= 3 ? p.engagement : null;
  const engagement = eng ? `
      <div class="wcard k356-card" style="margin:14px 0 0"><p style="margin:0"><span class="badge ok">Post engagement</span></p><p style="margin:8px 0 0"><strong>${engN(eng.totals.views)} views &middot; ${engN(eng.totals.likes)} likes &middot; ${engN(eng.totals.shares)} shares &middot; ${engN(eng.totals.saves)} saves</strong></p><p class="small muted" style="margin:4px 0 0">Per post on average: ${engN(eng.averages.views)} views, ${engN(eng.averages.likes)} likes, ${engN(eng.averages.shares)} shares, ${engN(eng.averages.saves)} saves. From ${eng.postsWithMetrics} Magpie posts with reported numbers. Recorded: the creator's own reported figures.</p></div>` : "";
  // Build -359: demographics breakdown block (see app.js
  // k359DemoHtml). Present only with a confirmed -350 record.
  const demo359 = (() => {
    const d = p.audienceDemographics || null;
    if (!d) return "";
    const g = d.gender || null;
    const bands = (Array.isArray(d.ageBands) ? d.ageBands : []).filter((b) => b && typeof b.pct === "number");
    const hasG = g && (typeof g.women === "number" || typeof g.men === "number");
    if (!hasG && !bands.length) return "";
    const grow = (label, pct, cls) => `<div class="k359-drow"><span class="k359-dlab">${escHtml(label)}</span><span class="k359-dbar"><i class="${cls}" style="width:${Math.max(0, Math.min(100, pct))}%"></i></span><span class="k359-dpct">${Math.round(pct)}%</span></div>`;
    const gender = hasG ? `<div class="k359-dgroup"><div class="k359-dgh">Who follows</div>${typeof g.women === "number" ? grow("Women", g.women, "w") : ""}${typeof g.men === "number" ? grow("Men", g.men, "m") : ""}</div>` : "";
    const ages = bands.length ? `<div class="k359-dgroup"><div class="k359-dgh">Age groups</div>${bands.map((b) => grow(`Ages ${b.band}`, b.pct, "a")).join("")}</div>` : "";
    return `<div class="k359-demo"><div class="k359-demo-h">Audience breakdown</div>${gender}${ages}<div class="k359-srcnote">Age and gender from their Instagram audience, confirmed by the creator. A rough guide, not a measurement of every channel.${d.stale ? " This read is over 45 days old." : ""}</div></div>`;
  })();
  // Build -360: categories as a standout designed listing (see
  // app.js k360CatsHtml): an ink checklist card under its own
  // "What <First> posts about" section. Same values, presentation
  // only; no categories, no section.
  const cats360 = (items, categoryOther) => {
    const list = (Array.isArray(items) ? items : []).filter(Boolean);
    if (!list.length) return "";
    // Build -366: an "Other" pick shows the creator's own words.
    const label366 = (x) => (x === "Other" && categoryOther ? `Other: ${categoryOther}` : x);
    return `<div class="k360-catcard"><div class="k360-cat-h">Open to posting about</div><div class="k360-catlist">${list.map((x) => `<div class="k360-catrow"><span class="k360-tick">&#10003;</span><span class="k360-catlabel">${escHtml(label366(x))}</span></div>`).join("")}</div></div>`;
  };
  const compRows359 = (items) => {
    const list = (Array.isArray(items) ? items : []).filter(Boolean);
    if (!list.length) return "";
    return `<div class="k359-openlist"><div class="k359-openlist-h">Open to comps</div>${list.map((x) => `<div class="k359-openrow"><span class="k359-tick">&#10003;</span><span class="k359-openlabel">${escHtml(x)}</span></div>`).join("")}</div>`;
  };
  // Kit sections, numbered in render order; empty = gone.
  let kNo = 0;
  const kNext = () => String(++kNo).padStart(2, "0");
  const section = (title, inner, cls) => inner ? `<div class="k356-section${cls ? " " + cls : ""}"><p class="k356-kicker"><span class="no">${kNext()}</span> &nbsp;${escHtml(title)}</p>${inner}</div>` : "";
  const srcLabel = (() => {
    const vSeg = bd && Array.isArray(bd.segments) && bd.segments.some((s) => s.market === view.market && s.verified);
    if (vSeg) return `<span class="badge ok">Verified from ${escHtml(p.verificationSource || "Instagram")}</span>`;
    const s = p.localAudienceSource || "Self-reported";
    if (s === "Self-reported") return "Self-reported: the creator's own number";
    if (s === "Instagram screenshot") { const stale = p.localAudienceAsOf && (Date.now() - Date.parse(p.localAudienceAsOf) > 45 * 86400000); return "From the creator's Instagram audience screenshot, confirmed by the creator." + (stale ? " That screenshot is more than 45 days old." : ""); }
    return escHtml(s);
  })();
  const score = view.pct === null || view.pct === undefined
    ? `<div class="k356-section"><p class="k356-meta-line" style="margin:0">Local audience not reported yet</p></div>`
    : `<div class="k356-score k356-ink k356-on-ink">
        <p class="k356-kicker"><span class="no">${kNext()}</span> &nbsp;${escHtml(firstName)}'s local audience</p>
        ${total > 0 ? `<div class="k356-big k356-grad-text k359-count">${Math.round(((Number(view.pct) || 0) / 100) * total).toLocaleString("en-US")}</div>
        <div class="k356-what">local followers in ${escHtml(view.market)}</div>
        <div class="k359-subnums"><span class="k359-pct">${Number(view.pct) || 0}% local</span><span class="k359-sep">&middot;</span><span class="k359-total">${total.toLocaleString("en-US")} total followers</span></div>` : `<div class="k356-big k356-grad-text">${Number(view.pct) || 0}%</div>
        <div class="k356-what">of ${escHtml(firstName)}'s followers live in ${escHtml(view.market)}</div>`}
        <div class="k356-src">${srcLabel}</div>
        ${breakdown}
        ${demo359}
      </div>`;
  const chans = (Array.isArray(p.channels) ? p.channels : []).filter((ch) => ch && (ch.followers > 0 || ch.handle));
  const d = p.audienceDemographics || null;
  const tiles = [];
  if (p.avgViews) tiles.push({ n: fmtFollowers(p.avgViews), l: "Avg views / post" });
  if (p.engagementPct !== null && p.engagementPct !== undefined) tiles.push({ n: `${p.engagementPct}%`, l: "Engagement" });
  if (d && d.topAgeBand) tiles.push({ n: escHtml(d.topAgeBand.band), l: `Top age group &middot; ${Math.round(d.topAgeBand.pct)}%` });
  if (d && d.gender && d.gender.women !== null && d.gender.women !== undefined) tiles.push({ n: `${Math.round(d.gender.women)}%`, l: "Women" });
  const w0 = d && (d.peakWindows || [])[0];
  if (w0 && (w0.days || w0.hours)) tiles.push({ n: escHtml(w0.hours || w0.days), l: `Most active${w0.hours && w0.days ? " " + escHtml(w0.days) : ""}` });
  if (p.spanishAudiencePct !== null && p.spanishAudiencePct !== undefined) tiles.push({ n: `${p.spanishAudiencePct}%`, l: "Spanish-speaking audience" });
  // Build -361: a snapshot with only one or two tiles no longer
  // renders as a big standalone card; its figures move into the
  // everywhere card as extra rows, so no figure is lost. A
  // fuller snapshot keeps the card. The -359 demographics
  // breakdown block keeps its audience-panel home either way.
  const snapDemoted361 = tiles.length > 0 && tiles.length <= 2;
  const snapRows361 = snapDemoted361 ? tiles.map((t) => `<div class="k356-prow k361-tile-row"><div class="pl">${t.l}</div><div class="pc"><div class="n">${t.n}</div></div></div>`).join("") : "";
  const snapNote361 = snapDemoted361 && d ? `<div class="k356-srcnote">Age, gender and active times from their Instagram audience, confirmed by the creator. A rough guide, not a measurement of every channel.${d.stale ? " This read is over 45 days old." : ""}</div>` : "";
  const everywhere = section(`${firstName} everywhere`, (chans.length || snapRows361) ? `<div class="k356-card">${chans.map((ch) => channelRow361(`<div><div class="pl">${escHtml(ch.label || ch.platform)}</div>${ch.handle ? `<div class="ph">${escHtml(String(ch.handle).startsWith("@") || ch.platform === "youtube" || ch.platform === "facebook" ? ch.handle : "@" + ch.handle)}</div>` : ""}</div><div class="pc">${ch.followers > 0 ? `<div class="n">${Number(ch.followers).toLocaleString("en-US")}</div><div class="u">${ch.platform === "youtube" ? "Subscribers" : "Followers"}${ch.localPct !== null && ch.localPct !== undefined ? ` &middot; ${ch.localPct}% local` : ""}</div>` : `<div class="u">Linked</div>`}</div>`, socialUrl361(ch.platform, ch.handle, ch.url))).join("")}${total > 0 ? `<div class="k356-prow total"><div class="pl">Combined audience</div><div class="pc"><div class="n k356-grad-text">${total.toLocaleString("en-US")}</div></div></div>` : ""}${snapRows361}<div class="k356-srcnote">From the creator's account data.</div>${snapNote361}</div>` : "", "k357-sec-everywhere");
  const snapshot = section("Audience snapshot", (tiles.length && !snapDemoted361) ? `<div class="k356-card"><div class="k356-tiles">${tiles.map((t) => `<div class="k356-tile"><div class="n">${t.n}</div><div class="l">${t.l}</div></div>`).join("")}</div>${d && (d.ageBands || []).length > 1 ? `<div style="margin-top:10px">${d.ageBands.map((b) => `<div class="k356-specrow"><span>Ages ${escHtml(b.band)}</span><b>${Math.round(b.pct)}%</b></div>`).join("")}</div>` : ""}${d ? `<div class="k356-srcnote">Age, gender and active times from their Instagram audience, confirmed by the creator. A rough guide, not a measurement of every channel.${d.stale ? " This read is over 45 days old." : ""}</div>` : ""}</div>` : "", "k357-sec-snapshot");
  const aboutInner = [
    p.bio ? `<blockquote class="k359-bio">${escHtml(p.bio)}</blockquote>` : "",
    compRows359(p.compCategories),
    Array.isArray(p.streets) && p.streets.length ? `<p class="k356-meta-line">My streets: ${p.streets.map((x) => escHtml(x)).join(", ")}</p>` : "",
    p.isRealtor && Array.isArray(p.farmAreas) && p.farmAreas.length ? `<p class="k356-meta-line">Neighborhoods: ${p.farmAreas.map((x) => escHtml(x)).join(", ")}</p>` : "",
    p.isRealtor && p.brokerage ? `<p class="k356-meta-line">Brokered by ${escHtml(p.brokerage)}</p>` : "",
  ].join("");
  const about = aboutInner ? `<div class="k356-section k356-about k357-sec-about"><p class="k356-kicker"><span class="no">${kNext()}</span> &nbsp;About ${escHtml(firstName)}</p><div class="k359-aboutcard">${aboutInner}</div></div>` : "";
  const catsSec360 = p.categories && p.categories.length ? section(`What ${firstName} posts about`, cats360(p.categories, p.categoryOther), "k357-sec-cats") : "";
  // Build -495: a paid row in quote mode prints "Contact for
  // quote" instead of a number; flexible keeps the price with a
  // Flexible marker. The marker rides the row from rateCardFor.
  const rateRows = (Array.isArray(p.rateCard) ? p.rateCard : []).map((r) => `
        <div class="k356-rrow">
          <span><span class="lbl">${escHtml(r.label)}</span><span class="det">${escHtml(r.detail || "")}</span></span>
          <span class="amt">${r.rateDisplay === "quote" ? "Contact for quote" : r.price ? "$" + Number(r.price).toLocaleString("en-US") + (r.rateDisplay === "flexible" ? " · Flexible" : "") : "Open"}</span>
        </div>`).join("");
  const rates = section(`${firstName}'s rates`, `<div class="k356-card">${rateRows || `<p class="small muted" style="margin:0">This creator takes bookings through Magpie; rates are set on their dashboard.</p>`}
        <div class="k356-trust"><p>Bookings through Magpie carry the Visit Guarantee and payment protection: payment is held by Magpie, and payment lands within 48 hours after you complete the booking. Deals arranged outside Magpie carry neither.</p><p>Bookings that start on Magpie stay on Magpie.</p><p><strong>Businesses:</strong> <a class="tlink" href="/">sign in</a> to book on Magpie.</p></div></div>${visitIncludes}`, "k357-sec-rates");
  const workHtml = profileWorkHtml(p).replace(/\s*<h3 class="bookme-h">Work<\/h3>/, "");
  const kitTiles = (Array.isArray(p.kitWork) ? p.kitWork : []).filter((t) => t && t.photo && t.caption);
  const kitTilesHtml = kitTiles.length ? (() => {
    const cap = (t) => `<div class="k356-cap">${t.result ? `<b>${escHtml(t.result)}</b> ` : ""}${escHtml(t.caption)}</div>`;
    const vw = (t) => t.views ? `<figcaption class="k356-views">&#9654; ${fmtFollowers(t.views)} views</figcaption>` : "";
    const first = kitTiles[0];
    const rest = kitTiles.slice(1);
    const halves = [];
    for (let i = 0; i < rest.length; i += 2) halves.push(`<div class="k356-halfrow">${rest.slice(i, i + 2).map((t) => `<div class="k356-half"><figure><img src="${escHtml(t.photo)}" alt="">${vw(t)}</figure>${cap(t)}</div>`).join("")}</div>`);
    return `<figure class="k356-feat" style="margin:0"><img src="${escHtml(first.photo)}" alt="">${vw(first)}</figure>${cap(first)}${halves.join("")}`;
  })() : "";
  const workInner = kitTilesHtml + workHtml;
  const work = workInner ? section("Recent work", workInner, "k357-sec-work") : "";
  const galleryList = (Array.isArray(p.photos) ? p.photos : []).filter(Boolean);
  const gallery = galleryList.length > 1 ? section("Photos", `<div class="k356-gallery k357-gallery">${galleryList.slice(1).map((src, i) => `<img class="${i === 0 ? "k357-gal-first" : "k357-gal-item"}" src="${escHtml(src)}" alt="">`).join("")}</div>`, "k357-sec-gallery") : "";
  const proofSec = (proof || engagement) ? section("Proof from real visits", proof + engagement) : "";
  // Build -378: the bottom reviews section replaces the single
  // pull-quote as this profile's review surface (client mirror:
  // app.js k378ReviewsInner378 — the two must never diverge).
  // Renders only what the payload carries; the public payload
  // gates reviews at 3+ server-side, so below that the section
  // is simply absent. Empty = gone.
  const relDate378 = (iso) => {
    const t = Date.parse(iso || "");
    if (!Number.isFinite(t)) return "";
    const days = Math.floor((Date.now() - t) / 86400000);
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    if (days < 30) { const w = Math.floor(days / 7); return w === 1 ? "1 week ago" : `${w} weeks ago`; }
    if (days < 365) { const m = Math.floor(days / 30); return m === 1 ? "1 month ago" : `${m} months ago`; }
    const y = Math.floor(days / 365); return y === 1 ? "1 year ago" : `${y} years ago`;
  };
  const stars378 = (n) => {
    const full = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    return `<span class="stars">${"★".repeat(full)}<span class="off">${"★".repeat(5 - full)}</span></span>`;
  };
  const revRows378 = (Array.isArray(p.reviews) ? p.reviews : []).filter((r) => r && Number(r.stars) > 0);
  const revSum378 = p.reviewSummary && p.reviewSummary.count ? p.reviewSummary : (revRows378.length ? { count: revRows378.length, average: Math.round((revRows378.reduce((s, r) => s + (Number(r.stars) || 0), 0) / revRows378.length) * 10) / 10 } : { count: 0, average: null });
  const reviewsInner378 = revRows378.length && revSum378.count && revSum378.average !== null && revSum378.average !== undefined
    ? `<div class="k378-revsum"><div class="big k356-grad-text">${escHtml(String(revSum378.average))}</div><div><div>${stars378(revSum378.average)}</div><div class="cnt">${revSum378.count} business review${revSum378.count === 1 ? "" : "s"}</div><div class="note">Left after completed bookings on Magpie</div></div></div>${revRows378.map((r) => `<div class="k378-revcard"><div class="rh">${stars378(r.stars)}<span class="when">${escHtml(relDate378(r.createdAt))}</span></div>${r.comment ? `<p class="rt">&ldquo;${escHtml(r.comment)}&rdquo;</p>` : ""}<div class="who"><b>${escHtml(r.businessName || "A Magpie business")}</b></div>${(Array.isArray(r.chips) ? r.chips : []).filter(Boolean).length ? `<div class="chips">${r.chips.filter(Boolean).map((c) => `<span class="k378-chip">${escHtml(c)}</span>`).join("")}</div>` : ""}</div>`).join("")}`
    : "";
  const quote = section("Reviews from businesses", reviewsInner378, "k378-sec-reviews");
  const badges = [
    foundingBadge362(),
    p.tierBand ? tierBadge362(p.tierBand) : "",
    p.campusBadge ? `<span class="badge">${escHtml(p.campusBadge)}</span>` : "",
    p.isRealtor ? `<span class="badge">Realtor</span>` : "",
    p.realPeopleChecked ? `<span class="badge ok">Checked by a person</span>` : "",
  ].filter(Boolean).join("");
  const stripChans362 = chans.filter((ch) => ch.followers > 0).slice().sort((a, b) => (b.followers || 0) - (a.followers || 0)).slice(0, 3);
  const strip357 = stripChans362.length ? `<div class="k357-strip">${stripChans362.map((ch) => { const inner = `<span class="k357-strip-pl">${escHtml(ch.label || ch.platform)}</span> <b>${fmtFollowers(ch.followers)}</b>`; const href = socialUrl361(ch.platform, ch.handle, ch.url); return href ? `<a class="k357-strip-item k361-strip-link" href="${escHtml(href)}" target="_blank" rel="noopener">${inner}${ARROW_373}</a>` : `<span class="k357-strip-item">${inner}</span>`; }).join(`<span class="k357-strip-dot">&middot;</span>`)}</div>` : "";
  const panel357 = `<div class="k357-panel"><div class="k357-panel-top"><img class="k356-logo" src="/assets/logo-white.png" alt="Magpie"><div class="k356-mk">Media kit <i>&middot;</i> 2026</div></div><div class="k357-panel-id"><div class="k356-city">${escHtml(place)}${p.neighborhood ? ` &middot; ${escHtml(p.neighborhood)}` : ""}</div><h1 class="k356-name">${escHtml(profileDisplayName(p))}</h1><div class="k356-sub">${metaHandle(p.handle) ? `<b>@${escHtml(metaHandle(p.handle))}</b> &middot; ` : ""}${p.pitchLine ? escHtml(p.pitchLine) : escHtml(p.primaryPlatformLabel || "Instagram")}</div>${langs362(p.languages)}<div class="k356-badges">${badges}</div>${profileHeaderSocialsHtml(p) ? `<div class="k357-socials">${profileHeaderSocialsHtml(p)}</div>` : ""}</div>${strip357}${(view.pct === null || view.pct === undefined) ? "" : `<div class="k357-panel-score">${score}</div>`}<a class="k356-book k357-panel-book" href="/">Book ${escHtml(firstName)}</a></div>`;
  return `
  <div class="public-profile k356 k357 theme-${escHtml(p.pageTheme || "ink")}" data-server-rendered="1" data-profile-handle="${escHtml(p.handle || "")}">
    <div class="k356-cover">
      ${p.photoUrl ? `<img class="k356-photo" src="${escHtml(p.photoUrl)}" alt="">` : `<div class="k356-nophoto"></div>`}
      <div class="k356-scrim"></div>
      <img class="k356-logo" src="/assets/logo-white.png" alt="Magpie">
      <div class="k356-mk">Media kit <i>&middot;</i> 2026</div>
      <div class="k356-cover-id">
        <div class="k356-city">${escHtml(place)}${p.neighborhood ? ` &middot; ${escHtml(p.neighborhood)}` : ""}</div>
        <h1 class="k356-name">${escHtml(profileDisplayName(p))}</h1>
        <div class="k356-rule"></div>
        <div class="k356-sub">${metaHandle(p.handle) ? `<b>@${escHtml(metaHandle(p.handle))}</b> &middot; ` : ""}${p.pitchLine ? escHtml(p.pitchLine) : escHtml(p.primaryPlatformLabel || "Instagram")}</div>
        ${langs362(p.languages)}
        <div class="k356-badges">${badges}</div>
        ${profileHeaderSocialsHtml(p) ? `<div class="k357-socials">${profileHeaderSocialsHtml(p)}</div>` : ""}
      </div>
      ${panel357}
    </div>
    ${score}
    <div class="k356-on-cream">
    <div class="k356-bookwrap"><a class="k356-book" href="/">Book ${escHtml(firstName)}</a></div>
    ${everywhere}
    <div class="k357-row3">${snapshot}${rates}</div>
    ${about}
    ${catsSec360}
    ${work}
    ${gallery}
    ${proofSec}
    <div class="k356-section k357-sec-message"><div class="k356-card k357-msg"><span class="k357-msg-tick">&#10003;</span><p style="margin:0">Paying businesses can message this creator right here on Magpie.</p></div></div>
    ${quote}
    <div class="k356-closing">
      <p class="k356-kicker">${escHtml(place)}</p>
      <h2>Work with ${escHtml(firstName)}</h2>
      <a class="k356-book" href="/">Book ${escHtml(firstName)}</a>
    </div>
    <div class="k356-foot">Local audience measured by Magpie from the creator's account data<br><b>magpielocal.com/c/${escHtml(p.handle || "")}</b></div>
    </div>
  </div>`;
}

function buildProfilePageHtml(shellHtml, profile) {
  const { title, description } = profilePageMeta(profile);
  const origin = profile.origin || "https://app.magpielocal.com";
  const image = profile.photoUrl
    ? (String(profile.photoUrl).startsWith("http") ? profile.photoUrl : `${origin}${profile.photoUrl}`)
    : null;
  let html = String(shellHtml == null ? "" : shellHtml);
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escHtml(title)}</title>`);
  html = html.replace(/(<meta name="description" content=")[^"]*(")/, `$1${escHtml(description)}$2`);
  html = html.replace(/(<meta name="robots" content=")noindex(")/, "$1index, follow$2");
  // Build -64: when the router hands over the profile payload,
  // the body ships with the page and the app bundle defers, so
  // first paint never waits on app.js. Without a payload the
  // shell goes back exactly as before.
  // Build -357: the server page shell loads Anton (the app shell
  // already does; a shell without it must not render the massive
  // name in a fallback face), and the visitor page opens on the
  // cover, so the app chrome is suppressed while the
  // server-rendered profile is on screen (body:has scope; the
  // client render takes over the same suppression via
  // body.k357-public for signed-out visitors).
  if (!html.includes("family=Anton")) html = html.replace(/<\/head>/, '<link href="https://fonts.googleapis.com/css2?family=Anton&display=swap" rel="stylesheet"></head>');
  if (profile.body) html = html.replace(/<\/head>/, '<style id="k357-shell">body:has(.public-profile[data-server-rendered="1"]) .topbar,body:has(.public-profile[data-server-rendered="1"]) #topbar2,body:has(.public-profile[data-server-rendered="1"]) #rail,body:has(.public-profile[data-server-rendered="1"]) #toprow{display:none!important}body:has(.public-profile[data-server-rendered="1"]){background:#FAF6EE}body:has(.public-profile[data-server-rendered="1"]) #app{padding:0!important;margin:0!important;max-width:none!important}</style></head>');
  if (profile.body) {
    const place = profile.place || "";
    const absolutize = (u) => (u ? (String(u).startsWith("http") ? u : `${origin}${u}`) : u);
    html = html.replace(/(<main id="app">)[\s\S]*?(<\/main>)/, (m, open, close) => `${open}${profileBodyHtml({ ...profile.body, viewMarket: profile.viewMarket || null, photoUrl: absolutize(profile.body.photoUrl), photos: (Array.isArray(profile.body.photos) ? profile.body.photos : []).map(absolutize) }, place)}${close}`);
    html = html.replace(/<script src="\/app\.js/, '<script defer src="/app.js');
  }
  const canonical = `${origin}/c/${profile.handle}`;
  const tags = [
    `<link rel="canonical" href="${escHtml(canonical)}">`,
    `<meta property="og:title" content="${escHtml(title)}">`,
    `<meta property="og:description" content="${escHtml(description)}">`,
    `<meta property="og:type" content="profile">`,
    `<meta property="og:url" content="${escHtml(canonical)}">`,
    image ? `<meta property="og:image" content="${escHtml(image)}">` : null,
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">`,
    `<meta name="twitter:title" content="${escHtml(title)}">`,
    `<meta name="twitter:description" content="${escHtml(description)}">`,
    image ? `<meta name="twitter:image" content="${escHtml(image)}">` : null,
    `<script type="application/ld+json">${profileJsonLd(profile, { title, description }, canonical, image)}</script>`,
  ].filter(Boolean).join("\n");
  html = html.replace(/<\/title>/, `</title>\n${tags}`);
  return html;
}

// Claim-tier page meta (Build -61, 2026-10-31): a creator who
// just claimed holds a live booking page from that moment, and a
// link they paste into their bio should unfurl as them, not as a
// generic Magpie card. Same tag set as the finished page, two
// differences: the copy says the page is a founding page whose
// booking opens at launch, and robots stays noindex (the shell's
// own value): indexing starts when the finished, approved
// profile takes over under the 2026-10-23 ruling above. No
// JSON-LD: the page carries no ratings, counts, or offers yet.
function claimPageMeta(profile) {
  const place = profile.place || "";
  const mh = metaHandle(profile.handle);
  const named = mh ? (profile.name && profile.name !== profile.handle ? `${profile.name} (@${mh})` : `@${mh}`) : String(profile.name || "A founding creator");
  const title = `${named} on Magpie${place ? ` | ${place}` : ""}`;
  const description = `${named} is a founding creator on Magpie in ${place || "their market"}. Their booking page is live: local businesses book local creators for honest posts, and founding creators get the first look when businesses start booking.`;
  return { title, description };
}

function buildClaimPageHtml(shellHtml, profile) {
  const { title, description } = claimPageMeta(profile);
  const origin = profile.origin || "https://app.magpielocal.com";
  let html = String(shellHtml == null ? "" : shellHtml);
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escHtml(title)}</title>`);
  html = html.replace(/(<meta name="description" content=")[^"]*(")/, `$1${escHtml(description)}$2`);
  const canonical = `${origin}/c/${profile.handle}`;
  const tags = [
    `<link rel="canonical" href="${escHtml(canonical)}">`,
    `<meta property="og:title" content="${escHtml(title)}">`,
    `<meta property="og:description" content="${escHtml(description)}">`,
    `<meta property="og:type" content="profile">`,
    `<meta property="og:url" content="${escHtml(canonical)}">`,
    `<meta name="twitter:card" content="summary">`,
    `<meta name="twitter:title" content="${escHtml(title)}">`,
    `<meta name="twitter:description" content="${escHtml(description)}">`,
  ].join("\n");
  html = html.replace(/<\/title>/, `</title>\n${tags}`);
  return html;
}

// ---------- Build -102: public market x category roster pages ----------
// Tier 3 item 18. A standalone server-rendered collection page:
// the finished, public creators listed in one market (or one
// market x category cell), ranked by their local share IN THAT
// MARKET. The router decides who qualifies (the shared
// finished-public predicate + the >=5 threshold); this module
// only renders what it is handed. Copy carries no counts beyond
// the creators shown, no business names, and no market is
// featured over another: every qualifying market gets the same
// page from the same code.
// Build -245: the blue check on public roster cards. Static
// glyph (the explainer lives in the app); the title carries the
// plain-words meaning for anyone who hovers or asks.
const ROSTER_BLUE_CHECK_245 = ` <svg class="bluecheck" viewBox="0 0 24 24" width="17" height="17" role="img" aria-label="Blue check: Standout creator, 300 Momentum points" style="vertical-align:-3px"><title>Blue check: Standout creator, earned at 300 Momentum points</title><circle cx="12" cy="12" r="10" fill="#1D9BF0"/><path d="M8.2 12.6l2.4 2.4 5.2-5.6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function rosterCardHtml(card, origin) {
  const pct = typeof card.localPct === "number" ? Math.round(card.localPct) : null;
  const photo = card.photoUrl ? `<img src="${escHtml(origin + card.photoUrl)}" alt="" loading="lazy">` : `<span class="avatar-fallback">${escHtml(String(card.name || "?").trim().slice(0, 1).toUpperCase())}</span>`;
  return `<a class="card" href="${escHtml(origin)}/c/${escHtml(String(card.handle).toLowerCase())}">
    <span class="photo">${photo}</span>
    <span class="card-body">
      <span class="card-name">${escHtml(card.name || "")}${card.blueCheck ? ROSTER_BLUE_CHECK_245 : ""}</span>
      <span class="card-handle">@${escHtml(card.handle || "")}</span>
      ${pct !== null ? `<span class="card-local"><strong>${pct}% local</strong> in ${escHtml(card.marketName || "")}${card.verified ? ` <span class="verified">Verified from ${escHtml(card.verificationSource || "Instagram")}</span>` : ""}</span>` : ""}
      <span class="card-meta">${card.followers ? `${escHtml(fmtFollowers(card.followers))} followers` : ""}${card.categories && card.categories.length ? `${card.followers ? " · " : ""}${escHtml(card.categories.slice(0, 3).join(" · "))}` : ""}</span>
      ${typeof card.paidRate === "number" && card.paidRate > 0 ? (card.rateDisplay === "quote" ? `<span class="card-rate">Paid bookings: contact for quote</span>` : `<span class="card-rate">Paid bookings from $${escHtml(String(card.paidRate))}${card.rateDisplay === "flexible" ? " · Flexible" : ""}</span>`) : ""}
    </span>
  </a>`;
}

function buildRosterPageHtml({ marketName, marketSlug, category, categorySlug, cards, origin }) {
  const place = marketName || "";
  const title = category ? `${category} creators in ${place} on Magpie` : `${place} creators on Magpie`;
  const h1 = category ? `${category} creators in ${place}` : `${place} creators`;
  const canonical = `${origin}/roster/${marketSlug}${category ? `/${categorySlug}` : ""}`;
  const description = category
    ? `Meet the ${category} creators on Magpie in ${place}: local businesses book them for comped visits and paid posts, ranked by how much of their audience actually lives in ${place}.`
    : `Meet the founding creator roster on Magpie in ${place}: local businesses book them for comped visits and paid posts, ranked by how much of their audience actually lives in ${place}.`;
  const crumbs = [
    { "@type": "ListItem", position: 1, name: "Magpie", item: "https://magpielocal.com" },
    { "@type": "ListItem", position: 2, name: `${place} creators`, item: category ? `${origin}/roster/${marketSlug}` : canonical },
  ];
  if (category) crumbs.push({ "@type": "ListItem", position: 3, name: `${category} creators in ${place}`, item: canonical });
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebPage", name: title, description, url: canonical },
      { "@type": "BreadcrumbList", itemListElement: crumbs },
      { "@type": "ItemList", name: title, itemListElement: (cards || []).map((c, i) => ({ "@type": "ListItem", position: i + 1, url: `${origin}/c/${String(c.handle).toLowerCase()}`, name: c.name || "" })) },
    ],
  };
  const ldJson = JSON.stringify(ld).replace(/<\//g, "<\\/");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(title)}</title>
<meta name="description" content="${escHtml(description)}">
<link rel="canonical" href="${escHtml(canonical)}">
<meta property="og:title" content="${escHtml(title)}">
<meta property="og:description" content="${escHtml(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${escHtml(canonical)}">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">${ldJson}</script>
<style>
:root{--ink:#0B0D0C;--mint:#A9E8C9;--azure:#006AFC;--bg:#FAFCFA;--hair:#DDE7DD;--sage:#5F7265}
*{box-sizing:border-box}body{margin:0;font-family:Manrope,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:var(--bg);color:var(--ink)}
.wrap{max-width:1060px;margin:0 auto;padding:0 20px 64px}
header{display:flex;align-items:center;justify-content:space-between;padding:20px 0}
.logo{font-weight:800;font-size:24px;letter-spacing:.06em;color:var(--ink);text-decoration:none}
.logo span{color:var(--azure)}
header a.nav{color:var(--ink);text-decoration:none;font-weight:700;font-size:15px}
.kicker{color:var(--azure);font-weight:800;font-size:13px;letter-spacing:.14em;text-transform:uppercase;margin:18px 0 6px}
h1{font-size:clamp(34px,6vw,58px);line-height:1.02;margin:0 0 12px;font-weight:800}
.sub{font-size:18px;line-height:1.5;color:var(--sage);max-width:640px;margin:0 0 30px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:16px}
.card{display:block;background:#fff;border:1px solid var(--hair);border-radius:18px;overflow:hidden;text-decoration:none;color:var(--ink)}
.card .photo{display:block;aspect-ratio:4/3;background:linear-gradient(135deg,#006AFC,#03C9AB);overflow:hidden}
.card .photo img{width:100%;height:100%;object-fit:cover;display:block}
.avatar-fallback{display:flex;align-items:center;justify-content:center;height:100%;font-size:56px;font-weight:800;color:#fff}
.card-body{display:block;padding:14px 16px 16px}
.card-name{display:block;font-weight:800;font-size:18px}
.card-handle{display:block;color:var(--sage);font-size:14px;margin:1px 0 8px}
.card-local{display:block;font-size:15px;margin-bottom:4px}
.card-local strong{font-size:17px}
.verified{display:inline-block;background:var(--mint);color:var(--ink);border-radius:999px;padding:1px 8px;font-size:12px;font-weight:700;margin-left:4px}
.card-meta{display:block;color:var(--sage);font-size:14px}
.card-rate{display:block;margin-top:8px;font-weight:700;font-size:14px}
.cta{margin-top:44px;background:var(--ink);border-radius:18px;padding:28px;color:#fff}
.cta h2{margin:0 0 8px;font-size:26px}
.cta p{margin:0 0 18px;color:#DDE7DD;line-height:1.5}
.cta a{display:inline-block;background:var(--mint);color:var(--ink);font-weight:800;border-radius:999px;padding:12px 22px;text-decoration:none;margin-right:10px}
.cta a.ghost{background:transparent;color:#fff;border:1px solid #fff}
footer{margin-top:36px;color:var(--sage);font-size:13px}
</style>
</head>
<body>
<div class="wrap">
<header><a class="logo" href="https://magpielocal.com">Magpie<span>.</span></a><a class="nav" href="https://magpielocal.com/businesses.html">For businesses</a></header>
<p class="kicker">Founding roster</p>
<h1>${escHtml(h1)}</h1>
<p class="sub">Local businesses book these creators for comped meals, services and experiences, or paid posts at the creator's own listed rate. The number that ranks them here is how much of their audience actually lives in ${escHtml(place)}.</p>
<div class="grid">
${(cards || []).map((c) => rosterCardHtml(c, origin)).join("\n")}
</div>
<div class="cta">
<h2>A creator in ${escHtml(place)}?</h2>
<p>Claim your founding page, finish your profile, and businesses here can find you by the audience that actually lives here.</p>
<a href="${escHtml(origin)}/">Claim your page</a>
<a class="ghost" href="https://magpielocal.com/businesses.html">I run a business</a>
</div>
<footer>Magpie — local businesses book local creators. Audience figures are the creators' own, shown on their profiles.</footer>
</div>
</body>
</html>`;
}

function buildRosterNotFoundHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Roster not public yet — Magpie</title>
<meta name="robots" content="noindex">
<style>
body{margin:0;font-family:Manrope,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#FAFCFA;color:#0B0D0C}
.wrap{max-width:640px;margin:0 auto;padding:64px 20px}
.logo{font-weight:800;font-size:24px;letter-spacing:.06em}
.logo span{color:#006AFC}
h1{font-size:34px;line-height:1.1;margin:26px 0 10px}
p{font-size:17px;line-height:1.55;color:#5F7265}
a.btn{display:inline-block;background:#0B0D0C;color:#A9E8C9;font-weight:800;border-radius:999px;padding:12px 22px;text-decoration:none;margin-top:14px}
</style>
</head>
<body>
<div class="wrap">
<div class="logo">Magpie<span>.</span></div>
<h1>This roster is not public yet.</h1>
<p>A market's public roster opens once enough of its founding creators have finished profiles to make the page worth reading. Until then, the roster is forming, and finished creators are already findable by businesses inside Magpie.</p>
<a class="btn" href="https://magpielocal.com">Back to Magpie</a>
</div>
</body>
</html>`;
}

// Build -485: the three landing pages of the browser connect
// handoff. A creator who connected from inside the app is
// standing in their system browser when the flow ends; these
// pages close the loop in plain words and send them back to
// the app. kind is "done", "error", or "expired".
function buildConnectResultHtml(kind) {
  const copy = {
    done: {
      title: "You are connected",
      head: "You're connected.",
      body: "Instagram is now linked to your Magpie account. Head back to the Magpie app and you will see Instagram connected there. You can close this tab.",
    },
    error: {
      title: "That did not go through",
      head: "That did not go through.",
      body: "The connection did not finish. Head back to the Magpie app and tap Connect Instagram to try again. If it keeps happening, reply to any email from us and we will walk it through with you personally.",
    },
    expired: {
      title: "This link has expired",
      head: "This link has expired.",
      body: "Connect links last ten minutes, for your security. Head back to the Magpie app and tap Connect Instagram to get a fresh one.",
    },
  }[kind] || {
    title: "That did not go through",
    head: "That did not go through.",
    body: "The connection did not finish. Head back to the Magpie app and tap Connect Instagram to try again.",
  };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${copy.title} · Magpie</title>
<meta name="robots" content="noindex">
<style>
body{margin:0;font-family:Manrope,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#FAFCFA;color:#0B0D0C}
.wrap{max-width:640px;margin:0 auto;padding:64px 20px}
.logo{font-weight:800;font-size:24px;letter-spacing:.06em}
.logo span{color:#006AFC}
h1{font-size:34px;line-height:1.1;margin:26px 0 10px}
p{font-size:17px;line-height:1.55;color:#5F7265}
</style>
</head>
<body>
<div class="wrap">
<div class="logo">Magpie<span>.</span></div>
<h1>${copy.head}</h1>
<p>${copy.body}</p>
</div>
</body>
</html>`;
}

module.exports = { buildProfilePageHtml, profilePageMeta, buildClaimPageHtml, claimPageMeta, profileBodyHtml, profileGalleryHtml, profileWorkItems, fmtFollowers, profileHeaderSocialsHtml, profileHeaderStatsHtml, profileViewOf, followersForPct, profileDisplayName, buildRosterPageHtml, buildRosterNotFoundHtml, buildConnectResultHtml };
