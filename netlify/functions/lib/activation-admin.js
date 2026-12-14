// Admin Activation tab (Build -387, dormant-safe).
//
// Jeff-only room holding: (a) the master switch for national
// campaigns (the ONE record owned by national-activation.js,
// config:nationalActivation), (b) per-market live switches,
// which the CLIENT drives through the existing
// POST /admin/markets/toggle route (this module builds NO new
// market-write path and never writes market state), and
// (c) per-creator national overrides on the user record:
//   nationalOverride: "on" | "off"   (absent = no override)
//
// Override precedence (see national.js): "off" beats
// everything; "on" activates an APPROVED non-tester creator
// even with an unfinished profile (it bypasses ONLY the
// finished-profile requirement). A pending creator can never
// be activated by an override: this module refuses "on" writes
// for pending creators, and the predicate's status check always
// stands even if a record somehow carries the field.
// Overrides are consulted ONLY when the master flag is on;
// with the flag off they are saved but inert.
//
// LOADER RULE / production latency: the state and people reads
// each do ONE deps.allUsers() read. In the router, allUsers is
// the memoized bounded-concurrency prefix read (store.list over
// "user:" -> listKeys + getMany inside store.js, version-keyed
// memo, 30s TTL backstop), the same read /admin/markets makes
// per request. All filtering, grouping and counting below is
// in-memory over that one read. The override write loads and
// saves ONE known user key. The bulk write reads allUsers once
// and then writes only the records it changes (one store.set
// per changed record, the record's own key; there is no way to
// stamp a field on N records with fewer than N writes, and the
// set is bounded by one market's eligible creators). No serial
// per-key gets over any prefix anywhere in this module.
const store = require("./store");
const activation = require("./national-activation");

function json(statusCode, obj) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) };
}
function err(statusCode, message) { return json(statusCode, { error: message }); }

function handleOf(u) {
  const c = (u && u.creator) || {};
  if (c.handle) return String(c.handle);
  if (u && u.handle) return String(u.handle);
  for (const k of Object.keys(c)) {
    if (/handle/i.test(k) && typeof c[k] === "string" && c[k]) return c[k];
  }
  return "";
}
function handleHaystack(u) {
  const parts = [u.name || "", u.email || "", handleOf(u)];
  const c = u.creator || {};
  for (const k of Object.keys(c)) {
    if (/handle/i.test(k) && typeof c[k] === "string") parts.push(c[k]);
  }
  if (c.socials && typeof c.socials === "object") {
    for (const v of Object.values(c.socials)) if (typeof v === "string") parts.push(v);
  }
  return parts.join(" ").toLowerCase();
}

// The national state of one creator, computed with the SAME
// precedence as the live predicate (rule + override), and
// independent of whether the master switch is on, so Jeff can
// see what WILL happen before he flips anything. The response
// carries masterOn so the UI can say the settings are inert
// while the switch is off.
function nationalStateOf(u, deps) {
  const override = u.nationalOverride === "on" || u.nationalOverride === "off" ? u.nationalOverride : null;
  if (override === "off") return { state: "held", reason: "Held back by you in this tab." };
  if (u.status !== "approved") return { state: "not-activated", reason: "Not approved yet." };
  if (deps.isTester(u)) return { state: "not-activated", reason: "Tester account." };
  if (deps.profileCompleteOf(u)) return { state: "activated", reason: "" };
  if (override === "on") return { state: "activated", reason: "" };
  return { state: "not-activated", reason: "Profile not finished." };
}

function rowOf(u, deps) {
  const ns = nationalStateOf(u, deps);
  return {
    id: u.id,
    name: u.name || "",
    handle: handleOf(u),
    email: u.email || "",
    market: activation.homeMarketName(u),
    status: u.status || "",
    profileComplete: !!deps.profileCompleteOf(u),
    tester: !!deps.isTester(u),
    override: u.nationalOverride === "on" || u.nationalOverride === "off" ? u.nationalOverride : null,
    nationalState: ns.state,
    reason: ns.reason,
  };
}

// Rule eligibility with NO override involved: approved,
// non-tester, finished profile. Used for the per-market counts.
function ruleEligible(u, deps) {
  return u.status === "approved" && !deps.isTester(u) && !!deps.profileCompleteOf(u);
}

async function handleActivationAdmin(ctx) {
  const { user, seg, method, query, body } = ctx;
  const deps = ctx.deps || {};
  const nowIso = typeof deps.nowIso === "function" ? deps.nowIso : () => new Date().toISOString();

  // GET /admin/activation/state
  if (method === "GET" && seg[0] === "state" && seg.length === 1) {
    const rec = await activation.getNationalActivationRecord();
    const markets = await deps.adminMarketRows();
    const users = await deps.allUsers();
    const byMarket = new Map();
    for (const u of users) {
      if (!u || u.role !== "creator") continue;
      const m = activation.homeMarketName(u);
      if (!m) continue;
      if (!byMarket.has(m)) byMarket.set(m, []);
      byMarket.get(m).push(u);
    }
    const marketActivation = {};
    for (const row of markets || []) {
      const list = byMarket.get(row.name) || [];
      marketActivation[row.name] = {
        total: list.length,
        approved: list.filter((u) => u.status === "approved").length,
        ruleEligible: list.filter((u) => ruleEligible(u, deps)).length,
        overrideOn: list.filter((u) => u.nationalOverride === "on").length,
        overrideOff: list.filter((u) => u.nationalOverride === "off").length,
        activatedNow: list.filter((u) => nationalStateOf(u, deps).state === "activated").length,
      };
    }
    return json(200, {
      activation: rec ? { on: rec.on === true, updatedAt: rec.updatedAt || null, updatedBy: rec.updatedBy || null } : { on: false, updatedAt: null, updatedBy: null },
      markets: markets || [],
      marketActivation,
    });
  }

  // POST /admin/activation/master { on }
  if (method === "POST" && seg[0] === "master" && seg.length === 1) {
    const rec = await activation.setNationalActivation(!!(body && body.on === true), user ? user.id : null, nowIso);
    return json(200, { activation: { on: rec.on === true, updatedAt: rec.updatedAt || null, updatedBy: rec.updatedBy || null } });
  }

  // GET /admin/activation/people?q=&market=&page=
  if (method === "GET" && seg[0] === "people" && seg.length === 1) {
    const users = await deps.allUsers();
    const q = String((query && query.q) || "").trim().toLowerCase();
    const market = String((query && query.market) || "").trim();
    let rows = users.filter((u) => u && u.role === "creator");
    if (market) rows = rows.filter((u) => activation.homeMarketName(u) === market);
    if (q) rows = rows.filter((u) => handleHaystack(u).includes(q));
    rows.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    const pageSize = 50;
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    let page = parseInt((query && query.page) || "1", 10);
    if (!Number.isFinite(page) || page < 1) page = 1;
    if (page > pages) page = pages;
    const rec = await activation.getNationalActivationRecord();
    return json(200, {
      total, page, pageSize, pages,
      masterOn: !!(rec && rec.on === true),
      rows: rows.slice((page - 1) * pageSize, page * pageSize).map((u) => rowOf(u, deps)),
    });
  }

  // POST /admin/activation/override { creatorId, override }
  if (method === "POST" && seg[0] === "override" && seg.length === 1) {
    const creatorId = body && body.creatorId ? String(body.creatorId) : "";
    const ov = body ? body.override : undefined;
    if (ov !== "on" && ov !== "off" && ov !== null) return err(400, "Pick Activate, Hold back, or Clear for this creator.");
    if (!creatorId) return err(400, "Pick a creator first.");
    const target = await store.get(`user:${creatorId}`);
    if (!target) return err(404, "That creator is not on Magpie anymore.");
    if (target.role !== "creator") return err(400, "That account is not a creator.");
    if (ov === "on" && target.status !== "approved") return err(400, "Only an approved creator can be activated. This creator is not approved yet.");
    if (ov === "on" && deps.isTester(target)) return err(400, "Tester accounts cannot be activated for national campaigns.");
    const next = { ...target };
    if (ov === null) delete next.nationalOverride; else next.nationalOverride = ov;
    next.updatedAt = nowIso();
    await store.set(`user:${creatorId}`, next);
    return json(200, { row: rowOf(next, deps) });
  }

  // POST /admin/activation/bulk { market }
  if (method === "POST" && seg[0] === "bulk" && seg.length === 1) {
    const market = body && body.market ? String(body.market).trim() : "";
    if (!market) return err(400, "Pick a market first.");
    const users = await deps.allUsers();
    let changed = 0, alreadyOn = 0, heldOff = 0, skipped = 0;
    for (const u of users) {
      if (!u || u.role !== "creator") continue;
      if (activation.homeMarketName(u) !== market) continue;
      if (u.nationalOverride === "off") { heldOff += 1; continue; }
      if (u.nationalOverride === "on") { alreadyOn += 1; continue; }
      if (u.status !== "approved" || deps.isTester(u)) { skipped += 1; continue; }
      const next = { ...u, nationalOverride: "on", updatedAt: nowIso() };
      await store.set(`user:${u.id}`, next);
      changed += 1;
    }
    return json(200, { market, changed, alreadyOn, heldOff, skipped });
  }

  return err(404, "Not found");
}

module.exports = { handleActivationAdmin, nationalStateOf, rowOf };
