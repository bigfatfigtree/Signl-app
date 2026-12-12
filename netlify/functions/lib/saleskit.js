// Partner Sales Kit (Build -331, Jeff's order 2026-12-12;
// Piece 5 of Proprietary Build Set 2, his first priority).
//
// The kit's job, in Jeff's words: showcase how easy and better
// the platform is, in the room, in about five seconds. A seller
// (a media partner in their portal, a biz dev rep in the field
// shell, or Jeff/admin on the HQ side) picks a business, or
// types a business name + address, and the kit answers with the
// creators whose followers actually live in that business's
// market, ranked by local followers, plus a clean printable
// proposal page.
//
// HONESTY RULES (the whole point of the product):
//   - Matching reads ONLY real creator records and their actual
//     figures: the creator's own reported audience share in the
//     market (audience-markets.js audienceShareInMarket, the
//     same number ranking runs on everywhere) times their
//     stacked total audience. No share reported in a market
//     means the creator does not exist for that market. No
//     number is ever invented, estimated, or rounded up.
//   - Geo precision is MARKET level, because that is what the
//     records carry. The copy says "creators in Nashville",
//     never a mile radius the data cannot support.
//   - Only APPROVED, non-tester, non-deleted creators appear:
//     the proposal sells "vetted and approved creators", so the
//     roster behind it is exactly that.
//   - Creator cards carry exactly what a business user sees in
//     the app (name, categories, tier band, local %, local
//     followers, total audience, listed paid rate). No email,
//     no phone, and no social handle: handle gating is an
//     in-app norm (handles stay hidden until a booking is
//     accepted), so the kit follows it.
//   - Pricing comes from the plan book already in the code
//     (markets.js PLANS / planBookFor by the market's own
//     currency). Nothing here invents a price.
//
// READS: every handler loads the user list ONCE through the
// store's bounded list() (listKeys + getMany at bounded
// concurrency inside store.js) and filters in memory. No serial
// per-key scans on the request path (the LOADER RULE).
//
// Storage: a generated proposal is saved once under
//   saleskit:{token}   { token, createdBy, createdByRole,
//                        createdAt, model }
// and served publicly at /proposal/<token> (the /report/<token>
// discipline from Build -326: the token is the whole
// credential, noindex, a bad token gets a branded not-live
// page and never data). The model is a SNAPSHOT of the real
// figures at generation time, so the page a business opens
// later shows exactly what the seller showed them in the room.

const crypto = require("crypto");
const storeLib = require("./store");
const { MARKETS, normalizeMarketName, currencyForMarket, planBookFor, tierForFollowers, normalizeTierBand } = require("./markets");
const { audienceShareInMarket, isListedInMarket, canonicalMarketName } = require("./audience-markets");

const store = () => storeLib;
const uuid = () => crypto.randomUUID();
function nowIso() { return new Date().toISOString(); }

function esc(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function fmtNum(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0";
  return Math.round(v).toLocaleString("en-US");
}

// The four business points (Jeff's locked set, in his order).
const FOUR_POINTS331 = [
  { title: "ROI you can actually track", text: "Every visit and post is tracked, so you can see what a creator brought you." },
  { title: "Vetted and approved creators", text: "Every creator is reviewed and approved by Magpie before they can be booked." },
  { title: "Real local numbers, up front", text: "You see how many of a creator's followers live here before you choose anyone." },
  { title: "Usage rights handled", text: "Paid bookings include a 90-day license to reuse the content. No chasing permissions." },
];
const FREE_LINE331 = "Your first campaign is free";
const FREE_CLARIFIER331 = "You still pay or comp the creator for their visit. Magpie takes nothing on your first campaign.";

// A creator's stacked total audience, the same sum the rest of
// the app runs on (audienceStack values, with the legacy
// followerCount as the Instagram fallback when no stack exists).
function totalAudienceOf331(creator) {
  const c = creator || {};
  const stack = c.audienceStack && typeof c.audienceStack === "object" ? c.audienceStack : null;
  let total = 0;
  if (stack) {
    for (const v of Object.values(stack)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) total += Math.floor(n);
    }
  }
  if (total === 0 && Number(c.followerCount) > 0) total = Math.floor(Number(c.followerCount));
  return total;
}

// Local followers in ONE market: the creator's stacked total
// times their own reported share in that market, rounded per
// creator (the Build -130 per-market convention). Null when
// the creator reported no share there: never invented.
function localFollowersInMarket331(user, marketName) {
  const share = audienceShareInMarket(user, marketName);
  if (share === null || !Number.isFinite(Number(share))) return null;
  return Math.round((totalAudienceOf331(user.creator || {}) * Number(share)) / 100);
}

function isKitCreator331(u) {
  return !!u && u.role === "creator" && u.status === "approved" && !u.tester && !u.accountDeleted && !!u.creator;
}

// The card a business user would see in the app. No contact
// info, no handle (handle gating is the in-app norm).
function creatorCard331(user, marketName) {
  const c = user.creator || {};
  const share = audienceShareInMarket(user, marketName);
  const total = totalAudienceOf331(c);
  return {
    userId: user.id,
    name: user.name || "Creator",
    categories: Array.isArray(c.categories) ? c.categories.slice(0, 3) : [],
    tierBand: normalizeTierBand(c.tierBand) || tierForFollowers(total),
    localPct: share === null ? null : Number(share),
    localFollowers: localFollowersInMarket331(user, marketName),
    totalFollowers: total,
    paidRate: typeof c.paidRate === "number" && c.paidRate > 0 ? c.paidRate : null,
    homeMarket: canonicalMarketName(user.market) || null,
  };
}

// The match: every approved creator listed in the market with a
// reported share there, ranked by local followers (ties: higher
// local %, then name). Totals are the sums over the FULL match
// set, not just the cards shown.
function matchCreators331(users, marketName, opts) {
  const limit = Math.max(1, Math.min(60, Number((opts && opts.limit) || 24)));
  const market = canonicalMarketName(marketName);
  if (!market) return null;
  const cards = [];
  for (const u of users || []) {
    if (!isKitCreator331(u)) continue;
    if (!isListedInMarket(u, market)) continue;
    const card = creatorCard331(u, market);
    if (card.localPct === null || card.localFollowers === null) continue;
    cards.push(card);
  }
  cards.sort((a, b) =>
    (b.localFollowers - a.localFollowers)
    || (b.localPct - a.localPct)
    || String(a.name).localeCompare(String(b.name)));
  let combinedLocal = 0;
  let combinedTotal = 0;
  for (const c of cards) { combinedLocal += c.localFollowers || 0; combinedTotal += c.totalFollowers || 0; }
  return {
    market,
    creatorCount: cards.length,
    combinedLocalFollowers: combinedLocal,
    combinedTotalFollowers: combinedTotal,
    creators: cards.slice(0, limit),
  };
}

// Pickable businesses from real business records. A seller's
// scope is applied by the caller (partner markets, seat
// markets, or admin = all).
function businessOptions331(users, marketFilter) {
  const allow = Array.isArray(marketFilter) && marketFilter.length
    ? new Set(marketFilter.map((m) => canonicalMarketName(m) || normalizeMarketName(String(m || ""))))
    : null;
  const out = [];
  for (const u of users || []) {
    if (!u || u.role !== "business" || u.tester || u.accountDeleted) continue;
    if (u.status !== "approved" && u.status !== "pending") continue;
    const market = canonicalMarketName(u.market) || (u.market ? normalizeMarketName(String(u.market)) : null);
    if (allow && (!market || !allow.has(market))) continue;
    const b = u.business || {};
    out.push({
      kind: "record",
      id: u.id,
      name: b.businessName || u.name || "Business",
      market: market || u.market || null,
      city: u.city || null,
      category: b.category || null,
    });
  }
  out.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return out;
}

// Pickable businesses from biz dev lead records (the field
// books, e.g. the Nashville seed book). Leads carry their own
// market name + street address.
function leadOptions331(leads) {
  const out = [];
  for (const l of leads || []) {
    if (!l || !l.name) continue;
    out.push({
      kind: "lead",
      id: l.id,
      name: l.name,
      market: l.marketName || null,
      city: l.city || null,
      address: l.address || null,
      neighborhood: l.neighborhood || null,
      category: l.category || null,
    });
  }
  out.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return out;
}

// Resolve the seller's input into { businessName, address,
// market }. A picked record or lead wins; free-typed name +
// address + market is the fallback. Market must resolve to a
// real Magpie market: the match is only as honest as the
// market it runs against.
function resolveBusiness331(input, lookups) {
  const b = input || {};
  if (b.businessId && lookups && lookups.businessById) {
    const hit = lookups.businessById.get(String(b.businessId));
    if (hit) return { businessName: hit.name, address: hit.address || null, market: hit.market, source: hit.kind };
  }
  if (b.leadId && lookups && lookups.leadById) {
    const hit = lookups.leadById.get(String(b.leadId));
    if (hit) return { businessName: hit.name, address: hit.address || null, market: hit.market, source: hit.kind };
  }
  const name = String(b.businessName || "").trim();
  const marketRaw = String(b.market || "").trim();
  const market = canonicalMarketName(marketRaw) || null;
  return {
    businessName: name || null,
    address: String(b.address || "").trim() || null,
    market,
    marketRaw: marketRaw || null,
    source: "typed",
  };
}

// The proposal model: everything the printable page and the
// in-app proposal view render, from the match + the plan book.
function proposalModel331({ businessName, address, match, generatedAt }) {
  const market = match.market;
  const cur = currencyForMarket(market);
  const plans = planBookFor(cur.code).map((p) => ({
    id: p.id,
    name: p.name,
    priceMonthly: p.priceMonthly,
    firstMonthPriceMonthly: typeof p.firstMonthPriceMonthly === "number" ? p.firstMonthPriceMonthly : null,
    visitsPerMonth: p.visitsPerMonth,
  }));
  return {
    businessName: businessName || "Your business",
    address: address || null,
    market,
    creatorCount: match.creatorCount,
    combinedLocalFollowers: match.combinedLocalFollowers,
    combinedTotalFollowers: match.combinedTotalFollowers,
    topCreators: match.creators.slice(0, 6),
    plans,
    currency: { code: cur.code, symbol: cur.symbol },
    points: FOUR_POINTS331,
    freeLine: FREE_LINE331,
    freeClarifier: FREE_CLARIFIER331,
    generatedAt: generatedAt || nowIso(),
  };
}

function planLine331(p, symbol) {
  const first = p.firstMonthPriceMonthly !== null && p.firstMonthPriceMonthly !== p.priceMonthly
    ? `, ${symbol}${fmtNum(p.firstMonthPriceMonthly)} the first month`
    : "";
  return `${symbol}${fmtNum(p.priceMonthly)} a month${first} · ${p.visitsPerMonth} creator visits a month`;
}

function creatorCardHtml331(c, symbol) {
  return `<div class="sk-card">
    <div class="sk-card-name">${esc(c.name)}</div>
    <div class="sk-card-meta">${esc(c.tierBand || "")}${c.categories && c.categories.length ? ` · ${esc(c.categories.join(" · "))}` : ""}</div>
    <div class="sk-card-big">${fmtNum(c.localFollowers)}</div>
    <div class="sk-card-lbl">local followers in this market</div>
    <div class="sk-card-sub">${c.localPct !== null ? `${fmtNum(c.localPct)}% of their audience is local` : ""}${c.paidRate ? ` · Paid visits from ${symbol}${fmtNum(c.paidRate)}` : ""}</div>
  </div>`;
}

// The printable proposal page. Server-rendered, standalone,
// white background, Inter, Magpie blue to green. Print styles
// keep it to a clean sheet. No contact info, no handles.
function proposalHtml331(model, opts) {
  const origin = (opts && opts.origin) || "https://app.magpielocal.com";
  const sym = (model.currency && model.currency.symbol) || "$";
  const dateStr = (() => {
    try { return new Date(model.generatedAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }); }
    catch (e) { return ""; }
  })();
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Magpie for ${esc(model.businessName)}: creators in ${esc(model.market)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #101828; background: #ffffff; }
  .sk-wrap { max-width: 880px; margin: 0 auto; padding: 32px 22px 48px; }
  .sk-brand { display: flex; align-items: center; gap: 10px; }
  .sk-logo { height: 34px; width: auto; }
  .sk-kicker { margin: 26px 0 4px; font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #0a7d5c; }
  h1 { margin: 0 0 6px; font-size: 34px; line-height: 1.12; font-weight: 800; }
  .sk-sub { margin: 0; font-size: 16px; color: #475467; }
  .sk-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 26px 0 6px; }
  .sk-stat { border: 1px solid #e4e7ec; border-radius: 14px; padding: 18px; background: #fff; }
  .sk-stat-big { font-size: 44px; font-weight: 800; line-height: 1; background: linear-gradient(90deg, #2563eb, #12b76a); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .sk-stat-lbl { margin-top: 6px; font-size: 14px; color: #475467; }
  .sk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; margin: 14px 0 6px; }
  .sk-card { border: 1px solid #e4e7ec; border-radius: 14px; padding: 16px; }
  .sk-card-name { font-size: 17px; font-weight: 700; }
  .sk-card-meta { font-size: 13px; color: #475467; margin-top: 2px; }
  .sk-card-big { font-size: 32px; font-weight: 800; margin-top: 10px; line-height: 1; }
  .sk-card-lbl { font-size: 13px; color: #475467; }
  .sk-card-sub { font-size: 13px; color: #475467; margin-top: 8px; }
  h2 { font-size: 21px; margin: 30px 0 10px; font-weight: 800; }
  .sk-points { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .sk-point { border: 1px solid #e4e7ec; border-radius: 14px; padding: 16px; }
  .sk-point strong { display: block; font-size: 16px; margin-bottom: 4px; }
  .sk-point p { margin: 0; font-size: 14px; color: #475467; }
  .sk-plan { border: 1px solid #e4e7ec; border-radius: 14px; padding: 14px 16px; margin-bottom: 10px; display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
  .sk-plan strong { font-size: 16px; }
  .sk-plan span { font-size: 14px; color: #475467; text-align: right; }
  .sk-free { margin-top: 26px; border-radius: 14px; padding: 20px; color: #ffffff; background: linear-gradient(90deg, #2563eb, #12b76a); }
  .sk-free strong { display: block; font-size: 24px; margin-bottom: 4px; }
  .sk-free p { margin: 0; font-size: 15px; }
  .sk-foot { margin-top: 26px; font-size: 13px; color: #667085; }
  .sk-print { margin: 18px 0 0; }
  .sk-print button { font: inherit; font-weight: 700; padding: 10px 18px; border-radius: 10px; border: 1px solid #101828; background: #101828; color: #fff; cursor: pointer; }
  @media (max-width: 560px) { .sk-stats, .sk-points { grid-template-columns: 1fr; } h1 { font-size: 28px; } }
  @media print { .sk-print { display: none; } .sk-wrap { padding: 8px; } }
</style></head>
<body><div class="sk-wrap">
  <div class="sk-brand"><img class="sk-logo" src="/assets/logo.png" alt="Magpie" onerror="this.style.display='none'"><strong>Magpie</strong></div>
  <p class="sk-kicker">Local creator marketing · ${esc(model.market)}</p>
  <h1>${esc(model.businessName)}, meet your local creators</h1>
  <p class="sk-sub">Creators in ${esc(model.market)} whose followers actually live here${model.address ? `, picked for ${esc(model.address)}` : ""}. You see every creator's local numbers before you choose anyone.</p>
  <div class="sk-stats">
    <div class="sk-stat"><div class="sk-stat-big">${fmtNum(model.creatorCount)}</div><div class="sk-stat-lbl">approved creators in ${esc(model.market)}</div></div>
    <div class="sk-stat"><div class="sk-stat-big">${fmtNum(model.combinedLocalFollowers)}</div><div class="sk-stat-lbl">of their followers live in ${esc(model.market)}</div></div>
  </div>
  ${model.topCreators && model.topCreators.length ? `<h2>Top local creators</h2><div class="sk-grid">${model.topCreators.map((c) => creatorCardHtml331(c, sym)).join("")}</div>` : `<p class="sk-sub">Creator matching for ${esc(model.market)} is growing. Ask your Magpie seller what is live today.</p>`}
  <h2>Why businesses pick Magpie</h2>
  <div class="sk-points">${model.points.map((p) => `<div class="sk-point"><strong>${esc(p.title)}</strong><p>${esc(p.text)}</p></div>`).join("")}</div>
  <h2>What it costs</h2>
  ${model.plans.map((p) => `<div class="sk-plan"><strong>${esc(p.name)}</strong><span>${esc(planLine331(p, sym))}</span></div>`).join("")}
  <div class="sk-free"><strong>${esc(model.freeLine)}</strong><p>${esc(model.freeClarifier)}</p></div>
  <p class="sk-foot">Prepared ${esc(dateStr)} for ${esc(model.businessName)}. Creator counts and follower numbers are the creators' own reported figures, shown the same way businesses see them in the Magpie app. Market level figures for ${esc(model.market)}.</p>
  <div class="sk-print"><button type="button" onclick="window.print()">Print this proposal</button></div>
</div></body></html>`;
}

function proposalNotFoundHtml331(origin) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Magpie proposal</title>
<style>body{margin:0;font-family:Inter,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#101828;background:#fff}.w{max-width:640px;margin:0 auto;padding:64px 22px}h1{font-size:28px;margin:0 0 8px}p{color:#475467;font-size:16px}</style></head>
<body><div class="w"><strong>Magpie</strong><h1 style="margin-top:24px">This proposal is not live</h1><p>The link may have been copied wrong, or the proposal was replaced by a newer one. Ask your Magpie seller for a fresh link.</p></div></body></html>`;
}

// ---- shared handler core -------------------------------------
// deps: { allUsers: () => Promise<users>, leads: () => Promise<leads>|null }
// scope: { markets: [names] | null }: null means no market
// restriction (admin). A business/lead outside scope does not
// exist for the caller, and a typed market outside scope is
// refused: sellers only sell where they hold the market.
async function loadKitContext331(deps, scope) {
  const users = await deps.allUsers();
  const markets = scope && Array.isArray(scope.markets) && scope.markets.length ? scope.markets : null;
  const businesses = businessOptions331(users, markets);
  let leads = [];
  if (deps.leads) {
    const all = await deps.leads();
    leads = leadOptions331(all);
    if (markets) {
      const allow = new Set(markets.map((m) => canonicalMarketName(m) || normalizeMarketName(String(m || ""))));
      leads = leads.filter((l) => l.market && allow.has(canonicalMarketName(l.market) || normalizeMarketName(String(l.market))));
    }
  }
  return {
    users,
    businesses,
    leads,
    businessById: new Map(businesses.map((b) => [b.id, b])),
    leadById: new Map(leads.map((l) => [l.id, l])),
    scopeMarkets: markets,
  };
}

function scopeAllows331(ctx, market) {
  if (!ctx.scopeMarkets) return true;
  if (!market) return false;
  return ctx.scopeMarkets.some((m) => (canonicalMarketName(m) || normalizeMarketName(String(m))) === market);
}

function matchPayload331(ctx, input) {
  const resolved = resolveBusiness331(input, ctx);
  if (!resolved.businessName) return { error: "Pick a business, or type the business name." };
  if (!resolved.market) {
    return { error: resolved.marketRaw ? `"${resolved.marketRaw}" is not a Magpie market yet. Pick the market the business is in.` : "Pick the market the business is in." };
  }
  if (!scopeAllows331(ctx, resolved.market)) return { error: "That market is not in your territory." };
  const match = matchCreators331(ctx.users, resolved.market, {});
  if (!match) return { error: "That market is not a Magpie market yet." };
  return { resolved, match };
}

// seg below /saleskit: [] = the kit home payload (business
// pickers + markets), ["match"] POST, ["proposal"] POST.
async function handleSalesKit331({ user, seg, method, body, deps, scope, role }) {
  const json = (statusCode, obj) => ({ statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) });
  const err = (statusCode, message) => json(statusCode, { error: message });
  const ctx = await loadKitContext331(deps, scope);

  if (method === "GET" && seg.length === 0) {
    return json(200, {
      businesses: ctx.businesses,
      leads: ctx.leads,
      markets: ctx.scopeMarkets || MARKETS.map((m) => m.name),
    });
  }
  if (method === "POST" && seg[0] === "match" && seg.length === 1) {
    const r = matchPayload331(ctx, body || {});
    if (r.error) return err(400, r.error);
    return json(200, {
      business: { name: r.resolved.businessName, address: r.resolved.address, market: r.resolved.market, source: r.resolved.source },
      match: r.match,
    });
  }
  if (method === "POST" && seg[0] === "proposal" && seg.length === 1) {
    const r = matchPayload331(ctx, body || {});
    if (r.error) return err(400, r.error);
    const model = proposalModel331({
      businessName: r.resolved.businessName,
      address: r.resolved.address,
      match: r.match,
      generatedAt: nowIso(),
    });
    const token = uuid();
    await store().set(`saleskit:${token}`, {
      token,
      createdBy: user ? user.id : null,
      createdByRole: role || (user && user.role) || null,
      createdAt: model.generatedAt,
      businessName: model.businessName,
      market: model.market,
      model,
    });
    try {
      const { logEvent } = require("./events");
      await logEvent({
        type: "saleskit_proposal",
        actorId: user ? user.id : null,
        actorRole: role || (user && user.role) || "system",
        subjectId: null,
        market: model.market,
        data: { businessName: model.businessName, creatorCount: model.creatorCount, combinedLocalFollowers: model.combinedLocalFollowers },
      });
    } catch (e) { /* the proposal stands even if the log write fails */ }
    return json(200, { token, path: `/proposal/${token}`, proposal: model });
  }
  return err(404, "Not found");
}

module.exports = {
  FOUR_POINTS331,
  FREE_LINE331,
  FREE_CLARIFIER331,
  totalAudienceOf331,
  localFollowersInMarket331,
  creatorCard331,
  matchCreators331,
  businessOptions331,
  leadOptions331,
  resolveBusiness331,
  proposalModel331,
  proposalHtml331,
  proposalNotFoundHtml331,
  handleSalesKit331,
};
