// Biz Dev Dashboard (Build -155) — the field-seller system.
//
// Spec: bizdev-dashboard-spec-2026-11-08.md + JEFF'S RULINGS
// (2026-11-08 23:23 ET) appended to it, which supersede its §12:
//   (3) NO founding-spot numbers anywhere — a business never sees
//       a position number, and neither does the rep. Claim DATE is
//       kept internally (activation queue order, ruling 2) only.
//   (4) NO escalation response-time promise — the Seller Kit
//       carries Jeff's holding line only.
//
// Shape: a module in the recruiters.js style. router.js wires it
// under seg "bdev" (rep API + the public founding-claim page) and
// seg "admin"/"bdev" (HQ). A rep is a SEAT on an existing account
// (user.bizdevSeat summary on the user record; the full record at
// bdevrep:{userId}). The account's own role never changes — Tony
// Johnson stays a tester creator; the seat makes Rep Home his
// default shell and his tester profile stays invisible forever.
//
// Scoping is enforced HERE, in the data layer: every rep read and
// write derives market + rep from the signed-in user's seat, never
// from client input. A lead outside the seat's market/book simply
// does not exist for that login.
//
// Canon held throughout: payments OFF (no checkout, no "paid"
// stage — the top of the pipeline is "Founding spot claimed");
// founding confirmations are HQ's lane; vesting/tiers count
// Jeff-confirmed ACTIVATIONS only; comfort-call / do-not-contact
// flags hard-disable contact actions and their reasons never
// leave the server.

const crypto = require("crypto");
const storeLib = require("./store");
const saleskit331 = require("./saleskit");
const { logEvent: logEventRaw } = require("./events");

let deps = {};
function init(d) { deps = Object.assign({}, deps, d || {}); }
const store = () => storeLib;
function nowIso() { return new Date().toISOString(); }
const uuid = () => crypto.randomUUID();
function logEvent(e) { try { return logEventRaw(e); } catch (err) { return null; } }
function logCapture(e) { try { if (deps.logCapture) return deps.logCapture(e); } catch (err) { /* best-effort */ } return null; }

// Build -157 Phase B: the Phase A enrichment pack (playbooks,
// pre-warm drafts, practice set) ships beside this module. Loaded
// once at module load; a missing file degrades to no enrichment
// and no practice set, never a crash.
let ENRICH157 = null;
try { ENRICH157 = require("./bizdev-enrich-hr-157.json"); } catch (e) { ENRICH157 = null; }

// HQ load 2026-11-09: Jeff-ordered destination (drive-market)
// leads for Tony's book, in the same beside-the-module pattern.
let DEST2026 = null;
try { DEST2026 = require("./bizdev-load-dest-2026-11-09.json"); } catch (e) { DEST2026 = null; }

function json(statusCode, obj) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) };
}
function err(statusCode, message) { return json(statusCode, { error: message }); }
function htmlPage(body) {
  return { statusCode: 200, headers: { "Content-Type": "text/html; charset=utf-8" }, body };
}
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function parseBody(event) {
  try { return JSON.parse(event.body || "{}"); } catch (e) { return {}; }
}

// ---------------- constants ----------------

const CATEGORIES = ["Restaurants & Dining", "Bars & Nightlife", "Health & Aesthetics", "Beauty & Grooming", "Experiences & Attractions", "Retail & Boutiques"];
const STAGES = ["Not visited yet", "Visited — owner not in", "Talked — needs to think", "Talked — wants a follow-up", "Founding spot claimed", "Said no", "Not a fit"];
const STAGE_CLAIMED = "Founding spot claimed";
const OUTCOMES = ["Claimed a founding spot", "Very interested — set a follow-up", "Talked — needs to think", "Talked to staff — need the owner", "Owner not in", "Said no", "Shop closed / not a fit", "Owner said never contact again"];
const OBJECTIONS = ["Price", "No time", "Tried influencers before", "Doesn't get local %", "Asked when it launches", "Wants to pick creators", "Worried about no-shows", "Wants to know who else is on it", "Other"];
const WANT_CATS = ["Food", "Fitness", "Beauty", "Lifestyle", "Going Out", "Other"];
const COMPETITORS = ["Instagram direct", "An agency", "Another platform", "Radio", "None"];
const NOT_FIT_REASONS = ["Closed permanently", "Wrong category", "Chain — HQ decision", "Duplicate", "Other"];
// Build -157: the official STATUS control — one short list every
// surface (rep book, HQ rollup, filters) reads. A lead with no
// stored status derives one from its stage, so the -155 book
// reads correctly before anyone sets a status by hand.
const STATUSES = ["Not contacted", "Contacted", "Meeting set", "Follow up", "Declined", "Closed"];
function statusOf(lead) {
  if (lead && STATUSES.includes(lead.status)) return lead.status;
  const stage = (lead && lead.stage) || "";
  if (stage === "Not visited yet") return "Not contacted";
  if (stage === STAGE_CLAIMED) return "Closed";
  if (stage === "Said no" || stage === "Not a fit") return "Declined";
  return "Contacted";
}
async function setLeadStatus(lead, status, by) {
  lead.status = status;
  lead.statusHistory = [...(lead.statusHistory || []), { status, at: nowIso(), by }];
  await saveLead(lead);
  return lead;
}

// Build -188 (PL-01): Jeff's settled launch line is 50 APPROVED
// creators (2026-11-16). The retired 50-60 range is gone: low and
// high are both the one canon number, and surfaces print the
// single figure ("50 approved"), never a range.
const GATE = { low: 50, high: 50 };
const GATE_BUCKETS = ["Food", "Fitness", "Beauty", "Lifestyle", "Going Out"];
const BLENDED_MONTHLY = 326.50;
const PLANS = [199, 349, 599];

// Hampton Roads drive-order for route clusters (west/south first
// is wrong for HR: clusters sort so a day never crisscrosses the
// bridge-tunnels more than once — Peninsula, then the harbor
// crossing, then Southside west to east). Unknown neighborhoods
// sort after, alphabetically.
const HR_ZONE_ORDER = ["Phoebus Hampton", "Downtown Hampton", "Downtown Newport News", "City Center Newport News", "Olde Towne Portsmouth", "Downtown Norfolk", "Ghent Norfolk", "Park Place", "Riverview", "Waterside, Norfolk", "Great Bridge Chesapeake", "Greenbrier", "Medical Parkway, Chesapeake", "Kempsville", "Liberty Way, Virginia Beach", "Republic Road, Virginia Beach", "Atlantic Park, Virginia Beach", "Virginia Beach Oceanfront", "ViBe District", "Rudee Inlet, Virginia Beach", "Hilltop", "Lynnhaven", "Red Mill", "North Landing Road area, Virginia Beach", "Shore Drive, Virginia Beach", "General Booth Blvd, Virginia Beach", "Pleasure House Road area, Virginia Beach"];

// ---------------- normalization / dup keys ----------------

function normName(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " "); }
function digits(s) { return String(s || "").replace(/\D+/g, "").replace(/^1(?=\d{10}$)/, ""); }
function normIg(s) { return String(s || "").toLowerCase().replace(/^@/, "").replace(/[^a-z0-9._]/g, ""); }
function normEmail(s) { return String(s || "").toLowerCase().trim(); }

function leadMatchKeys(lead) {
  const keys = [];
  for (const p of [lead.phone1, lead.phone2]) { const d = digits(p); if (d.length >= 7) keys.push("ph:" + d); }
  if (lead.instagram) keys.push("ig:" + normIg(lead.instagram));
  if (lead.email) keys.push("em:" + normEmail(lead.email));
  if (lead.name) keys.push("nm:" + normName(lead.name));
  return keys;
}

// ---------------- seats ----------------

async function seatOf(user) {
  if (!user) return null;
  const rec = await store().get(`bdevrep:${user.id}`);
  if (!rec || !rec.active) return null;
  return rec;
}

async function assignSeat({ userId, marketId, marketName, repCode, seatState }) {
  const rec = {
    userId, marketId, marketName, repCode,
    active: true, seatState: seatState || "probation",
    assignedAt: nowIso(), pinHash: null, pinSalt: null,
    vestedAt: null, warningMonth: null, atRisk: null,
  };
  await store().set(`bdevrep:${userId}`, rec);
  return rec;
}

async function stampUserSeat(user, seat) {
  user.bizdevSeat = seat && seat.active
    ? { active: true, marketId: seat.marketId, marketName: seat.marketName, repCode: seat.repCode }
    : { active: false };
  await store().set(`user:${user.id}`, user);
}

// Build -161: multi-market seats (Jeff's HQ seat). A seat's home
// market stays seat.marketId; a seat that works more than one
// market carries seat.markets = [{marketId, marketName}]. Every
// rep read/write still derives its market from the seat — the
// client may only ASK for one of the seat's own markets (?mkt=),
// and the effective seat below is what the existing builders
// consume, so per-city behaviour (day plan, queue, gate
// progress, Show bench) comes from the same code paths.
function seatMarkets(seat) {
  if (seat && Array.isArray(seat.markets) && seat.markets.length) {
    return seat.markets.map((m) => ({ marketId: m.marketId, marketName: m.marketName || m.marketId }));
  }
  return seat ? [{ marketId: seat.marketId, marketName: seat.marketName }] : [];
}
function seatHasMarket(seat, marketId) { return seatMarkets(seat).some((m) => m.marketId === marketId); }
function effectiveSeat(seat, marketId) {
  if (!marketId || marketId === seat.marketId) return seat;
  const m = seatMarkets(seat).find((x) => x.marketId === marketId);
  if (!m) return null;
  return { ...seat, marketId: m.marketId, marketName: m.marketName };
}
function seatSummary(seat) {
  return { marketId: seat.marketId, marketName: seat.marketName, markets: seatMarkets(seat), hqSeat: !!seat.hqSeat, repCode: seat.repCode, sharedBook: !!seat.sharedBook };
}

function pinHashOf(pin, salt) { return crypto.createHash("sha256").update(`${salt}:${pin}`).digest("hex"); }

// ---------------- HQ load 2026-11-12: SHARED books ----------------
// Jeff's order (2026-11-12 22:46 ET): "can I work Nashville list
// too and my notes update in his as well and vice versa so he can
// see I claimed that business and working that one" — approved
// design: BADGE, NOT HIDE. Nashville + Hampton Roads stop being
// per-seat copies: ONE record set per business, read and written
// by BOTH seats (HQ-JEFF + HR-TONY). A lead joins the shared book
// by carrying sharedBook/sharedGroup; a seat joins by carrying
// sharedBook on its seat record. The migration
// (maybeUnifySharedBooks20261112, below) sets both, once. Every
// other market and every other seat keeps the per-seat book it
// has always had — leadInSeatBook is the ONLY door, and it opens
// only when lead AND seat both carry the mark for a shared
// market the seat actually holds.
const SHARED_BOOKS_FLAG = "config:bdevSharedBooks20261112";
const SHARED_MARKETS = ["hampton-roads", "nashville"];
const SHARED_GROUP = "hq";
let sharedBooksDoneLatch = false;
async function sharedBooksAreDone() {
  if (sharedBooksDoneLatch) return true;
  const flag = await store().get(SHARED_BOOKS_FLAG);
  if (flag && flag.done) { sharedBooksDoneLatch = true; return true; }
  return false;
}
function leadInSeatBook(lead, seat) {
  if (!lead || !seat) return false;
  if (lead.assignedRepId === seat.userId) return true;
  return !!(lead.sharedBook && seat.sharedBook
    && SHARED_MARKETS.includes(lead.marketId)
    && seatHasMarket(seat, lead.marketId));
}
// The rep-facing work claim (distinct from a business's founding
// claim): who on the team has staked this business. Lives on the
// lead as workClaim { byUserId, byName, byRepCode, at } | null.
function workClaimOf(lead) {
  const wc = lead && lead.workClaim;
  if (!wc || !wc.byUserId) return null;
  return { byUserId: wc.byUserId, byName: wc.byName || "", byRepCode: wc.byRepCode || "", at: wc.at || null };
}

// ---------------- leads ----------------

// Build -170: read-path list memos. Every Biz Dev read used to
// re-list the whole lead book (and the whole log book, and the
// whole user list) several times per request — in production
// each list is one Blobs fetch per record, so a single Sell
// Home load cost ~1,900 record fetches and Manage's overview
// ~3,500 (measured, fixture170). These memos key on
// store.versionFor(prefix): a write to a record of that prefix
// invalidates instantly, writes anywhere else (events,
// sessions) leave the memo standing, and a 30s TTL backstops
// writes other containers made — the memoAgg discipline, with
// a version that matches the read set. Mutation paths that
// must see this instant's data pass { fresh: true }.
const bdMemo170 = new Map();
function bdMemoGet170(key, prefixes) {
  if (!storeLib.versionFor) return undefined;
  const hit = bdMemo170.get(key);
  if (hit && hit.v === storeLib.versionFor(prefixes) && Date.now() - hit.at < 30000) return hit.val;
  return undefined;
}
function bdMemoSet170(key, prefixes, val) {
  if (storeLib.versionFor) bdMemo170.set(key, { v: storeLib.versionFor(prefixes), at: Date.now(), val });
  return val;
}
async function listPrefix170(prefix, opts) {
  const fresh = !!(opts && opts.fresh);
  const segName = prefix.split(":")[0];
  // Callers get a copy of the array (never the memo's own), so
  // an in-place sort/filter at a call site can't reorder the
  // memo for the next reader. The records inside are shared
  // references, exactly as a fresh list would hand back parsed
  // copies of the same stored state.
  if (!fresh) { const hit = bdMemoGet170("list:" + prefix, [segName]); if (hit !== undefined) return hit.slice(); }
  const rows = (await store().list(prefix)).map((r) => r.value).filter(Boolean);
  if (!fresh) bdMemoSet170("list:" + prefix, [segName], rows);
  return rows.slice();
}
async function allUsers170() {
  const hit = bdMemoGet170("allUsers", ["user"]);
  if (hit !== undefined) return hit.slice();
  const rows = deps.allUsers ? await deps.allUsers() : [];
  bdMemoSet170("allUsers", ["user"], rows);
  return rows.slice();
}

async function allLeads(opts) {
  return listPrefix170("bdevlead:", opts);
}

// Build -210 (item 41): THE lead identity dedupe — one counting
// basis for every Biz Dev surface. The -202 pass applied this
// read-time dedupe inside GET /admin/bdev/leads only, so the
// rolodex (which reads raw records) showed the same business 3–5
// times and the overview market cards counted raw records (174)
// against the deduped All leads list (~90). Every surface now
// runs the same helper: identity = normalized name + city +
// market; the keeper is the masterId-linked record, else the
// most recently updated.
function dedupeLeads210(leads) {
  // The -202 dedupe map (seen202), factored out of the leads
  // handler so every Biz Dev surface shares it.
  const seen202 = new Map();
  for (const l of leads || []) {
    if (!l) continue;
    const k = `${String(l.name || "").trim().toLowerCase()}|${String(l.city || "").trim().toLowerCase()}|${String(l.marketId || l.marketName || "").trim().toLowerCase()}`;
    const cur = seen202.get(k);
    if (!cur) { seen202.set(k, l); continue; }
    const score = (x) => (x.masterId ? 2 : 0) + (Date.parse(x.updatedAt || x.createdAt || "") || 0) / 1e13;
    if (score(l) > score(cur)) seen202.set(k, l);
  }
  return [...seen202.values()];
}

// ---------------- Build -170: the Biz Dev CRM ----------------
// The rolodex: every contact a seller works with, in one place.
// Lead contacts are READ from the lead records' own contact
// fields (dmName / dmRoleLabel / email / phone1 / phone2 /
// secondContact — the fields the enrichment load-in fills);
// contacts a seller adds by hand live in bdevcontact: records
// they own. ownerUserId null = every book (the HQ view).
// ownerUserId null = every book (the HQ view). A seat may be
// passed as the second arg (shared books, 2026-11-12): the
// rolodex then covers the seat's whole book — for Jeff + Tony
// in Nashville / Hampton Roads that is the one shared record
// set, so a contact either man works shows in both rolodexes.
async function rolodexEntries170(ownerUserId, seat) {
  const users = await allUsers170();
  const nameOf = (uid) => { const u = users.find((x) => x.id === uid); return u ? (u.name || u.email || uid) : uid; };
  const out = [];
  // Build -210 (item 41): the rolodex runs the same lead dedupe
  // as every other Biz Dev surface — duplicate lead records for
  // one business (the same shop carried in several books) used to
  // emit one card per record, so a business showed 3–5 times.
  const bookLeads = dedupeLeads210((await allLeads()).filter((l) => !(ownerUserId && (seat ? !leadInSeatBook(l, seat) : l.assignedRepId !== ownerUserId))));
  for (const l of bookLeads) {
    if (!(l.dmName || l.email || l.phone1 || l.phone2)) continue;
    // Build -188 (PL-20): every entry carries its KIND so the
    // rolodex can say what it is. A lead with no named decision
    // maker is a BUSINESS contact, not a person; a secondContact
    // is a second person at the same business; and a "second
    // contact" that is really a shared inbox (its stored name
    // says so) is a business contact wearing a person's slot.
    const inboxNamed = (n) => /inbox/i.test(String(n || ""));
    out.push({
      id: "lead:" + l.id, source: "lead", leadId: l.id,
      name: l.dmName || "", business: l.name || "", role: l.dmRoleLabel || "",
      email: l.email || "", phone: l.phone1 || l.phone2 || "",
      city: l.city || "", neighborhood: l.neighborhood || "", notes: l.repNotes || "",
      ownerId: l.assignedRepId || null, ownerName: nameOf(l.assignedRepId), marketName: l.marketName || "",
      kind: l.dmName ? "person" : "business",
    });
    const sc = l.secondContact;
    if (sc && sc.name) {
      const scIsInbox = inboxNamed(sc.name);
      out.push({
        id: "lead2:" + l.id, source: "lead", leadId: l.id,
        name: scIsInbox ? "" : (sc.name || ""), business: l.name || "", role: sc.roleLabel || sc.role || "",
        email: sc.email || "", phone: sc.phone || "",
        city: l.city || "", neighborhood: l.neighborhood || "", notes: scIsInbox ? "Shared inbox on the lead record — a business contact, not a person." : "",
        ownerId: l.assignedRepId || null, ownerName: nameOf(l.assignedRepId), marketName: l.marketName || "",
        kind: scIsInbox ? "business" : "second",
      });
    }
  }
  // Build -210 (item 41): a hand-added contact that is the same
  // person as a lead contact (same email, or same name+business
  // when neither carries an email) shows once — the lead entry,
  // which carries the Open-the-lead door. Hand-added duplicates
  // of each other collapse the same way.
  const contactKey210 = (name, business, email) => {
    const e = String(email || "").trim().toLowerCase();
    if (e) return "e:" + e;
    const n = String(name || "").trim().toLowerCase();
    const b = String(business || "").trim().toLowerCase();
    return n || b ? `n:${n}|${b}` : null;
  };
  const leadKeys210 = new Set();
  for (const e of out) { const k = contactKey210(e.name, e.business, e.email); if (k) leadKeys210.add(k); }
  const addedSeen210 = new Set();
  for (const c of await listPrefix170("bdevcontact:")) {
    if (ownerUserId && c.ownerId !== ownerUserId) continue;
    const k = contactKey210(c.name, c.business, c.email);
    if (k && (leadKeys210.has(k) || addedSeen210.has(k))) continue;
    if (k) addedSeen210.add(k);
    out.push({
      id: c.id, source: "added", leadId: null,
      name: c.name || "", business: c.business || "", role: c.role || "",
      email: c.email || "", phone: c.phone || "", city: c.city || "", neighborhood: "",
      notes: c.notes || "", ownerId: c.ownerId || null, ownerName: nameOf(c.ownerId), marketName: "",
    });
  }
  out.sort((a, b) => String(a.business || a.name).localeCompare(String(b.business || b.name)) || String(a.name).localeCompare(String(b.name)));
  return out;
}

async function ordersOf170(ownerUserId) {
  const users = await allUsers170();
  const nameOf = (uid) => { const u = users.find((x) => x.id === uid); return u ? (u.name || u.email || uid) : uid; };
  return (await listPrefix170("bdevorder:"))
    .filter((o) => o && (!ownerUserId || o.ownerId === ownerUserId))
    .map((o) => ({ ...o, ownerName: nameOf(o.ownerId) }))
    .sort((a, b) => String(b.date || b.createdAt).localeCompare(String(a.date || a.createdAt)));
}
async function leadsOfMarket(marketId, opts) { return (await allLeads(opts)).filter((l) => l.marketId === marketId); }
async function getLead(id) { return id ? store().get(`bdevlead:${id}`) : null; }
async function saveLead(lead) { lead.updatedAt = nowIso(); await store().set(`bdevlead:${lead.id}`, lead); return lead; }

async function allLogs(leadId, opts) {
  const rows = await listPrefix170("bdevlog:", opts);
  return rows.filter((v) => v && (!leadId || v.leadId === leadId))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

async function dupCheck(marketLeads, allMarketLeadsGlobal, candidate, excludeId) {
  // Hard: phone or Instagram match anywhere (any market) — the rep
  // learns only THAT it is taken, never by whom or where.
  const candKeys = leadMatchKeys(candidate);
  const hardKeys = candKeys.filter((k) => k.startsWith("ph:") || k.startsWith("ig:"));
  for (const lead of allMarketLeadsGlobal) {
    if (excludeId && lead.id === excludeId) continue;
    const keys = leadMatchKeys(lead);
    if (hardKeys.some((k) => keys.includes(k))) {
      return { hard: lead, inMarket: lead.marketId === candidate.marketId };
    }
  }
  // Soft: normalized name + same neighborhood within the market.
  const nm = "nm:" + normName(candidate.name);
  for (const lead of marketLeads) {
    if (excludeId && lead.id === excludeId) continue;
    if (normName(lead.name) === normName(candidate.name) && normName(lead.neighborhood) === normName(candidate.neighborhood)) {
      return { soft: lead };
    }
    void nm;
  }
  return {};
}

function priorityWords(lead) {
  if (lead.hqTier === "A") return "Visit first";
  if (lead.hqTier === "C") return "Fill-in stop";
  return "Visit soon";
}

function daysLateWords(dateStr) {
  if (!dateStr) return null;
  const due = new Date(dateStr + "T12:00:00");
  const today = new Date(nowIso().slice(0, 10) + "T12:00:00");
  const diff = Math.round((today - due) / 86400000);
  if (diff <= 0) return null;
  return diff === 1 ? "1 day late" : `${diff} days late`;
}

// The rep-safe lead payload: internal fields (HQ notes, flag
// reasons, dispute state, source research) never leave the server.
function repLeadPayload(lead, opts) {
  const full = !!(opts && opts.full);
  const flags = lead.flags || {};
  const out = {
    id: lead.id,
    name: lead.name, shortName: lead.shortName || null,
    category: lead.category, subType: lead.subType || "",
    neighborhood: lead.neighborhood || "", city: lead.city || "",
    address: lead.address || null,
    website: lead.website || null,
    dmName: lead.dmName || null, dmRoleLabel: lead.dmRoleLabel || null,
    secondContact: lead.secondContact || null,
    usuallyHere: lead.usuallyHere || null,
    phone1: lead.phone1 || null, phone2: lead.phone2 || null,
    phoneVerify: !!(lead.phone1Verify || lead.phone2Verify),
    phone1Note: lead.phone1Note || null, phone2Note: lead.phone2Note || null,
    email: lead.email || null,
    instagram: lead.instagram || null,
    priority: priorityWords(lead),
    stage: lead.stage,
    status: statusOf(lead),
    source: lead.source,
    pendingApproval: !!lead.pendingApproval,
    championName: lead.attribution && lead.attribution.championName ? lead.attribution.championName : null,
    flags: {
      doNotContact: !!flags.doNotContact,
      jeffHandles: !!flags.jeffHandles,
      chain: !!flags.chain,
      noEmail: !lead.email,
      // Build -188 (PL-21): the category hold, exposed so the
      // route builder (and the client) can keep held leads out
      // of the workable day.
      categoryHold: !!flags.categoryHold,
    },
    founding: {
      status: lead.founding ? lead.founding.status : "Not claimed",
      confirmed: !!(lead.founding && lead.founding.status === "Confirmed"),
      planInterest: lead.founding && lead.founding.planInterest ? lead.founding.planInterest : null,
    },
    nextAction: lead.nextAction || null,
    hasStorefrontPhoto: !!lead.hasStorefrontPhoto,
    nextLate: lead.nextAction && lead.nextAction.date ? daysLateWords(lead.nextAction.date) : null,
    lastTouch: lead.lastTouch || null,
    createdAt: lead.createdAt,
    // Shared books (2026-11-12): the team work claim rides every
    // payload — list cards badge it, the detail page works it.
    sharedBook: !!lead.sharedBook,
    workClaim: (() => { const wc = workClaimOf(lead); return wc ? { byName: wc.byName, byRepCode: wc.byRepCode, at: wc.at } : null; })(),
  };
  if (full) {
    out.stageHistory = lead.stageHistory || [];
    out.statusHistory = lead.statusHistory || [];
    // Shared books: the claim link inside a playbook (and the
    // payload's own claimLink) must carry the VIEWER's rep code
    // — on one shared record, the stored attribution belongs to
    // whoever's copy won the merge, and handing Jeff Tony's link
    // (or Tony Jeff's) would credit the wrong man. The stored
    // record is never mutated by a read: the render walks a
    // shallow copy, the same discipline as renderPlaybookLinks.
    let viewLead = lead;
    if (lead.sharedBook && opts && opts.viewerRepCode && lead.attribution && lead.attribution.repCode !== opts.viewerRepCode) {
      viewLead = { ...lead, attribution: { ...lead.attribution, repCode: opts.viewerRepCode } };
    }
    out.playbook = renderPlaybookLinks(viewLead);
    // Build -184: a shared book's stored playbook sits in
    // whoever's voice won the merge (Nashville: Tony's, by
    // design; Hampton Roads: section-mixed). Handing Jeff a
    // script that says "I'm Tony" (or Tony one that says "I'm
    // Jeff") is the bug Jeff flagged — so the payload re-voices
    // the rendered copy into the VIEWER's own first person, the
    // same render-point discipline as the claim link above. The
    // stored record is never mutated by a read: renderPlaybook
    // Links already returned a deep copy and the re-voicer
    // walks it into a fresh structure.
    if (lead.sharedBook && opts && opts.viewerRepCode) {
      out.playbook = revoicePlaybookForViewer(out.playbook, opts.viewerRepCode, lead.marketName);
    }
    out.claimLink = viewLead.attribution && viewLead.attribution.repCode ? claimPath(viewLead) : null;
  }
  return out;
}

function claimPath(lead) {
  const code = lead.attribution && lead.attribution.repCode;
  return `/founding-claim?rep=${encodeURIComponent(code || "")}&lead=${encodeURIComponent(lead.id)}`;
}

// Build -167: the -157 playbook packs write the claim-link token
// ({claimUrl} / {{claimUrl}}) into their email bodies — the pack
// even declares it (claimUrlToken) — but no code ever substituted
// it, so reps saw the literal token in every playbook email. The
// substitution lives HERE, at payload render: every surface that
// shows a playbook (rep lead page, HQ preview, admin lead view)
// reads repLeadPayload(full), so one render point fixes them all
// and the stored playbook keeps the token (a stored URL would rot
// if the lead's book/rep ever changed). Returns a deep copy — the
// stored record is never mutated by a read.
const CLAIM_TOKEN_RE = /\{\{claimUrl\}\}|\{claimUrl\}/g;
function claimUrlAbs(lead) {
  const base = String(process.env.APP_URL || "https://app.magpielocal.com").replace(/\/+$/, "");
  return base + claimPath(lead);
}
function renderPlaybookLinks(lead) {
  if (!lead || !lead.playbook) return null;
  const url = claimUrlAbs(lead);
  const walk = (v) => {
    if (typeof v === "string") return v.replace(CLAIM_TOKEN_RE, url);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = walk(v[k]); return o; }
    return v;
  };
  return walk(lead.playbook);
}

// Build -184: per-viewer playbook voice. The phrase pairs are
// the two men's attested first-person lines (Jeff's from the
// Nashville + Hampton Roads packs, Tony's from his Hampton
// Roads originals and the -180-era Nashville re-voice table in
// revoicePlaybookForTony, which stays as the load-time history
// it is). The pairs run TOWARD the viewer: whichever voice a
// stored section sits in, the viewer reads his own. "Jeff's go"
// is an HQ instruction, not a voice line — protected by the
// sentinel, exactly as the load-time pass protected it. Unlike
// the load-time pass this NEVER drops a playbook: it runs on a
// read, and a missing guide is worse than a stray third-person
// mention, so the swapped result always renders.
const PLAYBOOK_VOICES = {
  "HQ-JEFF": { first: "Jeff", full: "Jeff Rimmer" },
  "HR-TONY": { first: "Tony", full: "Tony Johnson" },
};
function playbookVoicePairs(marketName) {
  const market = marketName || "Hampton Roads";
  return [
    ["this is Jeff Rimmer — I run Magpie", "this is Tony Johnson — I'm with Magpie"],
    ["I'm Jeff — I run Magpie", "I'm Tony — I'm with Magpie"],
    ["Hi, this is Jeff with Magpie", "Hi, this is Tony with Magpie"],
    ["this is Jeff with Magpie", "this is Tony with Magpie"],
    ["Jeff here, I run Magpie", "Tony here, I'm with Magpie"],
    ["Jeff Rimmer here, founder of Magpie", "Tony Johnson here — I'm with Magpie"],
    ["I'm Jeff — I'm local, I run Magpie", "I'm Tony — I'm local, I'm with Magpie"],
    ["Hey — I'm Jeff, I run Magpie", "Hey — I'm Tony, I'm local and I'm with Magpie"],
    ["Hey — I'm Jeff, local, I run Magpie", "Hey — I'm Tony, local, with Magpie"],
    ["Jeff here, I'm local with Magpie", "Tony here, I'm local with Magpie"],
    ["I'm Jeff Rimmer — I live here in Hampton Roads, and I run Magpie", "I'm Tony Johnson — I live here in Hampton Roads, and I'm helping Magpie"],
    ["Jeff Rimmer\nFounder, Magpie", `Tony Johnson\nMagpie — ${market}`],
    ["Jeff Rimmer\nFounder, Magpie", "Tony Johnson\nMagpie — Nashville"],
    ["Jeff Rimmer\nFounder, Magpie", "Tony Johnson\nMagpie — Hampton Roads"],
    ["Jeff Rimmer", "Tony Johnson"],
    ["— Jeff", "— Tony"],
  ];
}
// One-directional extras, applied AFTER the pairs: Tony's
// Hampton Roads originals use first-person shapes Jeff never
// wrote (the comma opener, the "here in Hampton Roads" email
// head), so several Tony shapes collapse onto Jeff's lines with
// no reverse mapping needed. (Review fix: the first -184 table
// missed these and Jeff still read Tony's openers on the whole
// HR book.)
const PLAYBOOK_VOICE_EXTRA_TO_JEFF = [
  // Build -188 (PL-78): the pair table turns Tony's stored intro
  // opener ("...and I'm helping Magpie build its founding creator
  // list...") into the broken "I run Magpie build its founding
  // creator list" in Jeff's view. This repair runs after the pairs
  // and restores the Nashville wording Jeff's own template uses.
  ["I run Magpie build its founding creator list", "I run Magpie, and I'm building its founding creator list"],
  ["this is Tony Johnson — I'm local, I'm with Magpie", "this is Jeff Rimmer — I run Magpie"],
  ["I'm Tony, I'm with Magpie here in Hampton Roads", "I'm Jeff, I run Magpie here in Hampton Roads"],
  ["I'm Tony — I'm with Magpie here in Hampton Roads", "I'm Jeff — I run Magpie here in Hampton Roads"],
];
function revoicePlaybookForViewer(pb, viewerRepCode, marketName) {
  if (!pb || typeof pb !== "object") return pb;
  const viewer = PLAYBOOK_VOICES[viewerRepCode];
  if (!viewer) return pb;
  const toJeff = viewerRepCode === "HQ-JEFF";
  const GO = "\u0001JEFFSGO\u0001";
  const swap = (s) => {
    // Curly apostrophes never match the (straight-quote) pairs;
    // normalize them on the way through.
    let out = s.split("\u2019").join("'").split("Jeff's go").join(GO);
    for (const [jeffPhrase, tonyPhrase] of playbookVoicePairs(marketName)) {
      out = out.split(toJeff ? tonyPhrase : jeffPhrase).join(toJeff ? jeffPhrase : tonyPhrase);
    }
    if (toJeff) {
      for (const [tonyPhrase, jeffPhrase] of PLAYBOOK_VOICE_EXTRA_TO_JEFF) {
        out = out.split(tonyPhrase).join(jeffPhrase);
      }
    }
    return out.split(GO).join("Jeff's go");
  };
  const walk = (v) => {
    if (typeof v === "string") return swap(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = walk(v[k]); return o; }
    return v;
  };
  return walk(pb);
}

// ---------------- DNC store (platform-canonical) ----------------

async function dncRecords() {
  const rows = await store().list("bdevdnc:");
  return rows.map((r) => r.value).filter(Boolean);
}
async function addDnc({ key, kind, label, source, at }) {
  const rec = { key, kind, label: label || "", source: source || "", createdAt: at || nowIso() };
  await store().set(`bdevdnc:${key}`, rec);
  return rec;
}
async function dncHitFor(lead, records) {
  const keys = leadMatchKeys(lead);
  const nameKey = "nm:" + normName(lead.name);
  return records.find((r) => keys.includes(r.key) || r.key === nameKey) || null;
}

// ---------------- market state + gate ----------------

async function marketState(marketId) {
  const cfg = (await store().get("config:bdevMarkets")) || {};
  return (cfg[marketId] && cfg[marketId].state) || "Building";
}
async function setMarketState(marketId, state) {
  const cfg = (await store().get("config:bdevMarkets")) || {};
  cfg[marketId] = { state, updatedAt: nowIso() };
  await store().set("config:bdevMarkets", cfg);
  return cfg[marketId];
}

function gateBucketOf(creatorCats) {
  const cats = creatorCats || [];
  const buckets = new Set();
  for (const c of cats) {
    if (c === "Food & Drink") buckets.add("Food");
    else if (c === "Fitness & Wellness" || c === "Sports" || c === "Health & Wellness") buckets.add("Fitness");
    else if (c === "Beauty & Grooming") buckets.add("Beauty");
    else if (c === "Nightlife" || c === "Attractions & Events") buckets.add("Going Out");
    else buckets.add("Lifestyle");
  }
  return buckets;
}

async function marketProgress(marketId) {
  const creators = deps.marketCreators ? await deps.marketCreators(marketId) : { count: 0, byBucket: {}, bench: [] };
  const leads = await leadsOfMarket(marketId);
  const claimed = leads.filter((l) => l.founding && (l.founding.status === "Claimed" || l.founding.status === "Confirmed")).length;
  const byBucket = {};
  for (const b of GATE_BUCKETS) {
    const n = (creators.byBucket && creators.byBucket[b]) || 0;
    byBucket[b] = { count: n, word: n === 0 ? "Need more" : n < 5 ? "Getting there" : "Ready" };
  }
  return {
    creators: creators.count || 0, gateLow: GATE.low, gateHigh: GATE.high, launchTarget: GATE.low,
    byBucket, foundingClaimed: claimed,
    state: await marketState(marketId),
  };
}

// ---------------- route / day plan ----------------

function zoneRank(neighborhood) {
  const i = HR_ZONE_ORDER.indexOf(neighborhood || "");
  return i === -1 ? 1000 : i;
}
function clusterLeads(leads) {
  const byZone = new Map();
  for (const l of leads) {
    const z = l.neighborhood || "Other area";
    if (!byZone.has(z)) byZone.set(z, []);
    byZone.get(z).push(l);
  }
  return [...byZone.entries()]
    .sort((a, b) => zoneRank(a[0]) - zoneRank(b[0]) || a[0].localeCompare(b[0]))
    .map(([zone, items]) => ({ zone, items }));
}

function todayStr() { return nowIso().slice(0, 10); }

async function dayPlan(seat) {
  const leads = (await leadsOfMarket(seat.marketId)).filter((l) => leadInSeatBook(l, seat));
  const today = todayStr();
  // Build -188 (PL-21): category-held leads are not workable
  // today — their own nextAction says "do not approach yet" —
  // so they leave the route, the stop list and the counts
  // entirely and surface in their own on-hold list until the
  // hold clears. (The due list also gains the do-not-contact
  // exclusion the unvisited list already had.)
  const held188 = (l) => !!(l.flags && l.flags.categoryHold);
  const due = leads.filter((l) => l.nextAction && l.nextAction.date && l.nextAction.date <= today && l.stage !== STAGE_CLAIMED && l.stage !== "Said no" && l.stage !== "Not a fit" && !held188(l) && !(l.flags && (l.flags.doNotContact || l.flags.jeffHandles)))
    .sort((a, b) => String(a.nextAction.date).localeCompare(String(b.nextAction.date)));
  // The day's working cluster: the zone holding the most
  // not-yet-visited leads; due follow-ups in that zone join it.
  const unvisited = leads.filter((l) => l.stage === "Not visited yet" && !(l.flags && (l.flags.doNotContact || l.flags.jeffHandles)) && !held188(l));
  const clusters = clusterLeads(unvisited);
  const main = clusters.length ? clusters.slice().sort((a, b) => b.items.length - a.items.length)[0] : null;
  const stops = [];
  const seen = new Set();
  for (const l of due) { if (!seen.has(l.id)) { stops.push(l); seen.add(l.id); } }
  if (main) for (const l of main.items) { if (!seen.has(l.id)) { stops.push(l); seen.add(l.id); } }
  // Order the stops by zone so the drive never crisscrosses.
  stops.sort((a, b) => zoneRank(a.neighborhood) - zoneRank(b.neighborhood));
  const logs = (await listPrefix170("bdevlog:")).filter((v) => v && v.repId === seat.userId && v.visitAt && v.visitAt.slice(0, 10) === today);
  const doneIds = new Set(logs.map((v) => v.leadId));
  return {
    date: today,
    zoneLabel: main ? main.zone : (due.length ? (due[0].neighborhood || "Follow-ups") : null),
    stops: stops.map((l) => repLeadPayload(l)),
    // Build -188 (PL-21): held leads, listed separately so the
    // rep can see WHY they are not on the route.
    onHold: leads.filter(held188).map((l) => repLeadPayload(l)),
    doneCount: stops.filter((l) => doneIds.has(l.id)).length,
    totalCount: stops.length,
    clusters: clusters.map((c) => ({ zone: c.zone, count: c.items.length })),
  };
}

// ---------------- visit logging → stage machine ----------------

const OUTCOME_STAGE = {
  "Claimed a founding spot": STAGE_CLAIMED,
  "Very interested — set a follow-up": "Talked — wants a follow-up",
  "Talked — needs to think": "Talked — needs to think",
  "Talked to staff — need the owner": "Talked — needs to think",
  "Owner not in": "Visited — owner not in",
  "Said no": "Said no",
  "Shop closed / not a fit": "Not a fit",
  "Owner said never contact again": "Said no",
};
const OUTCOME_DEFAULT_FOLLOWUP = {
  "Claimed a founding spot": null,
  "Very interested — set a follow-up": 1,
  "Talked — needs to think": 3,
  "Talked to staff — need the owner": 3,
  "Owner not in": 3,
  "Said no": null,
  "Shop closed / not a fit": null,
  "Owner said never contact again": null,
};

function addDaysStr(base, n) {
  const d = new Date(base + "T12:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------------- comp engine ----------------
// Records: bdevact:{businessKey} — one per activated business:
// { id, repId, marketId, leadId, businessName, direct: bool,
//   plan: 199|349|599|null, activatedAt, windowStart (yyyy-mm),
//   months: [{ month: "yyyy-mm", collected: number, refunded: bool }],
//   championName: string|null }
// Money accrues ONLY from collected amounts on Jeff-confirmed
// activations, inside each business's 12-month window.

function monthOf(iso) { return String(iso || "").slice(0, 7); }
function monthAdd(ym, n) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

async function activationsOf(repId, marketId) {
  const rows = await listPrefix170("bdevact:");
  return rows.filter((v) => v && v.repId === repId && (!marketId || v.marketId === marketId));
}
async function allActivations() {
  return listPrefix170("bdevact:");
}

// Kept book at a month: businesses whose window covers that month
// and which have not churned (a months entry with churned:true
// ends the book membership the month it lands).
function keptBookAt(acts, ym) {
  return acts.filter((a) => {
    if (!a.windowStart) return false;
    if (ym < a.windowStart || ym > monthAdd(a.windowStart, 11)) return false;
    const churn = (a.months || []).find((m) => m.churned && m.month <= ym);
    return !churn;
  });
}
function newActivationsIn(acts, ym) { return acts.filter((a) => monthOf(a.activatedAt) === ym); }

function rateForMonth(directActs, ym) {
  const kept = keptBookAt(directActs, ym).length;
  const prevKept = keptBookAt(directActs, monthAdd(ym, -1)).length;
  const shrank = kept < prevKept;
  let rate = 0.25;
  if (!shrank && kept >= 75) rate = 0.35;
  else if (!shrank && kept >= 25) rate = 0.30;
  const kicked = newActivationsIn(directActs, ym).length >= 5;
  if (kicked) rate += 0.03;
  if (rate > 0.38) rate = 0.38;
  return { rate, kept, shrank, kicked };
}

function vestingOf(directActs) {
  const total = directActs.length;
  // 3 straight months of 3+ activations
  const byMonth = {};
  for (const a of directActs) { const m = monthOf(a.activatedAt); byMonth[m] = (byMonth[m] || 0) + 1; }
  const months = Object.keys(byMonth).sort();
  let streak = 0, best = 0, streakMonths = [];
  let prev = null;
  for (const m of months) {
    const consecutive = prev && monthAdd(prev, 1) === m;
    if (byMonth[m] >= 3) { streak = consecutive ? streak + 1 : 1; streakMonths = consecutive ? [...streakMonths, m] : [m]; }
    else { streak = 0; streakMonths = []; }
    if (streak > best) best = streak;
    prev = m;
  }
  const currentStreak = streak;
  return {
    byCount: { have: total, need: 15, done: total >= 15 },
    byStreak: { months: streakMonths, have: currentStreak, need: 3, done: best >= 3 },
    vested: total >= 15 || best >= 3,
  };
}

async function moneyFor(repId, marketId) {
  const acts = await activationsOf(repId, marketId);
  const direct = acts.filter((a) => a.direct);
  const residual = acts.filter((a) => !a.direct);
  const vesting = vestingOf(direct);
  let accrued = 0;
  const perBusiness = [];
  const monthsSeen = new Set();
  for (const a of acts) for (const m of a.months || []) monthsSeen.add(m.month);
  const rateByMonth = {};
  for (const ym of monthsSeen) rateByMonth[ym] = rateForMonth(direct, ym);
  for (const a of acts) {
    let bizAccrued = 0;
    for (const m of a.months || []) {
      if (!m.collected) continue;
      if (m.month < a.windowStart || m.month > monthAdd(a.windowStart, 11)) continue;
      if (a.direct) bizAccrued += m.collected * (rateByMonth[m.month] ? rateByMonth[m.month].rate : 0.25);
      else if (vesting.vested) bizAccrued += m.collected * 0.05;
    }
    accrued += bizAccrued;
    perBusiness.push({
      id: a.id, businessName: a.businessName, leadId: a.leadId || null,
      lane: a.direct ? "Direct" : "Residual",
      plan: a.plan || null, activatedAt: a.activatedAt,
      windowStart: a.windowStart, windowMonth: a.windowStart ? (monthsSeen.size ? undefined : undefined) : null,
      accrued: Math.round(bizAccrued * 100) / 100,
      championName: a.championName || null,
    });
  }
  const ym = monthOf(nowIso());
  const rateNow = rateForMonth(direct, ym);
  return {
    accrued: Math.round(accrued * 100) / 100,
    activations: direct.length,
    rateNow, vesting,
    perBusiness: perBusiness.sort((a, b) => String(a.activatedAt).localeCompare(String(b.activatedAt))),
    residualCount: residual.length,
  };
}

async function liability() {
  const acts = await allActivations();
  const reps = [...new Set(acts.map((a) => a.repId))];
  let total = 0; const perRep = []; let counted = 0;
  for (const repId of reps) {
    // Build -161: an HQ seat (Jeff's own) never accrues commission
    // liability — he isn't paying himself. Its activations still
    // happened; they just owe nobody anything.
    const seatRec = await store().get(`bdevrep:${repId}`);
    if (seatRec && seatRec.hqSeat) continue;
    const marketId = (acts.find((a) => a.repId === repId) || {}).marketId;
    const m = await moneyFor(repId, marketId);
    total += m.accrued;
    counted += acts.filter((a) => a.repId === repId).length;
    perRep.push({ repId, marketId, accrued: m.accrued, activations: m.activations, vested: m.vesting.vested });
  }
  return { totalAccrued: Math.round(total * 100) / 100, perRep, activations: counted };
}

// ---------------- Seller Kit (verbatim, spec §6) ----------------

const KIT = {
  version: "2026-11-09",
  deck: { label: "Seller deck", version: "v4 — Nov 8", url: "/assets/bizdev-deck-v4.pdf" },
  openers: [
    { title: "30-second opener", text: "Hey, I'm Tony — I'm local, I'm with Magpie. Magpie is local influencer marketing: real creators right here in Hampton Roads, whose followers actually live here. We're putting together the founding creator list now, and when we open, local shops will use those creators to get local followers in the door. Shops like yours are claiming founding spots before we open. Can I show you the creators for two minutes? That's it." },
    { title: "How the founding list works", text: "We don't open a city until the creator side is full — about fifty to sixty local creators, across food, beauty, fitness, going out, all of it, so any shop here has somebody worth picking. While that list fills, shops claim founding spots. First pick of creators, founding pricing locked. We open when the roster's full — I won't give you a date I can't keep, but founding shops hear first." },
  ],
  priceAnswers: [
    { title: "Price (only when they ask)", text: "Founding plans are 199, 349, or 599 a month, month to month, and there's $100 off each of the first 3 months. Which one fits depends on how much you'd use it — you'd pick when we open. Nothing to pay today." },
    { title: "“When do I pay?”", text: "Not today, and not until we open here. Claiming a spot today is just your name on the founding list. When we're close to opening, our team reaches out, you pick your plan then, and the $100 off each of the first 3 months is on it." },
  ],
  objections: [
    { key: "Price", q: "“Too expensive.”", a: "Fair — and you don't have to decide that today. The founding spot costs nothing to hold; the plan choice only matters when we open. What I can promise is you pick every creator and you see a count at the register for every visit — you're never paying for a guess." },
    { key: "No time", q: "“No time for this.”", a: "Totally get it — that's why it's thirty seconds. I'll put your name on the founding list, leave my card, and when we open, setup happens with you, not by you. If it's never a fit, you've lost nothing but this conversation." },
    { key: "Tried influencers before", q: "“Tried influencers before — didn't work.”", a: "Most shops have. Usually it's someone with a big following somewhere else. Ours are ranked by how many followers live here — I'll show you: this creator, 8 out of 10 of her people are Hampton Roads. And every visit carries a code, so this time you'd see the count yourself instead of taking anyone's word." },
    { key: "Doesn't get local %", q: "“What's a local %?”", a: "Simple version: if a creator has a hundred followers and eighty-two of them live here in Hampton Roads, that's her local number. We show it as “8 out of 10 followers live here.” A famous person might be 1 out of 10 here. For your shop, the 8-out-of-10 person is worth more." },
    { key: "Asked when it launches", q: "“When does it launch?”", a: "When the founding creator roster is full — that's the honest answer, and it's why shops are invited in early. I won't invent a date. Founding shops are first to know and first to pick." },
    { key: "Wants to pick creators", q: "“Can I pick my own creators?”", a: "Yes — always. You see the list, you see who their local followers are, you choose, and you approve every visit before anything happens. Nobody gets sent to you." },
    { key: "Worried about no-shows", q: "“What if a creator doesn't show up / doesn't post?”", a: "Then it's counted as a miss — the system tracks it, not you. Misses have real consequences on Magpie: late and missed posts cost a creator their standing, repeat no-shows pause their offers and then remove them, and a shop that got stood up gets a replacement. You'd never be chasing a creator yourself; that's our job." },
    { key: "Wants to know who else is on it", q: "“Who else is on it?”", a: "I keep every shop's business private — same as I'd keep yours — so I can't give you names. What I can show you is the creator side, which is public, and tell you founding spots are being claimed across restaurants, beauty, and going-out spots here in Hampton Roads." },
  ],
  closing: [
    { title: "Leave-it-with-me close", text: "No pressure either way. Two options: I can put your name down for a founding spot right now — takes thirty seconds, nothing to pay — or I'll leave you this card. It's got a code on it; if you claim through it later, it comes back to me and I'll look after you personally." },
  ],
  // Build -157 (Jeff, 2026-11-09): the Business Explainer Kit
  // lives in the Seller Kit. One canonical set of words: the
  // talk tracks and FAQ below are the explainer's own text
  // (magpie-business-explainer-2026-11-09.md, sections B + D);
  // the objection answers above stay the single objection set —
  // the explainer carries those word for word, never a copy here.
  printKit: [
    { label: "Your leave-behind cards — print these", note: "The card you hand over at the door. Print a stack and keep them in the car.", url: "/assets/magpie-leavebehind-tony-v6-2026-11-09-print.pdf" },
    { label: "The business one-pager — leave this behind", note: "The whole story on one page, front and back. Leave it when they want to think it over.", url: "/assets/magpie-business-onepager-tony-v2-2026-11-09-print.pdf" },
  ],
  twoMinute: {
    title: "The 2-minute version",
    paras: [
      "Quick version of what this is. Most advertising a local shop buys can't be counted — you spend the money and hope. And most 'influencers' are no help either: a big following usually means people three states away who will never walk into your shop.",
      "Magpie is local influencer marketing. It's a list of real creators right here in Hampton Roads, and every one of them is ranked by how many of their followers actually live here — local followers, not follower counts. When a creator has a hundred followers and eighty-two of them live here, that's who you want: eight out of ten of her people are local followers.",
      "Here's how a visit works. You pick a creator — you approve every single one, nothing ever posts without you. You can treat them to a visit — a meal, a service, an experience — and they post about it. Or you can book them at their own listed rate for bigger work. Either way, every visit carries that creator's own code, redeemed at your register. So afterwards you don't get a guess or a good feeling — you get a count: exactly how many people came in because of that creator.",
      "Hampton Roads hasn't opened yet. We're filling the founding creator list first — about fifty to sixty local creators across food, fitness, beauty, going out, all of it — and shops that claim a founding spot now get first pick of those creators when we open, with founding pricing locked. Claiming takes about a minute and there's nothing to pay today. Want me to put your name down, or leave you the card so you can look it over?",
    ],
  },
  faq: [
    { q: "What does it cost?", a: "There's nothing to pay today, and founding pricing is locked for founding shops. The plan choice — and the first payment — only happen when we open here. If you'd like the actual numbers now, just ask Tony and he'll show you the founding plans privately, in person. They are never printed and never quoted unasked." },
    { q: "What exactly do I get when it opens?", a: "A page for your business on Magpie, your matched creators with their local numbers shown up front, the ability to invite creators for visits or book them at their listed rates, and a counted record of every customer who comes in on a creator's code." },
    { q: "Do I have to be on Instagram or post anything myself?", a: "No. The creators post to their followers. Your job in a visit is the part you already do — run your shop. Your Magpie page is built with our team." },
    { q: "How much of my time does this take?", a: "About a minute to claim your spot. When we open: you look at your matched creators, say yes or no, and approve a visit when one's proposed. Maggie handles lining people up; Magpie handles the codes and the counting." },
    { q: "How will I know it worked?", a: "You'll see the count — customers who redeemed a creator's code at your register, per creator. No impressions report, no guesswork. If a creator's people came in, it's a number on your screen." },
    { q: "What if nobody comes in from a visit?", a: "Then the count says so, plainly, and you'll know that creator isn't right for your shop — and the system learns it too. With a treated visit, what you put in was the experience itself, which you chose and approved ahead of time. We never promise a count in advance; we show you the real one after." },
    { q: "Can a creator post something I don't like?", a: "Nothing posts without a visit you approved, and every creator works to Magpie's visit terms — a treated visit is 1 post + 1 story about the experience. A creator who misses or mishandles a visit is counted down by the system, not argued with by you." },
    { q: "Why do creators do this?", a: "Because it's their neighborhood too. Local creators build their name by being the person who knows the spots here — and treated visits and paid bookings at their own rate are how Magpie lets a shop thank them properly." },
    { q: "Why “founding”? Why not just wait until you open?", a: "Because when we open, the founding creator list gets picked over — and founding shops pick first, at founding pricing, with their pages already built. Waiting costs you your place in that line and nothing else changes." },
    { q: "Who's behind Magpie?", a: "Magpie is built by Jeff Rimmer, a founder who's spent two decades in local media and startups. Tony is local — he's the neighbor who'll hand you this card, and the person who looks after Hampton Roads founding shops day to day." },
  ],
  foundingTerms: [
    "Founding plans: $199 / $349 / $599 a month",
    "Month to month",
    "$100 off each of the first 3 months",
    "Creators keep 97% of their own listed rate — the 3% is card processing",
    "A comped visit is 1 post + 1 story",
    "The gate, in words: about fifty to sixty local creators, balanced across categories",
    "Nothing to pay today — paying starts when we open here",
  ],
  doNotSay: [
    "Never quote a price unless they ask first",
    "Never promise results, foot traffic, sales, or return on spend",
    "Never say “no commitment”",
    "Never give a launch date, a month, or “probably by…”",
    "Never offer a discount, a free month, a special split, or partner terms",
    "Never name another business, or say whether it has claimed",
    "Never mention commissions, tiers, vesting, or how you're paid",
    "Never promise a payout date or a charge date",
    "Never talk down a creator or another platform by name",
    "Never invent a creator, a follower count, or a local number that isn't on the card in front of you",
    "Never tell a business what your research says about them — it guides the visit, it is never spoken",
  ],
  holdingLine: "That's above what I can say yes to — and I won't guess at it. That's Jeff's call, he's the founder. I'll put it to him today and come back to you with his actual answer, not my version of it.",
  escalationReasons: ["Wants a discount or free months", "Partner, sponsorship, or media talk", "Chain or multi-location deal", "Wants to invest", "Complaint about Magpie", "Press", "Other"],
};

// Build -157 practice set: Phase A's doorstep scenarios, each
// answered with the LIVE kit's own words (never a second copy of
// the approved text — if the kit changes, practice changes).
function practiceAnswer157(kit, n) {
  const k = kit || KIT;
  const obj = (key) => { const o = k.objections.find((x) => x.key === key); return o ? o.a : null; };
  switch (Number(n)) {
    case 1: return k.priceAnswers[0].text;
    case 2: return obj("Asked when it launches");
    case 3: return obj("Tried influencers before");
    case 4: return obj("No time");
    case 5: return obj("Worried about no-shows");
    case 6: return obj("Wants to know who else is on it");
    case 7: return k.closing[0].text;
    case 8: return k.holdingLine;
    default: return null;
  }
}
function practiceFor157(kit) {
  return ENRICH157 && Array.isArray(ENRICH157.practice)
    ? ENRICH157.practice.map((p) => ({ ...p, answer: practiceAnswer157(kit, p.n) }))
    : [];
}
const PRACTICE157 = practiceFor157(KIT);

// Build -161: Jeff's own Seller Kits. Tony's KIT above stays
// byte-for-byte his (Build -157 pins its words). Jeff sells as
// the founder, in every city his seat holds; his kits clone the
// approved structure and swap the name/city lines only — same
// canon, same order, same do-not-say list. His print kit is
// empty: the printed cards carry Tony's name and code, and Jeff
// has none of his own yet — the Kit screen simply shows no
// print section rather than somebody else's cards.
const jeffKitCache161 = new Map();
function jeffKit161(marketName) {
  const M = marketName || "Hampton Roads";
  if (jeffKitCache161.has(M)) return jeffKitCache161.get(M);
  const k = JSON.parse(JSON.stringify(KIT));
  const swap = (s) => String(s || "").split("Hampton Roads").join(M);
  k.openers[0] = { title: "30-second opener", text: `Hey, I'm Jeff — I run Magpie. Magpie is local influencer marketing: real creators right here in ${M}, whose followers actually live here. We're putting together the founding creator list now, and when we open, local shops will use those creators to get local followers in the door. Shops like yours are claiming founding spots before we open. Can I show you the creators for two minutes? That's it.` };
  k.openers = k.openers.map((o, i) => (i === 0 ? o : { ...o, text: swap(o.text) }));
  k.objections = k.objections.map((o) => ({ ...o, a: swap(o.a) }));
  k.twoMinute = { title: k.twoMinute.title, paras: (k.twoMinute.paras || []).map((p) => swap(p)) };
  k.faq = (k.faq || []).map((f) => {
    if (/behind Magpie/.test(f.q)) return { q: f.q, a: `Magpie is built by Jeff Rimmer — that's me. I've spent two decades in local media and startups, and most recently I've been leading marketing for large brands and Fortune 100 companies, including influencer marketing at scale. I'm the one who looks after ${M} founding shops day to day.` };
    if (f.q === "What does it cost?") return { q: f.q, a: String(f.a || "").split("ask Tony").join("ask me") };
    return { ...f, a: swap(f.a) };
  });
  k.printKit = [];
  k.holdingLine = "That's my call to make — and I won't guess at it standing here. Let me check it properly and come back to you with an actual answer, not my first instinct.";
  jeffKitCache161.set(M, k);
  return k;
}
// Build -483 (audit walk A5): the base KIT is written in Tony's
// first person because Tony was the only field rep. Any other
// rep reads their OWN name in the opener and every other
// first-person line — never Tony's. The swap is name-only (the
// approved words otherwise stand), the third-person "Who's
// behind Magpie?" answer is rewritten pronoun-safe, and the
// print kit is dropped: the printed cards carry Tony's name
// and code, and another rep gets no print section rather than
// somebody else's cards (the rule Jeff's kits already follow).
const repKitNamedCache483 = new Map();
function repNamedKit483(baseKit, seat, repName) {
  const full = String(repName || "").trim();
  const first = full.split(/\s+/)[0] || "";
  if (!first || first === "Tony") return baseKit;
  const key = `${(seat && seat.repCode) || ""}|${full}|${(seat && seat.marketName) || ""}`;
  if (repKitNamedCache483.has(key)) return repKitNamedCache483.get(key);
  const swap = (s) => {
    if (typeof s !== "string") return s;
    let out = s.split("Tony Johnson").join(full);
    out = out.split("and he'll show you").join("and they'll show you");
    out = out.replace(/\bTony\b/g, first);
    return out;
  };
  const walk = (v) => {
    if (typeof v === "string") return swap(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") { const o = {}; for (const k2 of Object.keys(v)) o[k2] = walk(v[k2]); return o; }
    return v;
  };
  const out = walk(JSON.parse(JSON.stringify(baseKit)));
  out.faq = (out.faq || []).map((f) => {
    if (/behind Magpie/.test(f.q)) return { q: f.q, a: `Magpie is built by Jeff Rimmer, a founder who's spent two decades in local media and startups. ${first} is local — the neighbor who'll hand you this card, and the person who looks after ${(seat && seat.marketName) || "local"} founding shops day to day.` };
    return f;
  });
  out.printKit = [];
  repKitNamedCache483.set(key, out);
  return out;
}

function kitFor(seat, repName) {
  if (seat && seat.hqSeat) return jeffKit161(seat.marketName);
  // Build -188 (PL-06): a rep's kit follows the seat's SELECTED
  // market, the way Jeff's always did. Tony's KIT above is his
  // Hampton Roads original and stays byte-for-byte for his home
  // market (Build -157 pins its words); any other market gets a
  // clone with the market swapped and Tony's voice kept. The
  // print pieces are Hampton Roads print runs (his name, his
  // code, Hampton Roads words baked into the PDFs), so a
  // non-home market shows no print section rather than another
  // market's cards — the same rule Jeff's kits follow.
  const base483 = seat && seat.marketName && seat.marketName !== "Hampton Roads" ? repKit188(seat.marketName) : KIT;
  // Build -483 (audit walk A5): a rep who is not Tony reads the
  // kit in their own name. Tony's own seat (HR-TONY) keeps the
  // pinned original above, word for word.
  if (seat && seat.repCode !== "HR-TONY" && repName) return repNamedKit483(base483, seat, repName);
  return base483;
}
const repKitCache188 = new Map();
function repKit188(marketName) {
  const M = marketName;
  if (repKitCache188.has(M)) return repKitCache188.get(M);
  const k = JSON.parse(JSON.stringify(KIT));
  const swap = (v) => {
    if (typeof v === "string") return v.split("Hampton Roads").join(M);
    if (Array.isArray(v)) return v.map(swap);
    if (v && typeof v === "object") { const o = {}; for (const key of Object.keys(v)) o[key] = swap(v[key]); return o; }
    return v;
  };
  const out = swap(k);
  out.printKit = [];
  repKitCache188.set(M, out);
  return out;
}

// ---------------- Show Mode bench ----------------

const LEAD_CAT_TO_CREATOR_CATS = {
  "Restaurants & Dining": ["Food & Drink"],
  "Bars & Nightlife": ["Nightlife", "Food & Drink"],
  "Health & Aesthetics": ["Health & Wellness", "Fitness & Wellness"],
  "Beauty & Grooming": ["Beauty & Grooming"],
  "Experiences & Attractions": ["Attractions & Events", "Lifestyle"],
  "Retail & Boutiques": ["Retail & Shopping", "Lifestyle"],
};

function reachLine(pct) {
  if (pct == null || !Number.isFinite(Number(pct))) return null;
  const tenths = Math.round(Number(pct) / 10);
  if (tenths >= 10) return "10 out of 10 of their followers live here";
  if (tenths <= 0) return "Fewer than 1 in 10 of their followers live here";
  return `${tenths} out of 10 of their followers live here`;
}

async function showBench(marketId, leadCategory, leadArea, marketName) {
  const creators = deps.marketCreators ? await deps.marketCreators(marketId) : { bench: [] };
  const bench = creators.bench || [];
  const want = LEAD_CAT_TO_CREATOR_CATS[leadCategory] || [];
  const matched = [], rest = [];
  for (const c of bench) {
    const cats = c.categories || [];
    if (want.some((w) => cats.includes(w))) matched.push(c); else rest.push(c);
  }
  const byPct = (a, b) => (Number(b.localPct) || 0) - (Number(a.localPct) || 0);
  matched.sort(byPct); rest.sort(byPct);
  const tagged = [...matched.slice(0, 4).map((c) => ({ c, inCategory: true })), ...rest.slice(0, Math.max(0, 6 - Math.min(4, matched.length))).map((c) => ({ c, inCategory: false }))].slice(0, 6);
  // Build -156 (honest subset): area framing ONLY from stored
  // facts — a bench creator whose own stored area equals the
  // business's neighborhood, or whose stored city equals the
  // business's city, is "based in" that area. No stored match,
  // no framing: the screen stays exactly as Build -155 shipped,
  // and no distance or proximity is ever claimed.
  const leadNb = String((leadArea && leadArea.neighborhood) || "").trim().toLowerCase();
  const leadCity = String((leadArea && leadArea.city) || "").trim().toLowerCase();
  const areaOf = (c) => {
    const a = String(c.area || "").trim().toLowerCase();
    const city = String(c.city || "").trim().toLowerCase();
    if (leadNb && a && a === leadNb) return String((leadArea && leadArea.neighborhood) || "").trim();
    if (leadCity && city && city === leadCity) return String((leadArea && leadArea.city) || "").trim();
    if (leadNb && city && city === leadNb) return String((leadArea && leadArea.neighborhood) || "").trim();
    return null;
  };
  const cards = tagged.map(({ c, inCategory }) => ({
    firstName: c.firstName || c.name || "",
    name: c.name || "",
    handle: c.handle || "",
    categoryLine: c.community ? `A ${marketName || "Hampton Roads"} ${String((c.categories || [])[0] || "local").toLowerCase()} community` : ((c.categories || [])[0] || "Local creator"),
    reachLine: reachLine(c.localPct),
    reachPct: c.localPct == null ? null : Math.round(Number(c.localPct)),
    neighborCount: typeof c.neighborCount === "number" ? c.neighborCount : null,
    neighborExtrapolated: !!c.neighborExtrapolated,
    photoUrl: c.photoUrl || null,
    inCategory,
    alsoLine: !inCategory && matched.length > 0,
    areaLine: areaOf(c) ? `Based in ${areaOf(c)}` : null,
  }));
  const inArea = cards.filter((c) => c.areaLine && typeof c.neighborCount === "number" && c.neighborCount > 0);
  let areaFraming = null;
  if (inArea.length) {
    const label = inArea[0].areaLine.replace(/^Based in /, "");
    const combined = inArea.reduce((s, c) => s + c.neighborCount, 0);
    if (combined > 0) {
      areaFraming = {
        label,
        count: inArea.length,
        combinedNeighbors: combined,
        anyExtrapolated: inArea.some((c) => c.neighborExtrapolated),
        names: inArea.map((c) => c.firstName || c.name),
      };
    }
  }
  return { cards, areaFraming };
}

// ---------------- Build -167: loader status + stable-fact resolution ----------------
// Why this exists (the -155..-164 production failure): the -155
// seed resolved Tony's account through ONE assumed fact — an
// email index for tjohnson23462@gmail.com, the address Jeff named
// for the seat. Tony's real production account was created under
// tony@langstondigital.com (@tonyjohnson374); no account ever
// existed under the gmail address, so the seed "waited" forever.
// Every later loader (enrich -157, destination load, Jeff's -161
// seat) hard-gates on the seed's done flag, so the whole chain
// never fired — and every bail was silent by design (best-effort
// preamble catches, a waiting note written into a flag record no
// surface reads). Two rules from here on:
//   1. Loaders resolve people by STABLE facts — a small ordered
//      set of the person's real identifiers (their account
//      emails of record + their handle), never one assumed key.
//   2. Every loader records its state (done / waiting / error,
//      with the reason and the counts it produced) in
//      config:bdevLoaderStatus on every exit, and the state is
//      surfaced on the HQ overview + GET /api/verify/counts, so
//      a stalled loader is visible the day it stalls.

const LOADER_STATUS_KEY = "config:bdevLoaderStatus";
const loaderStatusMemo = {};
async function noteLoaderStatus(name, patch) {
  const sig = JSON.stringify(patch);
  if (loaderStatusMemo[name] === sig) return; // unchanged state: no write (loaders run on the request path)
  loaderStatusMemo[name] = sig;
  try {
    const rec = (await store().get(LOADER_STATUS_KEY)) || {};
    rec[name] = { ...patch, at: nowIso() };
    rec.updatedAt = nowIso();
    await store().set(LOADER_STATUS_KEY, rec);
  } catch (e) { /* the status write must never kill the loader it describes */ }
}
async function loaderStatusRecord() {
  try { return (await store().get(LOADER_STATUS_KEY)) || {}; } catch (e) { return {}; }
}

// The health surface: live counts through the same store reads
// the UI uses, plus the recorded loader states.
async function bdevHealth() {
  const seats = (await listPrefix170("bdevrep:")).filter((v) => v && v.active);
  const leads = await allLeads();
  const leadsByMarket = {};
  for (const l of leads) leadsByMarket[l.marketId] = (leadsByMarket[l.marketId] || 0) + 1;
  const bgw = await getLead("bgw-williamsburg-dest");
  // Build -169: per-seat book counts, so the checker surface
  // shows each rep's book directly (Jeff's Hampton Roads count
  // after the cleanup, and how many Busch Gardens records sit
  // in it) instead of market totals alone.
  // Shared books (2026-11-12): a shared lead counts in EVERY
  // sharing seat's book — the book is the team's one record
  // set, so Jeff's and Tony's counts both include it.
  const books = {};
  for (const l of leads) {
    for (const s of seats) {
      if (!leadInSeatBook(l, s)) continue;
      books[s.repCode] = books[s.repCode] || {};
      books[s.repCode][l.marketId] = (books[s.repCode][l.marketId] || 0) + 1;
    }
  }
  const hq = seats.find((s) => s.repCode === "HQ-JEFF");
  const bgwInJeffBook = hq ? leads.filter((l) => leadInSeatBook(l, hq) && l.marketId === "hampton-roads" && normName(l.name) === "busch gardens williamsburg").length : null;
  return {
    seats: seats.length,
    seatCodes: seats.map((s) => s.repCode).sort(),
    leadsTotal: leads.length,
    leadsByMarket,
    books,
    bgwInJeffBook,
    bgwPresent: !!bgw,
    loaderStatus: await loaderStatusRecord(),
  };
}

// Resolve an account by stable facts: each email index in order,
// then (for creators) a handle match. Returns { user, via } or
// null. The order encodes intent — Jeff's designated address
// first, the person's other identifiers as fallbacks — and the
// caller records `via` so the resolution is auditable.
async function findAccountStable({ emails, handle }) {
  for (const em of emails || []) {
    const idx = await store().get(`email:${em}`);
    if (idx && idx.userId) {
      const u = await store().get(`user:${idx.userId}`);
      if (u) return { user: u, via: `email:${em}` };
    }
  }
  if (handle && deps.allUsers) {
    const users = await deps.allUsers();
    const u = (users || []).find((x) => x && x.role === "creator" && x.creator && normIg(x.creator.handle) === normIg(handle));
    if (u) return { user: u, via: `handle:@${normIg(handle)}` };
  }
  return null;
}

// In-flight memo: the router's preamble can invoke the same
// loader from several parallel jobs; concurrent calls share one
// run instead of racing the claimed-flag discipline. A throw is
// recorded in the loader status before it propagates (the
// preamble still swallows it — the status record is what makes
// the failure visible afterwards).
function singleFlight(fn, memo, statusName) {
  return async function (...args) {
    if (memo.current) return memo.current;
    memo.current = (async () => {
      try { return await fn(...args); }
      catch (e) {
        if (statusName) await noteLoaderStatus(statusName, { state: "error", detail: String((e && e.message) || e).slice(0, 240) });
        throw e;
      } finally { memo.current = null; }
    })();
    return memo.current;
  };
}

// ---------------- one-time seed: Tony's seat + the HR book ----------------

const SEED_FLAG = "config:bdevSeed155";
let seedDone = false;
let seedWaitingLogged = false;
// Build -167: Tony's stable identifiers, in resolution order —
// Jeff's designated seat address first, then the email his real
// production account was created under, then his creator handle.
// The -155 loader tried ONLY the first; that account never
// existed, so the seed (and everything chained on it) never ran.
const TONY_EMAILS = ["tjohnson23462@gmail.com", "tony@langstondigital.com"];
const TONY_HANDLE = "tonyjohnson374";
const seedFlight167 = {};
const maybeSeedBizdev = singleFlight(async function () {
  if (seedDone) return true;
  const flag = await store().get(SEED_FLAG);
  if (flag && flag.done) {
    seedDone = true;
    await noteLoaderStatus("seed155", { state: "done", detail: "seed flag done", resolvedVia: flag.resolvedVia || null, seatUserId: flag.seatUserId || null, leadsCreated: flag.leadsCreated != null ? flag.leadsCreated : null });
    return true;
  }
  const found = await findAccountStable({ emails: TONY_EMAILS, handle: TONY_HANDLE });
  if (!found) {
    // Write the waiting note ONCE per process — a store write on
    // every request would invalidate the suggestions memo forever.
    if (!seedWaitingLogged) {
      seedWaitingLogged = true;
      await store().set(SEED_FLAG, { claimedAt: nowIso(), done: false, waitingFor: "Tony Johnson account (tjohnson23462@gmail.com / tony@langstondigital.com / @tonyjohnson374)" });
    }
    await noteLoaderStatus("seed155", { state: "waiting", detail: "no account found for Tony Johnson under tjohnson23462@gmail.com, tony@langstondigital.com, or @tonyjohnson374" });
    return false; // retry on a later request until the account exists
  }
  const user = found.user;
  await store().set(SEED_FLAG, { claimedAt: nowIso(), done: false, running: true, resolvedVia: found.via });
  let seat = await seatOf(user);
  if (!seat) {
    seat = await assignSeat({ userId: user.id, marketId: "hampton-roads", marketName: "Hampton Roads", repCode: "HR-TONY", seatState: "probation" });
    await stampUserSeat(user, seat);
  }
  const seed = require("./bizdev-seed-hr.json");
  const existing = await leadsOfMarket("hampton-roads");
  const have = new Set(existing.map((l) => normName(l.name)));
  let created = 0;
  for (const s of seed) {
    if (have.has(normName(s.name))) continue;
    const lead = {
      id: uuid(), marketId: "hampton-roads", marketName: "Hampton Roads", locationId: uuid(),
      assignedRepId: seat.userId, source: "HQ-loaded", championName: null,
      name: s.name, shortName: s.shortName || null, category: s.category, subType: s.subType || "",
      neighborhood: s.neighborhood, city: s.city, address: s.address || null, website: s.website || null,
      dmName: s.dmName || null, dmRole: s.dmRole || null, dmRoleLabel: s.dmRoleLabel || null,
      secondContact: s.secondContact || null, usuallyHere: null,
      phone1: s.phone1 || null, phone1Verify: !!s.phone1Verify, phone1Note: s.phone1Note || null,
      phone2: s.phone2 || null, phone2Verify: !!s.phone2Verify, phone2Note: s.phone2Note || null,
      email: s.email || null, instagram: s.instagram || null,
      hqTier: s.hqTier || "B",
      flags: { doNotContact: false, jeffHandles: false, chain: !!s.chain },
      stage: "Not visited yet",
      stageHistory: [{ stage: "Not visited yet", at: nowIso(), by: "HQ seed" }],
      founding: { status: "Not claimed", claimedAt: null, claimedVia: null, confirmedAt: null, planInterest: null },
      attribution: { repCode: "HR-TONY", firstTouchAt: null, source: "HQ-loaded" },
      nextAction: { type: "Visit", date: null, what: "First visit" },
      lastTouch: null, pendingApproval: false, hqDecision: null,
      createdAt: nowIso(), updatedAt: nowIso(),
    };
    lead.masterId = lead.id;
    await store().set(`bdevlead:${lead.id}`, lead);
    created += 1;
  }
  const dncSeed = await dncRecords();
  void dncSeed;
  await store().set(SEED_FLAG, { claimedAt: nowIso(), done: true, seatUserId: seat.userId, leadsCreated: created, resolvedVia: found.via, at: nowIso() });
  seedDone = true;
  await noteLoaderStatus("seed155", { state: "done", detail: "seat + HR book loaded", resolvedVia: found.via, seatUserId: seat.userId, leadsCreated: created });
  await logEvent({ type: "bdev_seed_155", actorId: null, actorRole: "system", subjectId: seat.userId, market: "Hampton Roads", data: { leadsCreated: created, repCode: "HR-TONY", resolvedVia: found.via } });
  return true;
}, seedFlight167, "seed155");

// ---------------- Build -157 Phase B: enrichment loader ----------------
// One-time merge of the Phase A pack into the seeded HR book,
// mirroring maybeSeedBizdev's claimed-flag guard. Merges ONLY the
// fields present per lead; stage / stageHistory / logs / founding
// and the contact flags are never touched (the one exception is
// the phone-verify rule: an enrichment phone1Verify/phone2Verify
// of true raises the lead's Verify Before Use flag). Research and
// evidence notes collect into lead.hqResearch — internal-only,
// never on a rep payload.
const ENRICH_FLAG = "config:bdevEnrich157";
let enrich157Done = false;
const enrichFlight167 = {};
const maybeEnrich157 = singleFlight(async function () {
  if (enrich157Done) return true;
  const flag = await store().get(ENRICH_FLAG);
  if (flag && flag.done) {
    enrich157Done = true;
    await noteLoaderStatus("enrich157", { state: "done", detail: "enrich flag done", leadsUpdated: flag.leadsUpdated != null ? flag.leadsUpdated : null, prewarmStored: flag.prewarmStored != null ? flag.prewarmStored : null });
    return true;
  }
  await maybeSeedBizdev(); // Build -167: chain the seed so one request converges the whole ladder
  const seedFlag = await store().get(SEED_FLAG);
  if (!seedFlag || !seedFlag.done) { await noteLoaderStatus("enrich157", { state: "waiting", detail: "the -155 seed has not landed yet" }); return false; }
  if (!ENRICH157 || !Array.isArray(ENRICH157.leads)) { await noteLoaderStatus("enrich157", { state: "error", detail: "enrichment pack missing or unreadable" }); return false; }
  const leads = await leadsOfMarket("hampton-roads");
  const byName = new Map();
  for (const l of leads) { const k = normName(l.name); if (!byName.has(k)) byName.set(k, l); }
  let leadsUpdated = 0;
  for (const entry of ENRICH157.leads) {
    const lead = byName.get(normName(entry.matchName));
    if (!lead) continue;
    const e = entry.enrichment || {};
    for (const f of ["email", "instagram", "address", "phone1", "phone2", "dmName", "dmRole", "dmRoleLabel"]) {
      if (typeof e[f] === "string" && e[f].length) lead[f] = e[f];
    }
    if (e.secondContact && typeof e.secondContact === "object") lead.secondContact = e.secondContact;
    if (e.phone1Verify === true) lead.phone1Verify = true;
    if (e.phone2Verify === true) lead.phone2Verify = true;
    if (e.phone1Note !== undefined) lead.phone1Note = e.phone1Note;
    if (e.phone2Note !== undefined) lead.phone2Note = e.phone2Note;
    const research = {};
    for (const k of ["note", "emailEvidence", "emailNote", "instagramSource", "instagramNote", "emailVerify"]) {
      if (e[k] !== undefined) research[k] = e[k];
    }
    if (Object.keys(research).length) lead.hqResearch = { ...(lead.hqResearch || {}), ...research };
    if (entry.playbook) lead.playbook = entry.playbook;
    await saveLead(lead);
    leadsUpdated += 1;
  }
  // Pre-warm drafts are Jeff's lane only — stored for HQ, never
  // sent by the app and never on a rep payload.
  let prewarmStored = 0;
  for (const pw of ENRICH157.prewarmDrafts || []) {
    const lead = byName.get(normName(pw.business));
    if (!lead) continue;
    await store().set(`bdevprewarm:${lead.id}`, { leadId: lead.id, business: pw.business, toName: pw.toName, draft: pw.draft, createdAt: nowIso() });
    prewarmStored += 1;
  }
  const at = nowIso();
  await store().set(ENRICH_FLAG, { done: true, at, leadsUpdated, prewarmStored });
  enrich157Done = true;
  await noteLoaderStatus("enrich157", { state: "done", detail: "playbooks + pre-warm merged into the HR book", leadsUpdated, prewarmStored });
  await logEvent({ type: "bdev_enrich_157", actorId: null, actorRole: "system", subjectId: null, market: "Hampton Roads", data: { leadsUpdated, prewarmStored } });
  return true;
}, enrichFlight167, "enrich157");

// ---------------- HQ load 2026-11-09: destination targets ----------------
// One-time, claimed-flag-guarded load of the destination pack
// (bizdev-load-dest-2026-11-09.json — Busch Gardens Williamsburg,
// Jeff's order 2026-11-09: "Add it to his target") into Tony's HR
// book, mirroring maybeSeedBizdev's record shape exactly. Creates
// ONLY leads whose normalized names are not already in the market,
// and each pack entry carries a fixed id, so a re-run can never
// duplicate. Existing leads are never read for update here — stage,
// logs, founding and flags of the working book stay untouched.
// Waits for the -155 seed (the seat + book must exist first).
const DEST_LOAD_FLAG = "config:bdevLoadDest20261109";
let destLoadDone = false;
const destFlight167 = {};
const maybeLoadDest20261109 = singleFlight(async function () {
  if (destLoadDone) return true;
  const flag = await store().get(DEST_LOAD_FLAG);
  if (flag && flag.done) {
    destLoadDone = true;
    await noteLoaderStatus("destLoad20261109", { state: "done", detail: "destination flag done", leadsCreated: flag.leadsCreated != null ? flag.leadsCreated : null });
    return true;
  }
  await maybeSeedBizdev(); // Build -167: chain the seed (see maybeEnrich157)
  const seedFlag = await store().get(SEED_FLAG);
  if (!seedFlag || !seedFlag.done) { await noteLoaderStatus("destLoad20261109", { state: "waiting", detail: "the -155 seed has not landed yet" }); return false; }
  if (!DEST2026 || !Array.isArray(DEST2026.leads)) { await noteLoaderStatus("destLoad20261109", { state: "error", detail: "destination pack missing or unreadable" }); return false; }
  const seats = (await store().list("bdevrep:")).map((r) => r.value).filter((v) => v && v.active && v.repCode === (DEST2026.repCode || "HR-TONY"));
  const seat = seats[0];
  if (!seat) { await noteLoaderStatus("destLoad20261109", { state: "waiting", detail: `no active seat with rep code ${DEST2026.repCode || "HR-TONY"}` }); return false; }
  await store().set(DEST_LOAD_FLAG, { claimedAt: nowIso(), done: false, running: true });
  const existing = await leadsOfMarket("hampton-roads");
  const have = new Set(existing.map((l) => normName(l.name)));
  let created = 0;
  for (const s of DEST2026.leads) {
    if (!s.id || have.has(normName(s.name))) continue;
    const lead = {
      id: s.id, marketId: "hampton-roads", marketName: "Hampton Roads", locationId: uuid(),
      assignedRepId: seat.userId, source: "HQ-loaded", championName: null,
      name: s.name, shortName: s.shortName || null, category: s.category, subType: s.subType || "",
      neighborhood: s.neighborhood, city: s.city, address: s.address || null, website: s.website || null,
      dmName: s.dmName || null, dmRole: s.dmRole || null, dmRoleLabel: s.dmRoleLabel || null,
      secondContact: s.secondContact || null, usuallyHere: null,
      phone1: s.phone1 || null, phone1Verify: !!s.phone1Verify, phone1Note: s.phone1Note || null,
      phone2: s.phone2 || null, phone2Verify: !!s.phone2Verify, phone2Note: s.phone2Note || null,
      email: s.email || null, instagram: s.instagram || null,
      hqTier: s.hqTier || "B",
      flags: { doNotContact: false, jeffHandles: false, chain: !!s.chain },
      deskLead: !!s.deskLead,
      stage: "Not visited yet",
      stageHistory: [{ stage: "Not visited yet", at: nowIso(), by: "HQ load (destination)" }],
      founding: { status: "Not claimed", claimedAt: null, claimedVia: null, confirmedAt: null, planInterest: null },
      attribution: { repCode: seat.repCode || "HR-TONY", firstTouchAt: null, source: "HQ-loaded" },
      nextAction: s.nextAction || { type: "Email", date: null, what: "First touch" },
      lastTouch: null, pendingApproval: false, hqDecision: null,
      playbook: s.playbook || null,
      hqResearch: s.research || null,
      createdAt: nowIso(), updatedAt: nowIso(),
    };
    lead.masterId = lead.id;
    await store().set(`bdevlead:${lead.id}`, lead);
    created += 1;
  }
  await store().set(DEST_LOAD_FLAG, { claimedAt: nowIso(), done: true, at: nowIso(), leadsCreated: created });
  destLoadDone = true;
  await noteLoaderStatus("destLoad20261109", { state: "done", detail: "destination leads loaded into the HR book", leadsCreated: created });
  await logEvent({ type: "bdev_load_dest_20261109", actorId: null, actorRole: "system", subjectId: seat.userId, market: "Hampton Roads", data: { leadsCreated: created, repCode: seat.repCode || "HR-TONY" } });
  return true;
}, destFlight167, "destLoad20261109");

// ---------------- Build -157: queue, trips, alarms, scoreboard ----------------

async function benchCreators157(marketId) {
  const creators = deps.marketCreators ? await deps.marketCreators(marketId) : { bench: [] };
  return creators.bench || [];
}

// The creators a rep can honestly show this business: the bench
// filtered to the creator categories this lead's category maps
// to (same map Show Mode uses).
function creatorsToShow(lead, bench) {
  const want = LEAD_CAT_TO_CREATOR_CATS[lead.category] || [];
  return (bench || []).filter((c) => (c.categories || []).some((cat) => want.includes(cat)));
}

const QUEUE_CLOSED_STAGES = ["Said no", "Not a fit", "Founding spot claimed"];
function queueCandidates(leads) {
  return (leads || []).filter((l) => {
    if (QUEUE_CLOSED_STAGES.includes(l.stage)) return false;
    const st = statusOf(l);
    if (st === "Declined" || st === "Closed") return false;
    if (l.flags && (l.flags.doNotContact || l.flags.jeffHandles)) return false;
    return true;
  });
}

function queueScore157(lead, bench, today) {
  let score = 0;
  const why = [];
  if (lead.source === "Champion intro" || lead.warmIntro) { score += 100; why.push("Warm intro — these go first"); }
  const overdue = !!(lead.nextAction && lead.nextAction.date && lead.nextAction.date < today);
  if (overdue) { score += 40; why.push("Their follow-up is late"); }
  if (lead.dmName) { score += 25; }
  if (lead.phone1 || lead.phone2 || lead.email || lead.instagram) { score += 15; }
  if (creatorsToShow(lead, bench).length) { score += 15; why.push("Creators to show them"); }
  if (lead.hqTier === "A") { score += 12; why.push("Top of Jeff's list"); }
  else if (lead.hqTier === "B") { score += 6; }
  if (lead.stage === "Not visited yet") { score += 4; }
  return { score, why: why.join(", ") };
}

function buildQueue157(leads, bench) {
  const today = todayStr();
  const scored = queueCandidates(leads).map((l) => {
    const s = queueScore157(l, bench, today);
    return { lead: l, score: s.score, why: s.why };
  });
  scored.sort((a, b) => b.score - a.score || String(a.lead.name).localeCompare(String(b.lead.name)));
  return scored.map((it, i) => ({
    lead: repLeadPayload(it.lead),
    label: i <= 2 ? "Start here" : i <= 9 ? "Next up" : "Later",
    why: it.why,
  }));
}

const WORKING_STAGES157 = ["Not visited yet", "Visited — owner not in", "Talked — needs to think", "Talked — wants a follow-up"];
function buildTrips157(leads, bench) {
  const today = todayStr();
  const cand = queueCandidates(leads);
  const candIds = new Set(cand.map((l) => l.id));
  const extra = (leads || []).filter((l) => !candIds.has(l.id)
    && l.nextAction && l.nextAction.date && l.nextAction.date <= today
    && WORKING_STAGES157.includes(l.stage));
  const actionable = [...cand, ...extra];
  const byZone = new Map();
  for (const l of actionable) {
    const z = l.neighborhood || "Other area";
    if (!byZone.has(z)) byZone.set(z, []);
    byZone.get(z).push(l);
  }
  const groups = [...byZone.entries()].map(([zone, items]) => {
    const scored = items.map((l) => ({ l, s: queueScore157(l, bench, today).score }))
      .sort((a, b) => b.s - a.s || String(a.l.name).localeCompare(String(b.l.name)));
    const first = scored[0].l;
    return {
      zone,
      city: first.city || "",
      count: items.length,
      dueCount: items.filter((l) => l.nextAction && l.nextAction.date && l.nextAction.date <= today).length,
      warmCount: items.filter((l) => l.source === "Champion intro" || l.warmIntro).length,
      first: repLeadPayload(first),
      leads: scored.map((x) => repLeadPayload(x.l)),
    };
  });
  groups.sort((a, b) => b.dueCount - a.dueCount || b.warmCount - a.warmCount || b.count - a.count
    || zoneRank(a.zone) - zoneRank(b.zone) || a.zone.localeCompare(b.zone));
  return groups;
}

function alarmsFor157(leads) {
  const today = todayStr();
  return (leads || [])
    .filter((l) => l.nextAction && l.nextAction.date && l.nextAction.date < today
      && !QUEUE_CLOSED_STAGES.includes(l.stage)
      && !(l.flags && (l.flags.doNotContact || l.flags.jeffHandles)))
    .sort((a, b) => String(a.nextAction.date).localeCompare(String(b.nextAction.date)))
    .slice(0, 5)
    .map((l) => {
      const date = l.nextAction.date;
      const late = daysLateWords(date);
      return {
        leadId: l.id, name: l.name, dueDate: date, late,
        line: `${l.name} is still waiting — the follow-up was due ${date} (${late}). A quick call or visit keeps it warm.`,
      };
    });
}

// The last completed Mon–Sun week (UTC), as date strings.
function weekWindow(now) {
  const d = now ? new Date(now) : new Date();
  const base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const dow = new Date(base).getUTCDay();
  const thisMonday = base - ((dow + 6) % 7) * 86400000;
  return {
    monday: new Date(thisMonday - 7 * 86400000).toISOString().slice(0, 10),
    sunday: new Date(thisMonday - 86400000).toISOString().slice(0, 10),
  };
}

const SCOREBOARD_FOLLOWUP_OUTCOMES = ["Very interested — set a follow-up", "Talked — needs to think", "Talked to staff — need the owner"];
function scoreKey161(seat, monday) { return `bdevscore:${seat.userId}:${seat.marketId}:${monday}`; }
async function computeScoreboard(seat, now) {
  const nowDate = now ? new Date(now) : new Date();
  const { monday, sunday } = weekWindow(nowDate);
  const key = scoreKey161(seat, monday);
  const existing = await store().get(key);
  if (existing) return existing;
  const inWindow = (iso) => { const d = String(iso || "").slice(0, 10); return d >= monday && d <= sunday; };
  const logs = (await store().list("bdevlog:")).map((r) => r.value)
    .filter((v) => v && v.repId === seat.userId && v.outcome && inWindow(v.visitAt || v.createdAt));
  const visits = logs.length;
  const followUpsSet = logs.filter((v) => SCOREBOARD_FOLLOWUP_OUTCOMES.includes(v.outcome)).length;
  // Shared books (2026-11-12): the scoreboard reads the seat's
  // whole book — for the shared markets that is the team's one
  // record set, so the claims line is a BOOK line (the visits
  // line above stays personal: it counts this rep's own logs).
  const leads = (await leadsOfMarket(seat.marketId)).filter((l) => leadInSeatBook(l, seat));
  const claims = leads.filter((l) => l.founding && l.founding.claimedAt && inWindow(l.founding.claimedAt)).length;
  const today = nowDate.toISOString().slice(0, 10);
  const overdueNow = leads.filter((l) => l.nextAction && l.nextAction.date && l.nextAction.date < today
    && !QUEUE_CLOSED_STAGES.includes(l.stage)).length;
  const objCounts = {};
  for (const v of logs) for (const o of v.objections || []) objCounts[o] = (objCounts[o] || 0) + 1;
  let topObjection = null, topN = 0;
  for (const [o, n] of Object.entries(objCounts)) { if (n > topN) { topN = n; topObjection = o; } }
  const lines = [];
  if (!visits && !claims && !topObjection && !overdueNow) {
    lines.push("A quiet week — the book is still there, in order, whenever you've got time.");
  } else {
    lines.push(`Last week: ${visits} visit${visits === 1 ? "" : "s"} logged, ${claims} founding spot${claims === 1 ? "" : "s"} claimed.`);
    if (topObjection) lines.push(`The pushback heard most: ${topObjection}.`);
    if (overdueNow) lines.push(overdueNow === 1 ? "1 follow-up is overdue right now." : `${overdueNow} follow-ups are overdue right now.`);
  }
  const rec = {
    id: uuid(), repId: seat.userId, marketId: seat.marketId, weekOf: monday,
    createdAt: nowDate.toISOString(),
    stats: { visits, claims, followUpsSet, overdueNow, topObjection },
    lines,
  };
  await store().set(key, rec);
  return rec;
}

async function latestScoreboard157(repId, marketId) {
  const rows = (await listPrefix170("bdevscore:"))
    .filter((v) => v && v.repId === repId && (!marketId || !v.marketId || v.marketId === marketId))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const latest = rows[0] || null;
  if (!latest) return null;
  const age = Date.now() - Date.parse(latest.createdAt);
  return Number.isFinite(age) && age <= 8 * 86400000 ? latest : null;
}

// ---------------- Build -161: Jeff's own seller seat + Nashville ----------------
// Jeff sells too — as an extension of his admin login, never a
// second account. One-time loader in the seed/enrich pattern;
// every step is idempotent, so a deploy re-run converges instead
// of duplicating:
//   1. The super admin (Jeff) gets a real rep seat: HQ-JEFF,
//      active, flagged hqSeat (no commission liability accrues on
//      it — see liability()), holding two markets: Hampton Roads
//      + Nashville.
//   2. Hampton Roads: Jeff's book is his OWN working copy of each
//      HR lead — same intel, playbook and research, fresh working
//      state. Tony's records are never touched; copies link back
//      via masterId (the master lead's id), so a lead HQ adds to
//      Tony's book later still reaches Jeff's book on a re-run.
//   3. Nashville: the 57 stored business targets load as Jeff's
//      Nashville book with their -157-pattern playbooks.
const JEFF_SEAT_FLAG = "config:bdevJeffSeat161";
let jeffSeatDone161 = false;
const jeffFlight167 = {};
const maybeLoadJeffSeat161 = singleFlight(async function () {
  if (jeffSeatDone161) return true;
  await maybeSeedBizdev(); // Build -167: chain the seed (see maybeEnrich157)
  const seedFlag = await store().get(SEED_FLAG);
  if (!seedFlag || !seedFlag.done) { await noteLoaderStatus("jeffSeat161", { state: "waiting", detail: "the -155 seed has not landed yet" }); return false; }
  // Build -167: settle enrichment + the destination load BEFORE
  // copying, so Jeff's copies carry their playbooks and include
  // Busch Gardens on the same pass (the -161 loader relied on
  // preamble ordering it could not guarantee).
  await maybeEnrich157();
  await maybeLoadDest20261109();
  const users = deps.allUsers ? await deps.allUsers() : [];
  // Build -167: resolve Jeff by STABLE facts — his admin account
  // emails of record, in the order he actually uses them. The
  // -161 loader matched ONLY the ADMIN_EMAIL env value and
  // otherwise demanded exactly one super-admin record (a
  // fixture-shaped assumption: the verify env sets ADMIN_EMAIL
  // to Jeff's address, while the code default is
  // jeff@magpielocal.com — the address ensureAdmin would
  // bootstrap). Jeff's real login is jeff@joinsignl.com
  // (confirmed by Jeff 2026-11-09: his account menu reads
  // "Jeff Rimmer — jeff@joinsignl.com · Admin"), so it binds
  // FIRST — if a magpielocal bootstrap-twin admin record also
  // exists, the seat must land on the account he signs in with,
  // never the twin. A sole admin account is the only fallback —
  // never a guess among several.
  const adminUsers = users.filter((u) => u && u.role === "admin");
  const envAdmin = String(process.env.ADMIN_EMAIL || "").toLowerCase();
  const jeffEmails = [...new Set(["jeff@joinsignl.com", envAdmin, "jeff@magpielocal.com"].filter(Boolean))];
  // Candidates are tried IN ORDER (an includes() match over the
  // user list would hand the seat to whichever admin record the
  // store happens to sort first — with a joinsignl login and a
  // magpielocal twin both present, that is a coin flip).
  let jeff = null, jeffVia = null;
  for (const em of jeffEmails) {
    jeff = adminUsers.find((u) => String(u.email || "").toLowerCase() === em) || null;
    if (jeff) { jeffVia = `email:${em}`; break; }
  }
  if (!jeff && adminUsers.length === 1) { jeff = adminUsers[0]; jeffVia = "sole admin account"; }
  if (!jeff) { await noteLoaderStatus("jeffSeat161", { state: "waiting", detail: `no unambiguous admin account (admins: ${adminUsers.length}, emails tried: ${jeffEmails.join(", ")})` }); return false; }
  const flag = (await store().get(JEFF_SEAT_FLAG)) || {};
  if (!flag.claimedAt) await store().set(JEFF_SEAT_FLAG, { ...flag, claimedAt: nowIso() });

  // 1. The seat.
  let seat = await seatOf(jeff);
  if (!seat || seat.repCode !== "HQ-JEFF") {
    seat = await assignSeat({ userId: jeff.id, marketId: "hampton-roads", marketName: "Hampton Roads", repCode: "HQ-JEFF", seatState: "active" });
  }
  seat.markets = [
    { marketId: "hampton-roads", marketName: "Hampton Roads" },
    { marketId: "nashville", marketName: "Nashville" },
  ];
  seat.hqSeat = true;
  seat.seatState = "active";
  seat.active = true;
  await store().set(`bdevrep:${jeff.id}`, seat);
  jeff.bizdevSeat = { active: true, marketId: seat.marketId, marketName: seat.marketName, repCode: "HQ-JEFF", markets: seat.markets, hqSeat: true };
  await store().set(`user:${jeff.id}`, jeff);

  // Shared books (HQ load 2026-11-12): once Nashville + Hampton
  // Roads are unified into ONE record set per business, the
  // per-seat copies steps below must NEVER run again — this
  // loader has no done-flag early return (it re-runs its body
  // every fresh process), and its only guards are the copies'
  // existence, which the unification deliberately removes.
  // Without this check the loader would resurrect Jeff's copies
  // on the next cold start and silently un-share the books.
  // The seat step above stays (it is idempotent and harmless);
  // the copy steps and the Nashville load are what stop.
  if (await sharedBooksAreDone()) {
    jeffSeatDone161 = true;
    await noteLoaderStatus("jeffSeat161", { state: "done", detail: "HQ-JEFF seat live; per-seat copy steps retired by the shared-books unification", resolvedVia: jeffVia });
    return true;
  }

  // 2. Hampton Roads working copies (idempotent on masterId).
  const hrAll = await leadsOfMarket("hampton-roads");
  const sources = hrAll.filter((l) => l.assignedRepId !== jeff.id);
  const mine = hrAll.filter((l) => l.assignedRepId === jeff.id);
  const mineByMaster = new Map(mine.map((l) => [l.masterId, l]));
  // Build -169: a second idempotency key — business identity
  // (name + city) already in Jeff's book. masterId alone let a
  // copy OF a copy through: when the same business sat in two
  // other books (Tony's original and the legacy HR-JEFF seat's
  // copy of it), each source record spawned its own copy here,
  // and Jeff's book filled with duplicates of the same business
  // (126 records in production for a ~33-business universe).
  const identityOf169 = (l) => `${normName(l.name)}||${normName(l.city || "")}`;
  const mineIdentity = new Set(mine.map(identityOf169));
  let hrCopied = 0, hrPlaybooksFilled = 0;
  for (const src of sources) {
    const existing = mineByMaster.get(src.id);
    if (existing) {
      if (!existing.playbook && src.playbook) { existing.playbook = src.playbook; existing.updatedAt = nowIso(); await saveLead(existing); hrPlaybooksFilled++; }
      continue;
    }
    if (mineIdentity.has(identityOf169(src))) continue; // Build -169: this business is already in Jeff's book under another copy chain
    mineIdentity.add(identityOf169(src));
    const copy = JSON.parse(JSON.stringify(src));
    copy.id = uuid();
    copy.assignedRepId = jeff.id;
    copy.masterId = src.id;
    copy.source = "HQ-loaded";
    copy.stage = "Not visited yet";
    copy.stageHistory = [{ stage: "Not visited yet", at: nowIso(), by: "HQ — Jeff's book" }];
    delete copy.status;
    copy.statusHistory = [];
    copy.founding = { status: "Not claimed", claimedAt: null, claimedVia: null, confirmedAt: null, planInterest: null };
    copy.attribution = { repCode: "HQ-JEFF", firstTouchAt: null, source: "HQ-loaded" };
    copy.nextAction = { type: "Visit", date: null, what: "First visit" };
    copy.lastTouch = null;
    copy.pendingApproval = false;
    copy.hqDecision = null;
    copy.isNewForRep = false;
    copy.hasStorefrontPhoto = false;
    copy.flags = { doNotContact: !!(src.flags && src.flags.doNotContact), jeffHandles: false, chain: !!(src.flags && src.flags.chain) };
    copy.createdAt = nowIso();
    copy.updatedAt = nowIso();
    await store().set(`bdevlead:${copy.id}`, copy);
    hrCopied++;
  }

  // 3. Nashville — the stored targets + their playbooks.
  let nashSeed = null, nashEnrich = null;
  try { nashSeed = require("./bizdev-seed-nashville.json"); } catch (e) { nashSeed = null; }
  try { nashEnrich = require("./bizdev-enrich-nashville.json"); } catch (e) { nashEnrich = null; }
  let nashLoaded = 0, nashPlaybooks = 0;
  if (Array.isArray(nashSeed)) {
    const pbByName = new Map((((nashEnrich && nashEnrich.leads) || [])).map((e) => [normName(e.matchName), e]));
    const existingN = await leadsOfMarket("nashville");
    const mineByName = new Map(existingN.filter((l) => l.assignedRepId === jeff.id).map((l) => [normName(l.name), l]));
    for (const s of nashSeed) {
      const entry = pbByName.get(normName(s.name));
      const cur = mineByName.get(normName(s.name));
      if (cur) {
        if (!cur.playbook && entry && entry.playbook) { cur.playbook = entry.playbook; cur.updatedAt = nowIso(); await saveLead(cur); nashPlaybooks++; }
        continue;
      }
      const lead = {
        id: uuid(), marketId: "nashville", marketName: "Nashville", locationId: uuid(), masterId: null,
        assignedRepId: jeff.id, source: "HQ-loaded", championName: null,
        name: s.name, shortName: s.shortName || null, category: s.category, subType: s.subType || "",
        neighborhood: s.neighborhood || "", city: s.city || "Nashville", address: s.address || null,
        website: s.website || null, websiteNote: s.websiteNote || null,
        dmName: s.dmName || null, dmRole: s.dmRole || null, dmRoleLabel: s.dmRoleLabel || null,
        secondContact: s.secondContact || null, usuallyHere: s.usuallyHere || null,
        phone1: s.phone1 || null, phone1Verify: !!s.phone1Verify, phone1Note: s.phone1Note || null,
        phone2: s.phone2 || null, phone2Verify: !!s.phone2Verify, phone2Note: s.phone2Note || null,
        email: s.email || null, emailNote: s.emailNote || null, emailEvidence: s.emailEvidence || null,
        instagram: s.instagram || null, instagramNote: s.instagramNote || null,
        hqTier: s.hqTier || "B",
        flags: { doNotContact: false, jeffHandles: false, chain: !!s.chain },
        stage: "Not visited yet", stageHistory: [{ stage: "Not visited yet", at: nowIso(), by: "HQ-loaded" }],
        founding: { status: "Not claimed", claimedAt: null, claimedVia: null, confirmedAt: null, planInterest: null },
        attribution: { repCode: "HQ-JEFF", firstTouchAt: null, source: "HQ-loaded" },
        nextAction: { type: "Visit", date: null, what: "First visit" }, lastTouch: null,
        pendingApproval: false, hqDecision: null, isNewForRep: false,
        createdAt: nowIso(), updatedAt: nowIso(),
      };
      lead.masterId = lead.id;
      if (entry) {
        if (entry.playbook) { lead.playbook = entry.playbook; nashPlaybooks++; }
        const en = entry.enrichment || {};
        const research = {};
        for (const k of ["note", "emailEvidence", "emailNote", "instagramSource", "instagramNote", "emailVerify"]) {
          if (en[k] != null && en[k] !== "") research[k] = en[k];
        }
        if (Object.keys(research).length) lead.hqResearch = research;
        for (const k of ["dmName", "dmRole", "dmRoleLabel", "secondContact", "usuallyHere", "phone1", "phone1Verify", "phone1Note", "phone2", "phone2Verify", "phone2Note", "email", "emailNote", "emailEvidence", "website", "websiteNote", "instagram", "instagramNote"]) {
          if (en[k] !== undefined) lead[k] = en[k];
        }
      }
      await store().set(`bdevlead:${lead.id}`, lead);
      nashLoaded++;
    }
  }
  await store().set(JEFF_SEAT_FLAG, { ...flag, done: true, doneAt: nowIso(), hrCopied, nashvilleLoaded: nashLoaded, resolvedVia: jeffVia });
  await noteLoaderStatus("jeffSeat161", { state: "done", detail: "HQ-JEFF seat + HR copies + Nashville book loaded", resolvedVia: jeffVia, hrCopied, nashvilleLoaded: nashLoaded });
  await logEvent({ type: "bdev_jeff_seat_161", actorId: jeff.id, actorRole: "admin", subjectId: jeff.id, market: "Hampton Roads", data: { hrCopied, nashvilleLoaded: nashLoaded, resolvedVia: jeffVia } });
  jeffSeatDone161 = true;
  return true;
}, jeffFlight167, "jeffSeat161");

// ---------------- Build -169: retire the legacy HR-JEFF seat + dedupe Jeff's books ----------------
// Live facts (2026-11-09 14:44 ET, Jeff's real admin): THREE
// active seats — HR-TONY (correct, untouchable), HQ-JEFF
// (Jeff's real seat on his jeff@joinsignl.com admin) and
// HR-JEFF (a legacy extra on Jeff's personal account,
// willjeffrimmer@gmail.com, Hampton Roads, probation). Jeff's
// HQ Hampton Roads book held 126 leads for a ~33-business
// universe: the -161 copies step keyed idempotency on masterId
// alone, so the same business arrived once per copy chain
// (Tony's original AND the legacy seat's copy of it), and
// Busch Gardens Williamsburg sat in his book TWICE.
// This one-time loader, in order:
//   1. Migrates every lead held by an HR-JEFF seat (a seat
//      with rep code HR-JEFF on any account other than the
//      HQ-JEFF holder) into the HQ-JEFF book — same market,
//      assignedRepId becomes Jeff's, the trail recorded on the
//      lead (migratedFrom169) — then retires the seat:
//      active=false, the record PRESERVED for audit, and the
//      account's seat stamp cleared.
//   2. Dedupes WITHIN each of Jeff's own books (per market):
//      same normalized business name + same normalized city
//      ⇒ one lead. The keeper is the richer record (a fuller
//      playbook outranks a bare one; a first-generation copy —
//      masterId still pointing at another rep's lead — wins
//      ties), and the -161 copies step's business-identity
//      guard guarantees no deleted copy is ever re-created;
//      every loser's playbook,
//      research, contacts, stage progress, founding claim and
//      logs are merged or re-pointed onto the keeper before
//      the loser record is deleted, and the merge is recorded
//      on the keeper (mergedFrom169). Other reps' books are
//      NEVER touched — Tony's book stays byte-identical,
//      including his own Busch Gardens original.
//   3. Records before/after counts in the loader status
//      (cleanup169), so the result is visible on the HQ
//      overview and GET /api/verify/counts.
const CLEANUP_FLAG_169 = "config:bdevCleanup169";
let cleanupDone169 = false;
const cleanupFlight169 = {};
const identity169 = (l) => `${normName(l.name)}||${normName(l.city || "")}`;
function playbookSections169(pb) {
  if (!pb || typeof pb !== "object") return 0;
  return Object.values(pb).filter((v) => v != null && v !== "" && (typeof v !== "object" || Object.keys(v).length)).length;
}
function richness169(l, logCounts) {
  let score = 0;
  // A fuller playbook (more sections written) outranks a bare
  // one — when two copies of a business carry different
  // playbooks, the richer content is what must survive.
  score += 30 * playbookSections169(l.playbook);
  if (l.hqResearch) score += 40;
  if (l.stage && l.stage !== "Not visited yet") score += 60;
  score += Math.min(50, 5 * ((l.stageHistory || []).length));
  if (l.founding && l.founding.status && l.founding.status !== "Not claimed") score += 80;
  for (const k of ["email", "phone1", "phone2", "instagram", "dmName", "address", "website", "secondContact"]) if (l[k]) score += 5;
  score += Math.min(30, 3 * ((logCounts && logCounts.get(l.id)) || 0));
  return score;
}
const maybeCleanup169 = singleFlight(async function () {
  if (cleanupDone169) return true;
  const flag = await store().get(CLEANUP_FLAG_169);
  if (flag && flag.done) {
    cleanupDone169 = true;
    await noteLoaderStatus("cleanup169", { state: "done", detail: "cleanup flag done", migrated: flag.migrated != null ? flag.migrated : null, dupesRemoved: flag.dupesRemoved != null ? flag.dupesRemoved : null, jeffHrAfter: flag.jeffHrAfter != null ? flag.jeffHrAfter : null });
    return true;
  }
  await maybeLoadJeffSeat161(); // chains seed/enrich/dest first; the HQ seat + books must exist
  const seatRows = (await store().list("bdevrep:")).map((r) => r.value).filter(Boolean);
  const hqSeat = seatRows.filter((s) => s.active && s.repCode === "HQ-JEFF")
    .sort((a, b) => String(a.assignedAt || "").localeCompare(String(b.assignedAt || "")))[0];
  if (!hqSeat) { await noteLoaderStatus("cleanup169", { state: "waiting", detail: "no active HQ-JEFF seat yet" }); return false; }
  const jeffId = hqSeat.userId;
  await store().set(CLEANUP_FLAG_169, { claimedAt: nowIso(), done: false, running: true });

  const users = deps.allUsers ? await deps.allUsers() : [];
  const userById = new Map((users || []).map((u) => [u.id, u]));
  let leads = await allLeads();
  const jeffHrBefore = leads.filter((l) => l.assignedRepId === jeffId && l.marketId === "hampton-roads").length;

  // 1. Migrate + retire the legacy HR-JEFF seat(s).
  const legacySeats = seatRows.filter((s) => s.repCode === "HR-JEFF" && s.userId !== jeffId);
  let migrated = 0;
  const retiredCodes = [];
  for (const legacy of legacySeats) {
    for (const lead of leads.filter((l) => l.assignedRepId === legacy.userId)) {
      lead.migratedFrom169 = {
        fromUserId: legacy.userId, fromRepCode: legacy.repCode, at: nowIso(),
        fromAttributionRepCode: (lead.attribution && lead.attribution.repCode) || null,
      };
      lead.assignedRepId = jeffId;
      if (lead.attribution) lead.attribution = { ...lead.attribution, repCode: "HQ-JEFF" };
      await saveLead(lead);
      migrated += 1;
    }
    if (legacy.active) {
      legacy.active = false;
      legacy.retiredAt = nowIso();
      legacy.retiredBy169 = "Build -169: legacy duplicate of the HQ-JEFF seat; its book was migrated into HQ-JEFF. Record preserved for audit.";
      await store().set(`bdevrep:${legacy.userId}`, legacy);
      retiredCodes.push(legacy.repCode);
    }
    const legacyUser = userById.get(legacy.userId);
    if (legacyUser && legacyUser.bizdevSeat && legacyUser.bizdevSeat.active) await stampUserSeat(legacyUser, null);
  }

  // 2. Dedupe within Jeff's own books, per market.
  leads = await allLeads();
  const byId = new Map(leads.map((l) => [l.id, l]));
  const logRows = await store().list("bdevlog:");
  const logCounts = new Map();
  for (const r of logRows) { const v = r.value; if (v && v.leadId) logCounts.set(v.leadId, (logCounts.get(v.leadId) || 0) + 1); }
  const groups = new Map();
  for (const l of leads.filter((x) => x.assignedRepId === jeffId)) {
    const k = `${l.marketId}||${identity169(l)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(l);
  }
  const FILL_FIELDS = ["shortName", "subType", "neighborhood", "address", "website", "websiteNote", "dmName", "dmRole", "dmRoleLabel", "secondContact", "usuallyHere", "phone1", "phone1Note", "phone2", "phone2Note", "email", "emailNote", "emailEvidence", "instagram", "instagramNote", "playbook", "hqResearch", "deskLead", "championName"];
  let dupesRemoved = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const scored = group.map((l) => {
      const src = l.masterId && l.masterId !== l.id ? byId.get(l.masterId) : null;
      // A first-generation copy (its masterId still points at
      // another rep's lead) is preferred, all else equal — but
      // only as a tiebreak-weight: content richness outranks
      // it, and the -161 copies step's business-identity guard
      // is what guarantees no copy is ever re-created.
      const sourceCover = src && src.assignedRepId !== jeffId ? 100 : (src ? 50 : 0);
      return { l, score: sourceCover + richness169(l, logCounts) };
    }).sort((a, b) => (b.score - a.score)
      || String(a.l.createdAt || "").localeCompare(String(b.l.createdAt || ""))
      || String(a.l.id).localeCompare(String(b.l.id)));
    const keeper = scored[0].l;
    const losers = scored.slice(1).map((s) => s.l);
    for (const loser of losers) {
      for (const k of FILL_FIELDS) {
        if ((keeper[k] == null || keeper[k] === "") && loser[k] != null && loser[k] !== "") keeper[k] = loser[k];
      }
      // Playbook + research merge section by section: the
      // keeper's sections win, the loser's fill any gap, so no
      // written section is lost with the deleted record.
      if (keeper.playbook && loser.playbook && typeof keeper.playbook === "object" && typeof loser.playbook === "object") {
        keeper.playbook = { ...loser.playbook, ...keeper.playbook };
      }
      if (keeper.hqResearch && loser.hqResearch && typeof keeper.hqResearch === "object" && typeof loser.hqResearch === "object") {
        keeper.hqResearch = { ...loser.hqResearch, ...keeper.hqResearch };
      }
      keeper.flags = {
        doNotContact: !!((keeper.flags && keeper.flags.doNotContact) || (loser.flags && loser.flags.doNotContact)),
        jeffHandles: !!((keeper.flags && keeper.flags.jeffHandles) || (loser.flags && loser.flags.jeffHandles)),
        chain: !!((keeper.flags && keeper.flags.chain) || (loser.flags && loser.flags.chain)),
      };
      if ((!keeper.founding || keeper.founding.status === "Not claimed") && loser.founding && loser.founding.status && loser.founding.status !== "Not claimed") keeper.founding = loser.founding;
      if ((!keeper.stage || keeper.stage === "Not visited yet") && loser.stage && loser.stage !== "Not visited yet") {
        keeper.stage = loser.stage;
        keeper.stageHistory = loser.stageHistory || keeper.stageHistory;
      }
      if ((!keeper.nextAction || !keeper.nextAction.date) && loser.nextAction && loser.nextAction.date) keeper.nextAction = loser.nextAction;
      if (!keeper.lastTouch && loser.lastTouch) keeper.lastTouch = loser.lastTouch;
      keeper.mergedFrom169 = [...(keeper.mergedFrom169 || []), { id: loser.id, masterId: loser.masterId || null, name: loser.name, at: nowIso() }];
      for (const r of logRows) {
        const v = r.value;
        if (v && v.leadId === loser.id) { v.leadId = keeper.id; await store().set(r.key, v); }
      }
      await store().del(`bdevlead:${loser.id}`);
      dupesRemoved += 1;
    }
    await saveLead(keeper);
  }

  leads = await allLeads();
  const jeffHr = leads.filter((l) => l.assignedRepId === jeffId && l.marketId === "hampton-roads");
  const jeffNash = leads.filter((l) => l.assignedRepId === jeffId && l.marketId === "nashville");
  const bgwInJeffBook = jeffHr.filter((l) => normName(l.name) === "busch gardens williamsburg").length;
  const counts = { migrated, retiredSeats: retiredCodes, dupesRemoved, jeffHrBefore, jeffHrAfter: jeffHr.length, jeffNashvilleAfter: jeffNash.length, bgwInJeffBook };
  await store().set(CLEANUP_FLAG_169, { done: true, at: nowIso(), ...counts });
  cleanupDone169 = true;
  await noteLoaderStatus("cleanup169", { state: "done", detail: "HR-JEFF retired; its book migrated into HQ-JEFF; Jeff's books deduped by business identity", ...counts });
  await logEvent({ type: "bdev_cleanup_169", actorId: null, actorRole: "system", subjectId: jeffId, market: "Hampton Roads", data: counts });
  return true;
}, cleanupFlight169, "cleanup169");

// Build -170 amendment (Jeff's order, 2026-11-09, from the live
// check after -169 shipped): -169 deduped Jeff's books but
// Tony's book (HR-TONY) still holds ~63 records for the same 33
// Hampton Roads businesses. This one-time loader mirrors
// maybeCleanup169's rules, scoped to the HR-TONY book ONLY:
// dedupe within Tony's book per market by normalized business
// name + city; the keeper is the richer record (richness169,
// plus a cover bonus for the record other books' copies point
// at via masterId, so Jeff's copies keep their source link);
// playbook/research merge section-by-section; statuses, status
// history and notes preserved; logs, claims, escalations and
// activations re-pointed onto the keeper before the loser is
// deleted. Every other book stays byte-identical. Idempotent:
// the flag makes re-runs no-ops.
const CLEANUP_FLAG_TONY170 = "config:bdevCleanupTony170";
// (No in-process latch: the stored flag alone gates re-runs,
// so a reset flag always re-runs the cleanup.)
const cleanupTonyFlight170 = {};
const identityTony170 = (l) => `${normName(l.name)}||${normName(l.city || "")}`;
const maybeCleanupTony170 = singleFlight(async function () {
  // The stored flag is the durable truth (checked first, like
  // the loaders above): a completed cleanup never re-runs, and
  // if the flag is ever reset the cleanup runs again.
  const flag = await store().get(CLEANUP_FLAG_TONY170);
  if (flag && flag.done) {
    await noteLoaderStatus("cleanupTony170", { state: "done", detail: "cleanup flag done", dupesRemoved: flag.dupesRemoved != null ? flag.dupesRemoved : null, tonyAfter: flag.tonyAfter != null ? flag.tonyAfter : null });
    return true;
  }
  await maybeLoadJeffSeat161(); // chains seed/enrich/dest; Tony's seat + book must exist
  await maybeCleanup169();      // Jeff's books first (flag-gated no-op once done)
  const seatRows = (await store().list("bdevrep:")).map((r) => r.value).filter(Boolean);
  const tonySeat = seatRows.filter((s) => s.active && s.repCode === "HR-TONY")
    .sort((a, b) => String(a.assignedAt || "").localeCompare(String(b.assignedAt || "")))[0];
  if (!tonySeat) { await noteLoaderStatus("cleanupTony170", { state: "waiting", detail: "no active HR-TONY seat yet" }); return false; }
  const tonyId = tonySeat.userId;
  await store().set(CLEANUP_FLAG_TONY170, { claimedAt: nowIso(), done: false, running: true });

  let leads = await allLeads({ fresh: true });
  const tonyBefore = leads.filter((l) => l.assignedRepId === tonyId).length;
  const byId = new Map(leads.map((l) => [l.id, l]));
  // Records in OTHER books whose masterId points at a Tony
  // record: that record is the surviving source if it can be.
  const referencedByOthers = new Set();
  for (const l of leads) if (l.assignedRepId !== tonyId && l.masterId) referencedByOthers.add(l.masterId);
  const logRows = await store().list("bdevlog:");
  const logCounts = new Map();
  for (const r of logRows) { const v = r.value; if (v && v.leadId) logCounts.set(v.leadId, (logCounts.get(v.leadId) || 0) + 1); }
  const groups = new Map();
  for (const l of leads.filter((x) => x.assignedRepId === tonyId)) {
    const k = `${l.marketId}||${identityTony170(l)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(l);
  }
  const FILL_FIELDS = ["shortName", "subType", "neighborhood", "address", "website", "websiteNote", "dmName", "dmRole", "dmRoleLabel", "secondContact", "usuallyHere", "phone1", "phone1Note", "phone2", "phone2Note", "email", "emailNote", "emailEvidence", "instagram", "instagramNote", "playbook", "hqResearch", "deskLead", "championName", "repNotes"];
  const mergeHistory = (a, b) => {
    const seen = new Set(); const out = [];
    for (const e of [...(a || []), ...(b || [])]) {
      const k = `${e && e.at}|${e && (e.status || e.stage || "")}|${e && (e.by || "")}`;
      if (seen.has(k)) continue; seen.add(k); out.push(e);
    }
    return out.sort((x, y) => String((x && x.at) || "").localeCompare(String((y && y.at) || "")));
  };
  let dupesRemoved = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const scored = group.map((l) => ({ l, score: (referencedByOthers.has(l.id) ? 100 : 0) + richness169(l, logCounts) }))
      .sort((a, b) => (b.score - a.score)
        || String(a.l.createdAt || "").localeCompare(String(b.l.createdAt || ""))
        || String(a.l.id).localeCompare(String(b.l.id)));
    const keeper = scored[0].l;
    const losers = scored.slice(1).map((s) => s.l);
    for (const loser of losers) {
      for (const k of FILL_FIELDS) {
        if ((keeper[k] == null || keeper[k] === "") && loser[k] != null && loser[k] !== "") keeper[k] = loser[k];
      }
      if (keeper.playbook && loser.playbook && typeof keeper.playbook === "object" && typeof loser.playbook === "object") {
        keeper.playbook = { ...loser.playbook, ...keeper.playbook };
      }
      if (keeper.hqResearch && loser.hqResearch && typeof keeper.hqResearch === "object" && typeof loser.hqResearch === "object") {
        keeper.hqResearch = { ...loser.hqResearch, ...keeper.hqResearch };
      }
      keeper.flags = {
        doNotContact: !!((keeper.flags && keeper.flags.doNotContact) || (loser.flags && loser.flags.doNotContact)),
        jeffHandles: !!((keeper.flags && keeper.flags.jeffHandles) || (loser.flags && loser.flags.jeffHandles)),
        chain: !!((keeper.flags && keeper.flags.chain) || (loser.flags && loser.flags.chain)),
      };
      if ((!keeper.founding || keeper.founding.status === "Not claimed") && loser.founding && loser.founding.status && loser.founding.status !== "Not claimed") keeper.founding = loser.founding;
      if ((!keeper.stage || keeper.stage === "Not visited yet") && loser.stage && loser.stage !== "Not visited yet") {
        keeper.stage = loser.stage;
        keeper.stageHistory = mergeHistory(loser.stageHistory, keeper.stageHistory);
      } else if ((loser.stageHistory || []).length) {
        keeper.stageHistory = mergeHistory(keeper.stageHistory, loser.stageHistory);
      }
      // Statuses preserved exactly: adopt the loser's status
      // when the keeper carries none, and always merge the
      // status histories (chronological, de-duplicated).
      if (!keeper.status && loser.status) keeper.status = loser.status;
      if ((loser.statusHistory || []).length || (keeper.statusHistory || []).length) {
        keeper.statusHistory = mergeHistory(keeper.statusHistory, loser.statusHistory);
      }
      if ((!keeper.nextAction || !keeper.nextAction.date) && loser.nextAction && loser.nextAction.date) keeper.nextAction = loser.nextAction;
      if (!keeper.lastTouch && loser.lastTouch) keeper.lastTouch = loser.lastTouch;
      keeper.mergedFrom170 = [...(keeper.mergedFrom170 || []), { id: loser.id, masterId: loser.masterId || null, name: loser.name, at: nowIso() }];
      for (const r of logRows) {
        const v = r.value;
        if (v && v.leadId === loser.id) { v.leadId = keeper.id; await store().set(r.key, v); }
      }
      for (const prefix of ["bdevclaim:", "bdevesc:", "bdevact:"]) {
        for (const r of await store().list(prefix)) {
          const v = r.value;
          if (v && v.leadId === loser.id) { v.leadId = keeper.id; await store().set(r.key, v); }
        }
      }
      await store().del(`bdevlead:${loser.id}`);
      dupesRemoved += 1;
    }
    await saveLead(keeper);
  }

  leads = await allLeads({ fresh: true });
  const tonyAfter = leads.filter((l) => l.assignedRepId === tonyId).length;
  const counts = { tonyBefore, tonyAfter, dupesRemoved };
  await store().set(CLEANUP_FLAG_TONY170, { done: true, at: nowIso(), ...counts });
  await noteLoaderStatus("cleanupTony170", { state: "done", detail: "Tony's book deduped by business identity (mirrors the -169 cleanup)", ...counts });
  await logEvent({ type: "bdev_cleanup_tony_170", actorId: null, actorRole: "system", subjectId: tonyId, market: "Hampton Roads", data: counts });
  return true;
}, cleanupTonyFlight170, "cleanupTony170");

// ---------------- HQ load 2026-11-12: Tony's Nashville book ----------------
// Jeff's order (2026-11-12): "add to Tony's biz dev Nashville —
// so he can access that and start calling and emailing on it
// tomorrow." Until now the 57 Nashville targets existed ONLY in
// Jeff's own book (the -161 loader loaded them for HQ-JEFF) and
// Tony's seat held Hampton Roads alone, so Nashville did not
// exist for his login. This one-time loader, in the seed / dest
// pattern (claimed-flag guarded, single-flight, best-effort from
// the preamble):
//   1. Adds Nashville to Tony's seat markets (his home market
//      stays Hampton Roads) and re-stamps his user record, the
//      -161 multi-market shape — his Sell view gains the city
//      switcher and Nashville becomes his second book.
//   2. Creates the 57 Nashville leads in Tony's book from the
//      same stored seed + enrichment the -161 loader used for
//      Jeff's copies — same contacts, same research notes, same
//      tiering (hqTier), list order stamped on hqOrder (1-57 in
//      activation-list order, so the first 15 read back in
//      order). Jeff's own book is NEVER touched; the two books
//      are independent working copies, exactly like Hampton
//      Roads (Tony's originals + Jeff's copies).
//   3. Playbooks: the stored Nashville pack is written in
//      Jeff's first person (it was built for Jeff's book), so
//      each playbook is mechanically re-voiced to Tony at load
//      time ("I'm Jeff — I run Magpie" -> "I'm Tony — I'm with
//      Magpie", "Jeff Rimmer / Founder, Magpie" -> "Tony
//      Johnson / Magpie — Nashville"; "waits for Jeff's go"
//      is an HQ instruction and stays). A playbook that still
//      names Jeff anywhere else after the pass is DROPPED
//      (loaded as null and counted), never handed to Tony with
//      the wrong name in it.
//   4. Category holds: the activation list holds 4 entries
//      until their creators land — Forza Pilates, Native
//      Pilates and Grow Yoga & Movement (fitness) and Hot
//      Ticket Lounge (nightlife). They load flagged
//      (flags.categoryHold) with the hold as the lead's next
//      action text and in the playbook's before-you-go (the
//      pack already carries it), so the hold is visible on the
//      card and in the guide — not silently dropped, and not
//      disguised as a do-not-contact (it is a sequencing hold,
//      not a refusal).
// Dedupe: a seed business already in Tony's Nashville book —
// by business identity (normalized name + city, the -169 /
// -170 key) or by normalized name — is skipped and counted, so
// re-runs and partial runs converge with zero duplicates.
// Store cost (the -173 loader rule): two bounded list reads —
// the nashville lead prefix and the seat prefix — plus one
// flag get and one user get; writes happen once ever, behind
// the done flag. No serial per-key scans.
const TONY_NASHVILLE_FLAG = "config:bdevTonyNashville20261112";
let tonyNashvilleDone = false;
const tonyNashvilleFlight = {};
const TONY_NASH_CATEGORY_HOLDS = ["forza pilates", "native pilates", "grow yoga movement", "hot ticket lounge"];
function revoicePlaybookForTony(pb) {
  if (!pb || typeof pb !== "object") return null;
  const GO = "\u0001JEFFSGO\u0001";
  const swap = (s) => s
    .split("Jeff's go").join(GO)
    .split("this is Jeff Rimmer — I run Magpie").join("this is Tony Johnson — I'm with Magpie")
    .split("I'm Jeff — I run Magpie").join("I'm Tony — I'm with Magpie")
    .split("Hi, this is Jeff with Magpie").join("Hi, this is Tony with Magpie")
    .split("Jeff here, I run Magpie").join("Tony here, I'm with Magpie")
    .split("Jeff Rimmer\nFounder, Magpie").join("Tony Johnson\nMagpie — Nashville")
    .split("Jeff Rimmer").join("Tony Johnson")
    .split("— Jeff").join("— Tony")
    .split(GO).join("Jeff's go");
  const walk = (v) => {
    if (typeof v === "string") return swap(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = walk(v[k]); return o; }
    return v;
  };
  const out = walk(JSON.parse(JSON.stringify(pb)));
  // Validation: outside the protected "Jeff's go" HQ phrase, no
  // "Jeff" may survive; and the re-voice must actually have
  // landed (Tony named somewhere) — otherwise drop the pack.
  const scrubbed = JSON.stringify(out).split("Jeff's go").join("");
  if (/Jeff/.test(scrubbed) || !/Tony/.test(scrubbed)) return null;
  return out;
}
const maybeLoadTonyNashville20261112 = singleFlight(async function () {
  if (tonyNashvilleDone) return true;
  const flag = await store().get(TONY_NASHVILLE_FLAG);
  if (flag && flag.done) {
    tonyNashvilleDone = true;
    await noteLoaderStatus("tonyNashville20261112", { state: "done", detail: "Tony Nashville flag done", leadsCreated: flag.leadsCreated != null ? flag.leadsCreated : null, skippedExisting: flag.skippedExisting != null ? flag.skippedExisting : null });
    return true;
  }
  await maybeLoadJeffSeat161(); // chains seed/enrich/dest first; Tony's seat + HR book and Jeff's books must exist
  await maybeCleanup169();      // flag-gated no-ops once done
  await maybeCleanupTony170();
  const seatRows = (await store().list("bdevrep:")).map((r) => r.value).filter(Boolean);
  const seat = seatRows.filter((s) => s.active && s.repCode === "HR-TONY")
    .sort((a, b) => String(a.assignedAt || "").localeCompare(String(b.assignedAt || "")))[0];
  if (!seat) { await noteLoaderStatus("tonyNashville20261112", { state: "waiting", detail: "no active HR-TONY seat yet" }); return false; }
  let nashSeed = null, nashEnrich = null;
  try { nashSeed = require("./bizdev-seed-nashville.json"); } catch (e) { nashSeed = null; }
  try { nashEnrich = require("./bizdev-enrich-nashville.json"); } catch (e) { nashEnrich = null; }
  if (!Array.isArray(nashSeed)) { await noteLoaderStatus("tonyNashville20261112", { state: "error", detail: "Nashville seed pack missing or unreadable" }); return false; }
  await store().set(TONY_NASHVILLE_FLAG, { claimedAt: nowIso(), done: false, running: true });

  // 1. The seat gains Nashville as its second market.
  const markets = seatMarkets(seat);
  if (!markets.some((m) => m.marketId === "nashville")) {
    seat.markets = [...markets, { marketId: "nashville", marketName: "Nashville" }];
    await store().set(`bdevrep:${seat.userId}`, seat);
    const user = await store().get(`user:${seat.userId}`);
    if (user) {
      user.bizdevSeat = { active: true, marketId: seat.marketId, marketName: seat.marketName, repCode: seat.repCode, markets: seat.markets };
      await store().set(`user:${seat.userId}`, user);
    }
  }

  // 2. The leads (deduped against Tony's existing Nashville book).
  const pbByName = new Map((((nashEnrich && nashEnrich.leads) || [])).map((e) => [normName(e.matchName), e]));
  const existingN = await leadsOfMarket("nashville");
  const mine = existingN.filter((l) => l.assignedRepId === seat.userId);
  const mineIdentity = new Set(mine.map((l) => `${normName(l.name)}||${normName(l.city || "")}`));
  const mineNames = new Set(mine.map((l) => normName(l.name)));
  let created = 0, skippedExisting = 0, playbooksAttached = 0, playbooksDropped = 0, holdsFlagged = 0;
  let order = 0;
  for (const s of nashSeed) {
    order += 1;
    const identity = `${normName(s.name)}||${normName(s.city || "")}`;
    if (mineIdentity.has(identity) || mineNames.has(normName(s.name))) { skippedExisting += 1; continue; }
    mineIdentity.add(identity); mineNames.add(normName(s.name));
    const entry = pbByName.get(normName(s.name));
    const hold = TONY_NASH_CATEGORY_HOLDS.includes(normName(s.name));
    const lead = {
      id: uuid(), marketId: "nashville", marketName: "Nashville", locationId: uuid(), masterId: null,
      assignedRepId: seat.userId, source: "HQ-loaded", championName: null,
      name: s.name, shortName: s.shortName || null, category: s.category, subType: s.subType || "",
      neighborhood: s.neighborhood || "", city: s.city || "Nashville", address: s.address || null,
      website: s.website || null, websiteNote: s.websiteNote || null,
      dmName: s.dmName || null, dmRole: s.dmRole || null, dmRoleLabel: s.dmRoleLabel || null,
      secondContact: s.secondContact || null, usuallyHere: s.usuallyHere || null,
      phone1: s.phone1 || null, phone1Verify: !!s.phone1Verify, phone1Note: s.phone1Note || null,
      phone2: s.phone2 || null, phone2Verify: !!s.phone2Verify, phone2Note: s.phone2Note || null,
      email: s.email || null, emailNote: s.emailNote || null, emailEvidence: s.emailEvidence || null,
      instagram: s.instagram || null, instagramNote: s.instagramNote || null,
      hqTier: s.hqTier || "B", hqOrder: order,
      flags: { doNotContact: false, jeffHandles: false, chain: !!s.chain, ...(hold ? { categoryHold: true } : {}) },
      stage: "Not visited yet", stageHistory: [{ stage: "Not visited yet", at: nowIso(), by: "HQ load (Tony Nashville)" }],
      founding: { status: "Not claimed", claimedAt: null, claimedVia: null, confirmedAt: null, planInterest: null },
      attribution: { repCode: seat.repCode || "HR-TONY", firstTouchAt: null, source: "HQ-loaded" },
      nextAction: hold
        ? { type: "Visit", date: null, what: "CATEGORY HOLD — do not approach yet: this category's creators are still landing, and this one waits for Jeff's go (2026-11-07 activation list hold)" }
        : { type: "Visit", date: null, what: "First visit" },
      lastTouch: null, pendingApproval: false, hqDecision: null, isNewForRep: true,
      createdAt: nowIso(), updatedAt: nowIso(),
    };
    lead.masterId = lead.id;
    if (entry) {
      const en = entry.enrichment || {};
      const research = {};
      for (const k of ["note", "emailEvidence", "emailNote", "instagramSource", "instagramNote", "emailVerify"]) {
        if (en[k] != null && en[k] !== "") research[k] = en[k];
      }
      if (Object.keys(research).length) lead.hqResearch = research;
      for (const k of ["dmName", "dmRole", "dmRoleLabel", "secondContact", "usuallyHere", "phone1", "phone1Verify", "phone1Note", "phone2", "phone2Verify", "phone2Note", "email", "emailNote", "emailEvidence", "website", "websiteNote", "instagram", "instagramNote"]) {
        if (en[k] !== undefined) lead[k] = en[k];
      }
      if (entry.playbook) {
        const revoiced = revoicePlaybookForTony(entry.playbook);
        if (revoiced) { lead.playbook = revoiced; playbooksAttached += 1; }
        else playbooksDropped += 1;
      }
    }
    if (hold) holdsFlagged += 1;
    await store().set(`bdevlead:${lead.id}`, lead);
    created += 1;
  }
  const counts = { leadsCreated: created, skippedExisting, playbooksAttached, playbooksDropped, holdsFlagged };
  await store().set(TONY_NASHVILLE_FLAG, { claimedAt: nowIso(), done: true, at: nowIso(), seatUserId: seat.userId, ...counts });
  tonyNashvilleDone = true;
  await noteLoaderStatus("tonyNashville20261112", { state: "done", detail: "Nashville loaded as Tony's second book (57 activation-list targets)", seatUserId: seat.userId, ...counts });
  await logEvent({ type: "bdev_tony_nashville_20261112", actorId: null, actorRole: "system", subjectId: seat.userId, market: "Nashville", data: counts });
  return true;
}, tonyNashvilleFlight, "tonyNashville20261112");

// ---------------- HQ load 2026-11-12: SHARED BOOKS unification ----------------
// Jeff's order (2026-11-12 22:46 ET), approved design BADGE NOT
// HIDE: Nashville + Hampton Roads become ONE record set per
// business, worked by both Jeff (HQ-JEFF) and Tony (HR-TONY).
// Until now each market existed twice — Jeff's Nashville 57
// (Build -161) beside Tony's Nashville 57 (tonight's load), and
// Jeff's Hampton Roads copies beside Tony's originals — so a
// note, a status, or a claim on one copy was invisible on the
// other, and the two men could walk into the same shop blind.
// This one-time migration, in the established loader pattern
// (claimed-flag guarded, single-flight, chained after the whole
// ladder, loader status recorded on every exit):
//   1. Marks both seats sharedBook (and their user stamps), so
//      leadInSeatBook opens the shared door for exactly these
//      two seats in exactly these two markets.
//   2. Per market, groups the two men's records by business
//      identity (normalized name + city — the -169/-170 key)
//      and folds each pair into ONE keeper: the richer record
//      (richness169), with a cover bonus for the record the
//      other book's copies point at via masterId (Hampton
//      Roads: Tony's originals) and for carrying hqOrder
//      (Nashville: Tony's copies). Singles are simply flagged
//      shared. Records belonging to ANY other seat, and every
//      other market, are never read for update and never
//      written.
//   3. Merge rules for a divergent pair:
//      - Contact/intel fields fill from the loser (the -170
//        FILL list); hqResearch merges section by section.
//      - NOTES SURVIVE FROM BOTH SIDES: repNotes concatenate
//        as two attributed blocks (author name + that copy's
//        updated date). Identical notes collapse to one.
//      - WORKING STATE (stage + explicit status) comes from
//        the side furthest along: a founding-claimed stage
//        never un-happens; a lone advanced side wins; a
//        completed "Said no / Not a fit" beats an open
//        conversation neither side finished; otherwise the
//        most recent lastTouch wins, then stage depth
//        (Visited < Talked-think < Talked-followup). Stage and
//        status HISTORIES merge from both, chronological and
//        de-duplicated. FOUNDING is a business fact, taken
//        from whichever side is more advanced (Confirmed >
//        Claimed > Not claimed) regardless of the stage unit.
//      - nextAction: the winning side's, unless it carries no
//        date and the other side's does (the -169 rule).
//        lastTouch: the later of the two.
//      - FLAGS union (doNotContact / jeffHandles / chain /
//        categoryHold — a hold or a lock on either copy holds
//        the shared record). hqTier: the stronger tier.
//        hqOrder: whichever copy carries it.
//      - WORK CLAIM: if either copy carries one, the merged
//        record is claimed by that person (both: the earlier).
//      - PLAYBOOK: Hampton Roads packs are one pack (copied),
//        so they section-merge keeper-first like -170.
//        Nashville keeps TONY'S voiced playbook whole: Tony is
//        that book's primary field seller (tonight's load was
//        built so he can work it tomorrow), the re-voiced pack
//        passed a strict no-Jeff validation, and Jeff's own
//        first-person Nashville scripts live on in the stored
//        enrichment pack + his scripts document. If Tony's
//        copy has none, Jeff's fills in.
//      - The merge is audited on the keeper (sharedMerges) and
//        every related record — visit logs, founding claims,
//        escalations, activations, pre-warm drafts, storefront
//        photos — is re-pointed from the loser onto the keeper
//        before the loser record is deleted; masterId links
//        anywhere that pointed at a loser re-point too.
//   4. Records the before/after inventory per market in the
//      flag + loader status, so the unification is visible on
//      the HQ overview and GET /api/verify/counts.
// Store cost (the -173 loader rule): six bounded prefix lists
// (leads, logs, claims, escalations, activations, seats) plus
// a handful of single gets — NO serial per-key scans; writes
// happen once ever, behind the done flag, and re-runs are
// no-ops. The -161 guard above retires the copy steps that
// would otherwise resurrect the duplicates this removes.
const sharedBooksFlight = {};
const STAGE_RANK_SHARED = { "Visited — owner not in": 1, "Talked — needs to think": 2, "Talked — wants a follow-up": 3 };
function foundingRankShared(f) {
  if (!f || !f.status || f.status === "Not claimed") return 0;
  return f.status === "Confirmed" ? 2 : 1;
}
function mergeHistoriesShared(a, b) {
  const seen = new Set(); const out = [];
  for (const e of [...(a || []), ...(b || [])]) {
    if (!e) continue;
    const k = `${e.at || ""}|${e.status || e.stage || ""}|${e.by || ""}`;
    if (seen.has(k)) continue; seen.add(k); out.push(e);
  }
  return out.sort((x, y) => String((x && x.at) || "").localeCompare(String((y && y.at) || "")));
}
function workingSideShared(k, l) {
  const ks = k.stage || "Not visited yet", ls = l.stage || "Not visited yet";
  if (ks === STAGE_CLAIMED || ls === STAGE_CLAIMED) return ks === STAGE_CLAIMED ? k : l;
  const kAdv = ks !== "Not visited yet", lAdv = ls !== "Not visited yet";
  if (kAdv !== lAdv) return kAdv ? k : l;
  if (!kAdv) return k;
  const kTerm = ks === "Said no" || ks === "Not a fit", lTerm = ls === "Said no" || ls === "Not a fit";
  if (kTerm !== lTerm) return kTerm ? k : l;
  const kt = k.lastTouch && k.lastTouch.at ? String(k.lastTouch.at) : "";
  const lt = l.lastTouch && l.lastTouch.at ? String(l.lastTouch.at) : "";
  if (kt !== lt) return kt > lt ? k : l;
  return (STAGE_RANK_SHARED[ks] || 0) >= (STAGE_RANK_SHARED[ls] || 0) ? k : l;
}
function mergeSharedNotes(keeper, loser, nameOf) {
  const a = String(keeper.repNotes || "").trim();
  const b = String(loser.repNotes || "").trim();
  if (!a && !b) return keeper.repNotes || null;
  if (!a) return loser.repNotes;
  if (!b || a === b) return keeper.repNotes;
  const aWhen = String(keeper.updatedAt || "").slice(0, 10);
  const bWhen = String(loser.updatedAt || "").slice(0, 10);
  return `${nameOf(keeper.assignedRepId)}'s notes${aWhen ? ` (their copy, updated ${aWhen})` : ""}:\n${a}\n\n${nameOf(loser.assignedRepId)}'s notes${bWhen ? ` (their copy, updated ${bWhen})` : ""}:\n${b}`;
}
function mergeSharedPairInto(keeper, loser, ctx) {
  const FILL_FIELDS = ["shortName", "subType", "neighborhood", "address", "website", "websiteNote", "dmName", "dmRole", "dmRoleLabel", "secondContact", "usuallyHere", "phone1", "phone1Note", "phone2", "phone2Note", "email", "emailNote", "emailEvidence", "instagram", "instagramNote", "deskLead", "championName", "notFitReason"];
  for (const k of FILL_FIELDS) {
    if ((keeper[k] == null || keeper[k] === "") && loser[k] != null && loser[k] !== "") keeper[k] = loser[k];
  }
  // Playbook — Nashville: Tony's voiced pack wins whole (see
  // the header). Everywhere else: fill, then section-merge
  // keeper-first so no written section is lost.
  if (keeper.marketId === "nashville") {
    const tonyCopy = keeper.assignedRepId === ctx.tonyId ? keeper : (loser.assignedRepId === ctx.tonyId ? loser : null);
    if (tonyCopy && tonyCopy.playbook) keeper.playbook = tonyCopy.playbook;
    else if (!keeper.playbook && loser.playbook) keeper.playbook = loser.playbook;
  } else {
    if (!keeper.playbook && loser.playbook) keeper.playbook = loser.playbook;
    else if (keeper.playbook && loser.playbook && typeof keeper.playbook === "object" && typeof loser.playbook === "object") {
      keeper.playbook = { ...loser.playbook, ...keeper.playbook };
    }
  }
  if (!keeper.hqResearch && loser.hqResearch) keeper.hqResearch = loser.hqResearch;
  else if (keeper.hqResearch && loser.hqResearch && typeof keeper.hqResearch === "object" && typeof loser.hqResearch === "object") {
    keeper.hqResearch = { ...loser.hqResearch, ...keeper.hqResearch };
  }
  keeper.repNotes = mergeSharedNotes(keeper, loser, ctx.nameOf);
  // Working state: the furthest-along side's unit, both
  // histories preserved.
  const win = workingSideShared(keeper, loser);
  const lose = win === keeper ? loser : keeper;
  keeper.stage = win.stage || keeper.stage;
  keeper.stageHistory = mergeHistoriesShared(keeper.stageHistory, loser.stageHistory);
  const mergedStatus = win.status || lose.status || null;
  if (mergedStatus) keeper.status = mergedStatus; else delete keeper.status;
  keeper.statusHistory = mergeHistoriesShared(keeper.statusHistory, loser.statusHistory);
  if (foundingRankShared(loser.founding) > foundingRankShared(keeper.founding)) keeper.founding = loser.founding;
  if (win.nextAction && (win.nextAction.date || !lose.nextAction)) keeper.nextAction = win.nextAction;
  else if (lose.nextAction && lose.nextAction.date) keeper.nextAction = lose.nextAction;
  const kTouch = keeper.lastTouch && keeper.lastTouch.at ? String(keeper.lastTouch.at) : "";
  const lTouch = loser.lastTouch && loser.lastTouch.at ? String(loser.lastTouch.at) : "";
  if (lTouch > kTouch) keeper.lastTouch = loser.lastTouch;
  // Flags union — a hold or a lock on either copy holds.
  const flags = {};
  for (const key of new Set([...Object.keys(keeper.flags || {}), ...Object.keys(loser.flags || {})])) {
    flags[key] = !!((keeper.flags && keeper.flags[key]) || (loser.flags && loser.flags[key]));
  }
  keeper.flags = flags;
  // Tier: the stronger letter wins. Order: whichever carries it.
  const tierRank = { A: 3, B: 2, C: 1 };
  if ((tierRank[loser.hqTier] || 0) > (tierRank[keeper.hqTier] || 0)) keeper.hqTier = loser.hqTier;
  if (keeper.hqOrder == null && loser.hqOrder != null) keeper.hqOrder = loser.hqOrder;
  // Work claim: either side's survives; both — the earlier.
  const kw = workClaimOf(keeper), lw = workClaimOf(loser);
  if (lw && (!kw || String(lw.at || "") < String(kw.at || ""))) keeper.workClaim = loser.workClaim;
  if (!keeper.hqDecision && loser.hqDecision) keeper.hqDecision = loser.hqDecision;
  if (loser.pendingApproval && !keeper.hqDecision) keeper.pendingApproval = true;
  keeper.isNewForRep = !!(keeper.isNewForRep || loser.isNewForRep);
  keeper.hasStorefrontPhoto = !!(keeper.hasStorefrontPhoto || loser.hasStorefrontPhoto);
  const firsts = [keeper.attribution && keeper.attribution.firstTouchAt, loser.attribution && loser.attribution.firstTouchAt].filter(Boolean).sort();
  keeper.attribution = { ...(keeper.attribution || {}), firstTouchAt: firsts[0] || null };
  if (keeper.masterId === loser.id) {
    keeper.masterId = loser.masterId && loser.masterId !== loser.id ? loser.masterId : keeper.id;
  }
  keeper.sharedMerges = [...(keeper.sharedMerges || []), { fromId: loser.id, fromOwner: loser.assignedRepId || null, at: nowIso() }];
  return keeper;
}
async function repointSharedRelated(loserId, keeperId, rowSets) {
  let moved = 0;
  for (const rows of rowSets) {
    for (const r of rows) {
      const v = r.value;
      if (v && v.leadId === loserId) { v.leadId = keeperId; await store().set(r.key, v); moved += 1; }
    }
  }
  // Pre-warm drafts + storefront photos are keyed BY lead id.
  for (const prefix of ["bdevprewarm:", "bdevphoto:"]) {
    const rec = await store().get(prefix + loserId);
    if (!rec) continue;
    const existing = await store().get(prefix + keeperId);
    if (!existing) await store().set(prefix + keeperId, prefix === "bdevprewarm:" ? { ...rec, leadId: keeperId } : rec);
    await store().del(prefix + loserId);
    moved += 1;
  }
  return moved;
}
const maybeUnifySharedBooks20261112 = singleFlight(async function () {
  if (sharedBooksDoneLatch) return true;
  const flag0 = await store().get(SHARED_BOOKS_FLAG);
  if (flag0 && flag0.done) {
    sharedBooksDoneLatch = true;
    await noteLoaderStatus("sharedBooks20261112", { state: "done", detail: "shared books flag done", markets: flag0.markets || null });
    return true;
  }
  await maybeLoadTonyNashville20261112(); // chains the whole ladder first (seed -> enrich -> dest -> Jeff seat -> cleanups -> Tony Nashville)
  const seatRows = (await store().list("bdevrep:")).map((r) => r.value).filter(Boolean);
  const byCode = (code) => seatRows.filter((s) => s.active && s.repCode === code)
    .sort((a, b) => String(a.assignedAt || "").localeCompare(String(b.assignedAt || "")))[0];
  const jeffSeat = byCode("HQ-JEFF");
  const tonySeat = byCode("HR-TONY");
  if (!jeffSeat || !tonySeat) {
    await noteLoaderStatus("sharedBooks20261112", { state: "waiting", detail: `seats not ready (HQ-JEFF: ${!!jeffSeat}, HR-TONY: ${!!tonySeat})` });
    return false;
  }
  await store().set(SHARED_BOOKS_FLAG, { claimedAt: nowIso(), done: false, running: true });

  // 1. Both seats (and their user stamps) join the shared book.
  const users = deps.allUsers ? await deps.allUsers() : [];
  const userById = new Map((users || []).map((u) => [u.id, u]));
  const nameOf = (uid) => { const u = userById.get(uid); return u ? (u.name || u.email || uid) : uid; };
  for (const s of [jeffSeat, tonySeat]) {
    if (!s.sharedBook) { s.sharedBook = true; await store().set(`bdevrep:${s.userId}`, s); }
    const u = userById.get(s.userId) || (await store().get(`user:${s.userId}`));
    if (u && u.bizdevSeat && u.bizdevSeat.active && u.bizdevSeat.sharedBook !== true) {
      u.bizdevSeat = { ...u.bizdevSeat, sharedBook: true };
      await store().set(`user:${u.id}`, u);
    }
  }

  // 2. Bounded bulk reads — the whole working set in six lists.
  const leads = await allLeads({ fresh: true });
  const logRows = await store().list("bdevlog:");
  const rowSets = [logRows, await store().list("bdevclaim:"), await store().list("bdevesc:"), await store().list("bdevact:")];
  const logCounts = new Map();
  for (const r of logRows) { const v = r.value; if (v && v.leadId) logCounts.set(v.leadId, (logCounts.get(v.leadId) || 0) + 1); }
  const referenced = new Set();
  for (const l of leads) if (l.masterId && l.masterId !== l.id) referenced.add(l.masterId);
  const ctx = { tonyId: tonySeat.userId, nameOf };
  const loserToKeeper = new Map();
  const perMarket = {};
  let relatedMoved = 0;
  for (const marketId of SHARED_MARKETS) {
    const mine = leads.filter((l) => l.marketId === marketId && (l.assignedRepId === jeffSeat.userId || l.assignedRepId === tonySeat.userId));
    const before = {
      jeff: mine.filter((l) => l.assignedRepId === jeffSeat.userId).length,
      tony: mine.filter((l) => l.assignedRepId === tonySeat.userId).length,
    };
    const groups = new Map();
    for (const l of mine) {
      const k = `${normName(l.name)}||${normName(l.city || "")}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(l);
    }
    let mergedPairs = 0, singlesFlagged = 0;
    for (const group of groups.values()) {
      if (group.length === 1) {
        const l = group[0];
        if (!l.sharedBook) { l.sharedBook = true; l.sharedGroup = SHARED_GROUP; await saveLead(l); singlesFlagged += 1; }
        continue;
      }
      const scored = group.map((l) => ({ l, score: (referenced.has(l.id) ? 100 : 0) + (l.hqOrder ? 25 : 0) + richness169(l, logCounts) }))
        .sort((a, b) => (b.score - a.score)
          || String(a.l.createdAt || "").localeCompare(String(b.l.createdAt || ""))
          || String(a.l.id).localeCompare(String(b.l.id)));
      const keeper = scored[0].l;
      for (const { l: loser } of scored.slice(1)) {
        mergeSharedPairInto(keeper, loser, ctx);
        relatedMoved += await repointSharedRelated(loser.id, keeper.id, rowSets);
        loserToKeeper.set(loser.id, keeper.id);
        await store().del(`bdevlead:${loser.id}`);
        mergedPairs += 1;
      }
      keeper.sharedBook = true;
      keeper.sharedGroup = SHARED_GROUP;
      await saveLead(keeper);
    }
    const after = (await leadsOfMarket(marketId, { fresh: true }))
      .filter((l) => l.assignedRepId === jeffSeat.userId || l.assignedRepId === tonySeat.userId).length;
    perMarket[marketId] = { jeffBefore: before.jeff, tonyBefore: before.tony, mergedPairs, singlesFlagged, after };
  }
  // 3. masterId links anywhere that pointed at a deleted loser
  // now point at its keeper.
  if (loserToKeeper.size) {
    const all = await allLeads({ fresh: true });
    for (const l of all) {
      if (l.masterId && loserToKeeper.has(l.masterId)) { l.masterId = loserToKeeper.get(l.masterId); await saveLead(l); }
    }
  }
  const counts = { markets: perMarket, relatedMoved };
  await store().set(SHARED_BOOKS_FLAG, { claimedAt: nowIso(), done: true, at: nowIso(), ...counts });
  sharedBooksDoneLatch = true;
  await noteLoaderStatus("sharedBooks20261112", { state: "done", detail: "Nashville + Hampton Roads unified into one shared record set per business (HQ-JEFF + HR-TONY)", ...counts });
  await logEvent({ type: "bdev_shared_books_20261112", actorId: null, actorRole: "system", subjectId: null, market: null, data: counts });
  return true;
}, sharedBooksFlight, "sharedBooks20261112");

// ---------------- Build -257: Tony's book, rebuilt (Jeff, 2026-11-25) ----------------
// Jeff's orders (2026-11-25 18:33-18:40 ET): "remove Nashville
// for him — we are doing that. And add a ton more to Hampton
// Roads and get him Richmond and Miami too as leads," widened
// to every city his admin can see, plus the founding email
// scripts he approved in chat ("Scripts are good, build it
// all"). One-time loader in the established pattern
// (claimed-flag guarded, single-flight, chains the whole
// ladder first, loader status recorded on every exit):
//   1. SEAT: Tony's seat markets lose nashville and gain
//      richmond + miami. ONLY the markets array is edited on
//      the record as read — the seat is never recreated (a
//      fresh assignSeat would null pinHash/pinSalt and break
//      his PIN sign-in), and his user stamp is re-written in
//      the -161 multi-market shape.
//   2. NASHVILLE OFF TONY: every Nashville lead assigned to
//      Tony is reassigned to Jeff with the admin reassign
//      semantics (assignedRepId + attribution repCode), the
//      trail recorded on the lead (migratedFrom257). Nothing
//      is deleted, ever. With the seat market gone as well,
//      the shared door closes for Tony in Nashville and his
//      book reads Nashville = 0; Jeff's book is untouched.
//   3. HAMPTON ROADS BUILD-OUT: the 82-business HQ list
//      (bizdev-tony-hr-257.json) reconciles against the live
//      HR book by business identity (normalized name + city,
//      the -169/-170 key); the missing businesses are created
//      as Tony's leads in the HQ-load shape (pendingApproval
//      false; sharedBook true — Hampton Roads is a shared
//      market, so Jeff sees them too, badge-not-hide).
//   4. RICHMOND + MIAMI STARTERS: the researched starter
//      packs (bizdev-tony-richmond-257.json /
//      bizdev-tony-miami-257.json — published emails only)
//      load the same way, assigned to Tony; step 1 already
//      put both markets on his seat so his Sell view opens
//      them. ("All cities" resolves to exactly these: the
//      Biz Dev store held lead pools in Hampton Roads and
//      Nashville only — no other city's pool exists to give
//      him, and the National lane is a separate system.)
//   5. SCRIPTS: every lead in Tony's book AFTER steps 1-4
//      (read through leadInSeatBook, the door every surface
//      uses) gets Jeff's approved founding scripts stamped
//      into its playbook — introEmail = Script 1,
//      followupEmail = Script 2 — personalized per lead: the
//      market's city, the business's industry page, and the
//      greeting (a verified first name when the lead carries
//      one, else "Hi {Business} team,"). Every other playbook
//      section is preserved. Script 3 (the interested reply)
//      is NOT placed: the Seller Kit is a code constant
//      (kitFor clones KIT per market) with no per-rep,
//      loader-written surface, so this pattern has nowhere
//      for it to live — recorded as the one leftover in the
//      loader status, not forced.
//   6. PROOF: before the flag closes, the loader re-reads
//      Tony's book and renders one stamped playbook per
//      market through repLeadPayload (the exact render the
//      lead page uses, in Tony's viewer voice) and records
//      the counts + samples in the flag and loader status.
// Store cost (the -173 loader rule): bounded prefix lists
// (seats, leads) plus single gets; writes happen once ever,
// behind the done flag; re-runs are no-ops. No serial
// per-key scans, and the preamble fires it un-awaited like
// every loader since Build -202.
const TONY_BOOK_FLAG_257 = "config:bdevTonyBook257";
let tonyBookDone257 = false;
const tonyBookFlight257 = {};

// The three -257 packs, required with LITERAL paths at
// module level (the ENRICH157 pattern at the top of this
// file): Netlify's bundler traces literal requires into
// the function bundle. The first -257 pass required them
// through a variable inside the loader — untraceable — so
// in production all three packs read as missing (recorded
// in the -257 loader status, 2026-11-25 19:01 ET) even
// though the local fixture, running unbundled, loaded
// them fine. Build -258 (below) holds the requires here
// and finishes the job.
let TONY_PACK_HR_257 = null, TONY_PACK_RICHMOND_257 = null, TONY_PACK_MIAMI_257 = null;
try { TONY_PACK_HR_257 = require("./bizdev-tony-hr-257.json"); } catch (e) { TONY_PACK_HR_257 = null; }
try { TONY_PACK_RICHMOND_257 = require("./bizdev-tony-richmond-257.json"); } catch (e) { TONY_PACK_RICHMOND_257 = null; }
try { TONY_PACK_MIAMI_257 = require("./bizdev-tony-miami-257.json"); } catch (e) { TONY_PACK_MIAMI_257 = null; }

function industryPage257(lead) {
  const cat = String((lead && lead.category) || "");
  const hay = `${cat} ${String((lead && lead.subType) || "")}`.toLowerCase();
  if (/bakery|bake shop|donut|bagel/.test(hay)) return "for-bakery";
  if (/cafe|coffee|espresso/.test(hay)) return "for-cafes";
  if (/barber/.test(hay)) return "for-barbershop";
  if (/fitness|gym|yoga|pilates|crossfit|spin|cycling studio/.test(hay)) return "for-fitness";
  if (/spa|aesthetic|wellness/.test(hay)) return "for-spas";
  if (/salon/.test(hay)) return "for-hair-salon";
  if (/boutique/.test(hay)) return "for-boutique";
  if (cat === "Retail & Boutiques") return "for-retail";
  if (cat === "Experiences & Attractions") return "for-experiences";
  if (cat === "Beauty & Grooming") return "for-hair-salon";
  if (cat === "Health & Aesthetics") return "for-spas";
  return "for-restaurants";
}
const NAME_STOP_257 = new Set(["general", "manager", "owner", "team", "staff", "info", "contact", "events", "catering", "office", "admin", "reservations", "the", "communications", "marketing", "chef"]);
function greeting257(lead) {
  const biz = (lead && (lead.shortName || lead.name)) || "there";
  const dm = String((lead && lead.dmName) || "").trim();
  if (dm) {
    // A verified first name only: one or two tokens, a
    // capitalized first name (never a role word), a surname
    // shape when a second token rides along, and never the
    // business's own name wearing a contact costume (the
    // destination lead's "Busch Gardens Communications"
    // is a department, not a person).
    const tokens = dm.split(/\s+/);
    const first = tokens[0].replace(/[^A-Za-z'-]/g, "");
    const surnameOk = tokens.length === 1 || /^[A-Z][a-z]+$/.test(tokens[1] || "");
    const isBizName = normName(lead && lead.name).startsWith(normName(first));
    if (tokens.length <= 2 && surnameOk && !isBizName && first.length >= 2 && /^[A-Z]/.test(first) && !NAME_STOP_257.has(first.toLowerCase())) return `Hi ${first},`;
  }
  return `Hi ${biz} team,`;
}
function possessive257(city) { return /s$/i.test(city) ? `${city}'` : `${city}'s`; }
function scripts257(lead) {
  const city = (lead && lead.marketName) || "Hampton Roads";
  const page = industryPage257(lead);
  const greet = greeting257(lead);
  const subject = `${possessive257(city)} first local influencer platform is about to launch`;
  const introBody = `${greet}\n\nInfluencer marketing is now the fastest growing way customers find local places. The problem is most of it is built for national brands. A creator with 100,000 followers might only have a few hundred who actually live near you.\n\nMagpie is fixing that, and ${city} is one of our first launch markets. Before you choose a creator, you see how many of their followers actually live here. Every creator is vetted and approved by a person, and when a visit happens you get a counted receipt of who came in. Paid bookings include a 90 day license to reuse the content.\n\nYour first campaign is free. You still comp or pay the creator as normal, and Magpie takes nothing on that first one.\n\nHow it works for businesses like yours: magpielocal.com/${page}\n\nHappy to send more detail if it is useful.\n\nTony Johnson\nMagpie`;
  const followBody = `${greet} floating this back up. Founding spots in ${city} are open, and your first campaign is free. I can send the short version of how it works if you want it.\n\nTony Johnson\nMagpie`;
  return {
    introEmail: { subject, body: introBody },
    followupEmail: { subject: `Re: ${subject}`, body: followBody },
  };
}
function newLead257(seat, market, s, order, byLine) {
  const lead = {
    id: uuid(), marketId: market.marketId, marketName: market.marketName, locationId: uuid(), masterId: null,
    assignedRepId: seat.userId, source: "HQ-loaded", championName: null,
    name: s.name, shortName: s.shortName || null, category: s.category, subType: s.subType || "",
    neighborhood: s.neighborhood || "", city: s.city || market.marketName, address: s.address || null,
    website: s.website || null, websiteNote: s.websiteNote || null,
    dmName: s.dmName || null, dmRole: s.dmRole || null, dmRoleLabel: s.dmRoleLabel || null,
    secondContact: s.secondContact || null, usuallyHere: s.usuallyHere || null,
    phone1: s.phone1 || null, phone1Verify: !!s.phone1Verify, phone1Note: s.phone1Note || null,
    phone2: s.phone2 || null, phone2Verify: !!s.phone2Verify, phone2Note: s.phone2Note || null,
    email: s.email || null, emailNote: s.emailNote || null, emailEvidence: s.emailEvidence || null,
    instagram: s.instagram || null, instagramNote: s.instagramNote || null,
    hqTier: s.hqTier || "B", hqOrder: order || null,
    flags: { doNotContact: false, jeffHandles: false, chain: !!s.chain },
    stage: "Not visited yet",
    stageHistory: [{ stage: "Not visited yet", at: nowIso(), by: byLine }],
    founding: { status: "Not claimed", claimedAt: null, claimedVia: null, confirmedAt: null, planInterest: null },
    attribution: { repCode: seat.repCode || "HR-TONY", firstTouchAt: null, source: "HQ-loaded" },
    nextAction: { type: "Visit", date: null, what: "First visit" },
    lastTouch: null, pendingApproval: false, hqDecision: null, isNewForRep: true,
    createdAt: nowIso(), updatedAt: nowIso(),
  };
  lead.masterId = lead.id;
  if (s.researchNote || s.emailEvidence) {
    lead.hqResearch = {};
    if (s.researchNote) lead.hqResearch.note = s.researchNote;
    if (s.emailEvidence) lead.hqResearch.emailEvidence = s.emailEvidence;
  }
  return lead;
}
// One pack load, deduped by business identity (normalized
// name + city) against whatever the market already holds.
// Hampton Roads adds join the shared book (shared market);
// Richmond / Miami leads are Tony's alone (not shared
// markets, so the flag is inert there — assignment is what
// puts them in his book).
async function loadPack257(seat, pack, market, byLine) {
  const rows = pack && Array.isArray(pack.leads) ? pack.leads : null;
  if (!rows) return { added: 0, skipped: 0, error: `pack missing or unreadable for market ${market.marketId}` };
  const existing = await leadsOfMarket(market.marketId, { fresh: true });
  const identities = new Set(existing.map((l) => `${normName(l.name)}||${normName(l.city || "")}`));
  let added = 0, skipped = 0, order = 0;
  for (const s of rows) {
    order += 1;
    const identity = `${normName(s.name)}||${normName(s.city || "")}`;
    if (identities.has(identity)) { skipped += 1; continue; }
    identities.add(identity);
    const lead = newLead257(seat, market, s, order, byLine);
    if (market.marketId === "hampton-roads") { lead.sharedBook = true; lead.sharedGroup = SHARED_GROUP; }
    await store().set(`bdevlead:${lead.id}`, lead);
    added += 1;
  }
  return { added, skipped };
}
const maybeTonyBook257 = singleFlight(async function () {
  if (tonyBookDone257) return true;
  const flag = await store().get(TONY_BOOK_FLAG_257);
  if (flag && flag.done) {
    tonyBookDone257 = true;
    await noteLoaderStatus("tonyBook257", { state: "done", detail: "Tony book flag done", tonyBookByMarket: flag.tonyBookByMarket || null, scriptsStamped: flag.scriptsStamped != null ? flag.scriptsStamped : null });
    return true;
  }
  await maybeUnifySharedBooks20261112(); // chains the whole ladder first (seed -> enrich -> dest -> Jeff seat -> cleanups -> Tony Nashville -> shared books)
  const seatRows = (await store().list("bdevrep:")).map((r) => r.value).filter(Boolean);
  const pickSeat257 = (code) => seatRows.filter((s) => s.active && s.repCode === code)
    .sort((a, b) => String(a.assignedAt || "").localeCompare(String(b.assignedAt || "")))[0];
  const tonySeat = pickSeat257("HR-TONY");
  const jeffSeat = pickSeat257("HQ-JEFF");
  if (!tonySeat || !jeffSeat) {
    await noteLoaderStatus("tonyBook257", { state: "waiting", detail: `seats not ready (HR-TONY: ${!!tonySeat}, HQ-JEFF: ${!!jeffSeat})` });
    return false;
  }
  const tonyId = tonySeat.userId, jeffId = jeffSeat.userId;
  await store().set(TONY_BOOK_FLAG_257, { claimedAt: nowIso(), done: false, running: true });

  // 1. The seat: nashville out, richmond + miami in — the
  // markets array only; the record as read is written back
  // whole, so pinHash/pinSalt/sharedBook ride untouched.
  const seatMarketsBefore = seatMarkets(tonySeat).map((m) => m.marketId);
  const markets = seatMarkets(tonySeat).filter((m) => m.marketId !== "nashville");
  for (const m of [{ marketId: "richmond", marketName: "Richmond" }, { marketId: "miami", marketName: "Miami" }]) {
    if (!markets.some((x) => x.marketId === m.marketId)) markets.push(m);
  }
  tonySeat.markets = markets;
  await store().set(`bdevrep:${tonyId}`, tonySeat);
  const tonyUser = await store().get(`user:${tonyId}`);
  if (tonyUser) {
    tonyUser.bizdevSeat = { active: true, marketId: tonySeat.marketId, marketName: tonySeat.marketName, repCode: tonySeat.repCode, markets: tonySeat.markets };
    await store().set(`user:${tonyId}`, tonyUser);
  }

  // 2. Nashville off Tony: his Nashville leads become Jeff's.
  let leads = await allLeads({ fresh: true });
  let nashvilleReassigned = 0;
  for (const lead of leads.filter((l) => l.marketId === "nashville" && l.assignedRepId === tonyId)) {
    lead.migratedFrom257 = { fromUserId: tonyId, fromRepCode: "HR-TONY", at: nowIso(), reason: "Build -257: Nashville leaves Tony's book (Jeff's order, 2026-11-25)" };
    lead.assignedRepId = jeffId;
    if (lead.attribution) lead.attribution = { ...lead.attribution, repCode: "HQ-JEFF" };
    await saveLead(lead);
    nashvilleReassigned += 1;
  }

  // 3 + 4. The pack loads (module-level literal requires
  // above; dedupe inside loadPack257).
  const hrRes = await loadPack257(tonySeat, TONY_PACK_HR_257, { marketId: "hampton-roads", marketName: "Hampton Roads" }, "HQ load (Build -257 HR build-out)");
  const richRes = await loadPack257(tonySeat, TONY_PACK_RICHMOND_257, { marketId: "richmond", marketName: "Richmond" }, "HQ load (Build -257 Richmond starter)");
  const miamiRes = await loadPack257(tonySeat, TONY_PACK_MIAMI_257, { marketId: "miami", marketName: "Miami" }, "HQ load (Build -257 Miami starter)");

  // 5. The approved scripts, stamped into every lead in
  // Tony's book as it now stands.
  leads = await allLeads({ fresh: true });
  const book = leads.filter((l) => leadInSeatBook(l, tonySeat));
  let scriptsStamped = 0;
  for (const lead of book) {
    const sc = scripts257(lead);
    lead.playbook = { ...(lead.playbook && typeof lead.playbook === "object" ? lead.playbook : {}), introEmail: sc.introEmail, followupEmail: sc.followupEmail };
    lead.scripts257 = { at: nowIso(), source: "Build -257 approved scripts (Jeff, 2026-11-25)" };
    await saveLead(lead);
    scriptsStamped += 1;
  }

  // 6. Proof: re-read the book and render one stamped
  // playbook per market the way Tony's lead page renders it.
  leads = await allLeads({ fresh: true });
  const bookNow = leads.filter((l) => leadInSeatBook(l, tonySeat));
  const tonyBookByMarket = {};
  for (const l of bookNow) tonyBookByMarket[l.marketId] = (tonyBookByMarket[l.marketId] || 0) + 1;
  const nashvilleTotal = leads.filter((l) => l.marketId === "nashville").length;
  const jeffNashvilleAfter = leads.filter((l) => l.marketId === "nashville" && leadInSeatBook(l, jeffSeat)).length;
  const samples = [];
  for (const mid of ["hampton-roads", "richmond", "miami"]) {
    const sample = bookNow.find((l) => l.marketId === mid && l.playbook && l.playbook.introEmail);
    if (!sample) { samples.push({ market: mid, ok: false, detail: "no stamped lead found" }); continue; }
    const rendered = repLeadPayload(sample, { full: true, viewerRepCode: "HR-TONY" });
    const intro = rendered && rendered.playbook && rendered.playbook.introEmail;
    const follow = rendered && rendered.playbook && rendered.playbook.followupEmail;
    const cityName = sample.marketName || mid;
    const wantSubject = `${possessive257(cityName)} first local influencer platform is about to launch`;
    const ok = !!(intro && follow
      && intro.subject === wantSubject
      && intro.body.includes(`magpielocal.com/${industryPage257(sample)}`)
      && intro.body.includes(`${cityName} is one of our first launch markets`)
      && follow.subject === `Re: ${wantSubject}`
      && follow.body.includes(`Founding spots in ${cityName} are open`)
      && !intro.body.includes("—") && !follow.body.includes("—"));
    samples.push({ market: mid, ok, leadId: sample.id, name: sample.name, subject: intro ? intro.subject : null });
  }
  const counts = {
    seatMarketsBefore, seatMarketsAfter: markets.map((m) => m.marketId),
    nashvilleReassigned, nashvilleTotal, jeffNashvilleAfter,
    tonyNashvilleAfter: tonyBookByMarket["nashville"] || 0,
    hrAdded: hrRes.added, hrSkippedExisting: hrRes.skipped, hrError: hrRes.error || null,
    richmondAdded: richRes.added, richmondSkippedExisting: richRes.skipped, richmondError: richRes.error || null,
    miamiAdded: miamiRes.added, miamiSkippedExisting: miamiRes.skipped, miamiError: miamiRes.error || null,
    tonyBookByMarket, scriptsStamped, samples,
    script3InKit: false,
    script3Note: "Seller Kit is a code constant (kitFor clones KIT per market); no per-rep loader-written kit surface exists, so Script 3 (the interested reply) was not placed. The one leftover, per the build brief.",
  };
  await store().set(TONY_BOOK_FLAG_257, { claimedAt: nowIso(), done: true, at: nowIso(), seatUserId: tonyId, ...counts });
  tonyBookDone257 = true;
  await noteLoaderStatus("tonyBook257", { state: "done", detail: "Tony's book rebuilt: Nashville off, Hampton Roads built out, Richmond + Miami loaded, approved scripts stamped into his book", ...counts });
  await logEvent({ type: "bdev_tony_book_257", actorId: null, actorRole: "system", subjectId: tonyId, market: "Hampton Roads", data: counts });
  return true;
}, tonyBookFlight257, "tonyBook257");

// ---------------- Build -258: Tony's book, completed (2026-11-25) ----------------
// The -257 loader's production run (2026-11-25 19:00-19:01
// ET, recorded in its loader status) landed the seat edit
// (Nashville off, Richmond + Miami on), closed Tony's
// Nashville door (production held NO Nashville leads
// assigned to Tony — since the shared-books unification
// his Nashville access was the shared door alone, and all
// 76 stored Nashville records sit with Jeff), and stamped
// the scripts into his Hampton Roads book — but its three
// data packs read as "missing or unreadable": the loader
// required them through a variable, which Netlify's
// bundler cannot trace, so the JSON never shipped in the
// function bundle. The local fixture runs unbundled and
// could not see it. This completion pass, in the same
// established pattern (claimed-flag guarded, single-flight,
// chains -257 first):
//   1. Re-checks the seat (the -257 end state; the same
//      in-place markets edit if it ever differs — pinHash
//      and every other field ride untouched) and re-runs
//      the Nashville reassignment sweep (a no-op when
//      production's door-only shape holds).
//   2. Loads the three packs from the module-level literal
//      requires (loadPack257 dedupes by business identity,
//      so Hampton Roads converges on the 82-business list
//      and Richmond + Miami load in full).
//   3. Re-stamps the approved scripts into every lead in
//      Tony's book (idempotent — identical content) and
//      re-runs the rendered proof (one playbook per market
//      through repLeadPayload), recording the counts in
//      the flag and the loader status.
// Store cost: the same bounded prefix lists as -257;
// writes happen once ever, behind the done flag.
const TONY_BOOK_FLAG_258 = "config:bdevTonyBook258";
let tonyBookDone258 = false;
const tonyBookFlight258 = {};
const maybeTonyBook258 = singleFlight(async function () {
  if (tonyBookDone258) return true;
  const flag = await store().get(TONY_BOOK_FLAG_258);
  if (flag && flag.done) {
    tonyBookDone258 = true;
    await noteLoaderStatus("tonyBook258", { state: "done", detail: "Tony book completion flag done", tonyBookByMarket: flag.tonyBookByMarket || null, scriptsStamped: flag.scriptsStamped != null ? flag.scriptsStamped : null });
    return true;
  }
  await maybeTonyBook257(); // the -257 pass first (flag-gated no-op once done)
  const seatRows = (await store().list("bdevrep:")).map((r) => r.value).filter(Boolean);
  const pickSeat258 = (code) => seatRows.filter((s) => s.active && s.repCode === code)
    .sort((a, b) => String(a.assignedAt || "").localeCompare(String(b.assignedAt || "")))[0];
  const tonySeat = pickSeat258("HR-TONY");
  const jeffSeat = pickSeat258("HQ-JEFF");
  if (!tonySeat || !jeffSeat) {
    await noteLoaderStatus("tonyBook258", { state: "waiting", detail: `seats not ready (HR-TONY: ${!!tonySeat}, HQ-JEFF: ${!!jeffSeat})` });
    return false;
  }
  const tonyId = tonySeat.userId, jeffId = jeffSeat.userId;
  await store().set(TONY_BOOK_FLAG_258, { claimedAt: nowIso(), done: false, running: true });

  // 1. Seat + Nashville sweeps (the -257 steps, idempotent).
  const seatMarketsBefore = seatMarkets(tonySeat).map((m) => m.marketId);
  const markets = seatMarkets(tonySeat).filter((m) => m.marketId !== "nashville");
  for (const m of [{ marketId: "richmond", marketName: "Richmond" }, { marketId: "miami", marketName: "Miami" }]) {
    if (!markets.some((x) => x.marketId === m.marketId)) markets.push(m);
  }
  if (JSON.stringify(markets.map((m) => m.marketId)) !== JSON.stringify(seatMarketsBefore)) {
    tonySeat.markets = markets;
    await store().set(`bdevrep:${tonyId}`, tonySeat);
    const tonyUser = await store().get(`user:${tonyId}`);
    if (tonyUser) {
      tonyUser.bizdevSeat = { active: true, marketId: tonySeat.marketId, marketName: tonySeat.marketName, repCode: tonySeat.repCode, markets: tonySeat.markets };
      await store().set(`user:${tonyId}`, tonyUser);
    }
  }
  let leads = await allLeads({ fresh: true });
  let nashvilleReassigned = 0;
  for (const lead of leads.filter((l) => l.marketId === "nashville" && l.assignedRepId === tonyId)) {
    lead.migratedFrom257 = { fromUserId: tonyId, fromRepCode: "HR-TONY", at: nowIso(), reason: "Build -258 completion: Nashville leaves Tony's book (Jeff's order, 2026-11-25)" };
    lead.assignedRepId = jeffId;
    if (lead.attribution) lead.attribution = { ...lead.attribution, repCode: "HQ-JEFF" };
    await saveLead(lead);
    nashvilleReassigned += 1;
  }

  // 2. The pack loads, from the literal requires this time.
  const hrRes = await loadPack257(tonySeat, TONY_PACK_HR_257, { marketId: "hampton-roads", marketName: "Hampton Roads" }, "HQ load (Build -258 HR build-out)");
  const richRes = await loadPack257(tonySeat, TONY_PACK_RICHMOND_257, { marketId: "richmond", marketName: "Richmond" }, "HQ load (Build -258 Richmond starter)");
  const miamiRes = await loadPack257(tonySeat, TONY_PACK_MIAMI_257, { marketId: "miami", marketName: "Miami" }, "HQ load (Build -258 Miami starter)");

  // 3. Scripts re-stamped across the whole book, then proof.
  leads = await allLeads({ fresh: true });
  const book = leads.filter((l) => leadInSeatBook(l, tonySeat));
  let scriptsStamped = 0;
  for (const lead of book) {
    const sc = scripts257(lead);
    lead.playbook = { ...(lead.playbook && typeof lead.playbook === "object" ? lead.playbook : {}), introEmail: sc.introEmail, followupEmail: sc.followupEmail };
    lead.scripts258 = { at: nowIso(), source: "Build -258 completion: approved scripts (Jeff, 2026-11-25)" };
    await saveLead(lead);
    scriptsStamped += 1;
  }
  leads = await allLeads({ fresh: true });
  const bookNow = leads.filter((l) => leadInSeatBook(l, tonySeat));
  const tonyBookByMarket = {};
  for (const l of bookNow) tonyBookByMarket[l.marketId] = (tonyBookByMarket[l.marketId] || 0) + 1;
  const nashvilleTotal = leads.filter((l) => l.marketId === "nashville").length;
  const jeffNashvilleAfter = leads.filter((l) => l.marketId === "nashville" && leadInSeatBook(l, jeffSeat)).length;
  const samples = [];
  for (const mid of ["hampton-roads", "richmond", "miami"]) {
    const sample = bookNow.find((l) => l.marketId === mid && l.playbook && l.playbook.introEmail);
    if (!sample) { samples.push({ market: mid, ok: false, detail: "no stamped lead found" }); continue; }
    const rendered = repLeadPayload(sample, { full: true, viewerRepCode: "HR-TONY" });
    const intro = rendered && rendered.playbook && rendered.playbook.introEmail;
    const follow = rendered && rendered.playbook && rendered.playbook.followupEmail;
    const cityName = sample.marketName || mid;
    const wantSubject = `${possessive257(cityName)} first local influencer platform is about to launch`;
    const ok = !!(intro && follow
      && intro.subject === wantSubject
      && intro.body.includes(`magpielocal.com/${industryPage257(sample)}`)
      && intro.body.includes(`${cityName} is one of our first launch markets`)
      && follow.subject === `Re: ${wantSubject}`
      && follow.body.includes(`Founding spots in ${cityName} are open`)
      && !intro.body.includes("—") && !follow.body.includes("—"));
    samples.push({ market: mid, ok, leadId: sample.id, name: sample.name, subject: intro ? intro.subject : null });
  }
  const counts = {
    seatMarketsBefore, seatMarketsAfter: seatMarkets(tonySeat).map((m) => m.marketId),
    nashvilleReassigned, nashvilleTotal, jeffNashvilleAfter,
    tonyNashvilleAfter: tonyBookByMarket["nashville"] || 0,
    hrAdded: hrRes.added, hrSkippedExisting: hrRes.skipped, hrError: hrRes.error || null,
    richmondAdded: richRes.added, richmondSkippedExisting: richRes.skipped, richmondError: richRes.error || null,
    miamiAdded: miamiRes.added, miamiSkippedExisting: miamiRes.skipped, miamiError: miamiRes.error || null,
    tonyBookByMarket, scriptsStamped, samples,
  };
  await store().set(TONY_BOOK_FLAG_258, { claimedAt: nowIso(), done: true, at: nowIso(), seatUserId: tonyId, ...counts });
  tonyBookDone258 = true;
  await noteLoaderStatus("tonyBook258", { state: "done", detail: "Tony's book completed: the three packs loaded from literal requires, scripts re-stamped, Nashville still 0", ...counts });
  await logEvent({ type: "bdev_tony_book_258", actorId: null, actorRole: "system", subjectId: tonyId, market: "Hampton Roads", data: counts });
  return true;
}, tonyBookFlight258, "tonyBook258");

// The daily sweep (POST /admin/bdev/sweep): one alarm record per
// rep per day while follow-ups sit overdue (same-day overwrite =
// idempotent), plus Monday scoreboards for the week just ended.
async function runBizdevSweep(opts) {
  const now = opts && opts.now ? new Date(opts.now) : new Date();
  const today = now.toISOString().slice(0, 10);
  const seats = (await listPrefix170("bdevrep:")).filter((v) => v && v.active);
  let alarmsWritten = 0, scoreboardsWritten = 0;
  for (const seat of seats) {
    const leads = (await leadsOfMarket(seat.marketId)).filter((l) => leadInSeatBook(l, seat));
    const overdue = leads
      .filter((l) => l.nextAction && l.nextAction.date && l.nextAction.date < today
        && !QUEUE_CLOSED_STAGES.includes(l.stage)
        && !(l.flags && (l.flags.doNotContact || l.flags.jeffHandles)))
      .sort((a, b) => String(a.nextAction.date).localeCompare(String(b.nextAction.date)));
    if (overdue.length) {
      await store().set(`bdevalarm:${seat.userId}:${today}`, {
        repId: seat.userId, marketId: seat.marketId, date: today,
        items: overdue.map((l) => ({ leadId: l.id, name: l.name, dueDate: l.nextAction.date })),
        createdAt: now.toISOString(),
      });
      alarmsWritten += 1;
    }
    if (now.getUTCDay() === 1) {
      const { monday } = weekWindow(now);
      const existed = await store().get(scoreKey161(seat, monday));
      await computeScoreboard(seat, now);
      if (!existed) scoreboardsWritten += 1;
    }
  }
  return { seats: seats.length, alarmsWritten, scoreboardsWritten };
}

// The rep Home payload, factored out of the route so HQ's
// read-only preview (Build -157) renders EXACTLY what the rep
// sees. opts.lazyScoreboard === false (the preview) suppresses
// the one write this builder can make — the Monday scoreboard
// generation — keeping preview paths write-free.
async function buildRepHome157(seat, user, opts) {
  // Build -170: the four independent reads run together
  // instead of one after another (they shared the memoized
  // lists either way; this just stops serializing the rest).
  const [plan, progress, leads] = await Promise.all([
    dayPlan(seat),
    marketProgress(seat.marketId),
    leadsOfMarket(seat.marketId).then((rows) => rows.filter((l) => leadInSeatBook(l, seat))),
  ]);
  const today = todayStr();
  const followUps = leads
    // Build -188 (PL-21): held leads are not due follow-ups
    // either — same exclusion as the route.
    .filter((l) => l.nextAction && l.nextAction.date && l.nextAction.date <= today && !["Said no", "Not a fit"].includes(l.stage) && !(l.flags && l.flags.categoryHold))
    .sort((a, b) => String(a.nextAction.date).localeCompare(String(b.nextAction.date)))
    .map((l) => repLeadPayload(l));
  const newLeads = leads.filter((l) => l.isNewForRep).map((l) => repLeadPayload(l));
  const logs = (await listPrefix170("bdevlog:")).filter((v) => v && v.repId === seat.userId);
  const weekAgo = addDaysStr(today, -6);
  const visitsThisWeek = logs.filter((v) => v.visitAt && v.visitAt.slice(0, 10) >= weekAgo && v.outcome).length;
  const money = await moneyFor(seat.userId, seat.marketId);
  const unfinished = logs.filter((v) => v.open).map((v) => ({ logId: v.id, leadId: v.leadId, visitAt: v.visitAt }));
  const firstStop = plan.stops.find((s) => !logs.some((v) => v.leadId === s.id && v.visitAt && v.visitAt.slice(0, 10) === today && v.outcome));
  const brief = [];
  brief.push(plan.zoneLabel ? `Today: ${plan.zoneLabel}. ${plan.totalCount} stop${plan.totalCount === 1 ? "" : "s"}.` : "No visits planned today — pick a neighborhood or check new leads.");
  if (firstStop) brief.push(`First: ${firstStop.shortName || firstStop.name}${firstStop.dmName ? ` — ask for ${firstStop.dmName}` : ""}.`);
  brief.push(followUps.length ? `${followUps.length} follow-up${followUps.length === 1 ? "" : "s"} due.` : "No follow-ups due.");
  const bench = await benchCreators157(seat.marketId);
  const queue = buildQueue157(leads, bench).slice(0, 8);
  const alarms = alarmsFor157(leads);
  if (!opts || opts.lazyScoreboard !== false) {
    if (new Date().getUTCDay() === 1) await computeScoreboard(seat, new Date());
  }
  const scoreboard = await latestScoreboard157(seat.userId, seat.marketId);
  return {
    rep: { firstName: String(user.name || "").split(" ")[0] || "Rep", marketName: seat.marketName, marketId: seat.marketId, markets: seatMarkets(seat), hqSeat: !!seat.hqSeat, repCode: seat.repCode, seatState: seat.seatState, pinSet: !!seat.pinHash },
    date: today, brief,
    plan: { zoneLabel: plan.zoneLabel, stops: plan.stops, doneCount: plan.doneCount, totalCount: plan.totalCount, clusters: plan.clusters, onHold: plan.onHold || [] },
    followUps, newLeads, progress,
    numbers: { claimedThisMonth: leads.filter((l) => l.founding && l.founding.claimedAt && monthOf(l.founding.claimedAt) === monthOf(nowIso())).length, visitsThisWeek, moneyBuilding: money.accrued },
    unfinished,
    alarms, queue, scoreboard,
  };
}

// The My Money payload, factored out of the route for the same
// preview-reuse reason as buildRepHome157. Read-only.
async function moneyPayload157(seat) {
  const money = await moneyFor(seat.userId, seat.marketId);
  const leads = (await leadsOfMarket(seat.marketId)).filter((l) => leadInSeatBook(l, seat));
  const pipeline = leads.filter((l) => (l.founding && (l.founding.status === "Claimed" || l.founding.status === "Confirmed")) || (l.stage || "").startsWith("Very interested"))
    .map((l) => ({ name: l.name, status: l.founding && l.founding.status !== "Not claimed" ? l.founding.status : "Interested", plan: (l.founding && l.founding.planInterest) || null, claimedAt: (l.founding && l.founding.claimedAt) || null }));
  const pipelineValue = pipeline.reduce((n, p) => n + (p.plan || BLENDED_MONTHLY) * 0.25, 0);
  const nextTier = money.rateNow.kept < 25
    ? { at: 25, rate: 30, have: money.rateNow.kept }
    : money.rateNow.kept < 75 ? { at: 75, rate: 35, have: money.rateNow.kept } : null;
  return {
    money: {
      accrued: money.accrued, ratePct: Math.round(money.rateNow.rate * 100), kept: money.rateNow.kept,
      shrank: money.rateNow.shrank, kicked: money.rateNow.kicked,
      newThisMonth: newActivationsIn((await activationsOf(seat.userId, seat.marketId)).filter((a) => a.direct), monthOf(nowIso())).length,
      vesting: money.vesting, perBusiness: money.perBusiness, residualCount: money.residualCount,
    },
    pipeline, pipelineMonthlyIfActive: Math.round(pipelineValue * 100) / 100,
    nextTier, seatState: seat.seatState, warningMonth: seat.warningMonth || null, atRisk: seat.atRisk || null,
    // Build -161: Jeff's HQ seat reads its own book here — the
    // client labels it as his and drops the commission framing.
    hqSeat: !!seat.hqSeat, marketName: seat.marketName, seat: seatSummary(seat),
  };
}

async function previewSeat157(repId) {
  const seat = repId ? await store().get(`bdevrep:${repId}`) : null;
  return seat && seat.active ? seat : null;
}
async function userRecord157(userId) {
  if (deps.allUsers) {
    const users = await deps.allUsers();
    const u = (users || []).find((x) => x && x.id === userId);
    if (u) return u;
  }
  return (await store().get(`user:${userId}`)) || { id: userId, name: "" };
}

// ---------------- rep API ----------------

async function repSeatOrErr(user) {
  const seat = await seatOf(user);
  if (!seat) return { error: err(403, "No biz dev seat on this account.") };
  return { seat };
}

async function handleBizdevApi({ user, seg, method, event, query }) {
  // Public founding claim (no auth): POST /bdev/claim
  if (method === "POST" && seg[1] === "claim" && seg.length === 2) return publicClaim(event);
  // Public claim-page prefill: the business name behind a rep's
  // claim link (the rep handed this link to that business).
  if (method === "GET" && seg[1] === "claim-info" && seg.length === 2) {
    const lead = await getLead(String((query && query.lead) || ""));
    if (!lead) return json(200, { businessName: null });
    return json(200, { businessName: lead.name, marketName: lead.marketName || "Hampton Roads" });
  }

  if (!user) return err(401, "Sign in first.");
  const { seat, error } = await repSeatOrErr(user);
  if (error) return error;
  const b = method === "POST" ? parseBody(event) : {};

  // Build -161: a multi-market seat picks its working city with
  // ?mkt= (or body mkt), validated against the seat's own markets
  // here in the data layer — a market the seat doesn't hold does
  // not exist for this session. The PIN block below still uses the
  // real seat record (one PIN per person, every city).
  const reqMkt161 = String((query && query.mkt) || b.mkt || "");
  let effSeat = seat;
  if (reqMkt161 && reqMkt161 !== effSeat.marketId) {
    effSeat = effectiveSeat(seat, reqMkt161);
    if (!effSeat) return err(400, "That city isn't in your book.");
  }
  // Build -161 fix: the working city is a SEAT-level preference,
  // not a per-device one — a rep who flips to Nashville at the
  // desk finds Nashville on the phone. An explicit ?mkt= (already
  // validated against the seat's own markets above) is
  // remembered on the seat record; a request with no ?mkt=
  // falls back to the remembered city, validated the same way.
  if (reqMkt161 && seatHasMarket(seat, reqMkt161)) {
    if (seat.lastMarketId !== reqMkt161) {
      seat.lastMarketId = reqMkt161;
      await store().set(`bdevrep:${seat.userId}`, seat);
    }
  }
  // Build -188 (PL-07): the remembered-city fallback is GONE.
  // It made a rep whose home market is Hampton Roads land on
  // Nashville forever (the last city he ever peeked at), with
  // his home book unreachable in the rendered flow. A request
  // with no explicit ?mkt= now always means the seat's HOME
  // market; switching is an in-session act (the city chips),
  // never a silent inheritance from a past session.

  // Partner Sales Kit (Build -331): the rep's slice of the kit.
  // Scoped to the seat's own markets server-side; the picker
  // offers the seat's own book leads plus real business records
  // in those markets. The kit module does the matching against
  // real creator records; this block only lends it the seat's
  // scope and the lead book.
  if (seg[1] === "saleskit") {
    const seatMarkets331 = seatMarkets(seat).map((m) => m.marketName).filter(Boolean);
    return saleskit331.handleSalesKit331({
      user, seg: seg.slice(2), method, body: b, role: "bizdev",
      scope: { markets: seatMarkets331.length ? seatMarkets331 : [effSeat.marketName].filter(Boolean) },
      deps: {
        allUsers: async () => (await store().list("user:")).map((r) => r.value).filter((u) => u && !u.accountDeleted),
        leads: async () => allLeads(),
      },
    });
  }

  // GET /bdev/home — the payload builder is shared with HQ's
  // read-only preview (buildRepHome157); behavior is unchanged
  // apart from the Build -157 additions (alarms, queue, scoreboard).
  if (method === "GET" && seg[1] === "home" && seg.length === 2) {
    return json(200, await buildRepHome157(effSeat, user));
  }

  // GET /bdev/queue — the priority queue over the rep's own book.
  if (method === "GET" && seg[1] === "queue" && seg.length === 2) {
    const book = (await leadsOfMarket(effSeat.marketId)).filter((l) => leadInSeatBook(l, seat));
    const bench = await benchCreators157(effSeat.marketId);
    return json(200, { queue: buildQueue157(book, bench) });
  }

  // GET /bdev/trips — the same actionable book, grouped into
  // drive areas (neighborhoods) so a trip never crisscrosses.
  if (method === "GET" && seg[1] === "trips" && seg.length === 2) {
    const book = (await leadsOfMarket(effSeat.marketId)).filter((l) => leadInSeatBook(l, seat));
    const bench = await benchCreators157(effSeat.marketId);
    return json(200, { trips: buildTrips157(book, bench) });
  }

  // GET /bdev/leads?q=&filter=&city=&neighborhood=
  if (method === "GET" && seg[1] === "leads" && seg.length === 2) {
    let leads = (await leadsOfMarket(effSeat.marketId)).filter((l) => leadInSeatBook(l, seat));
    // Build -157: filter facets come from the rep's whole book
    // (before any filter), so the pickers never narrow themselves
    // away. City + neighborhood are plain equality filters.
    const facets = {
      cities: [...new Set(leads.map((l) => l.city || "").filter(Boolean))].sort(),
      neighborhoods: [...new Map(leads.filter((l) => l.neighborhood).map((l) => [`${l.neighborhood}|${l.city || ""}`, { name: l.neighborhood, city: l.city || "" }])).values()]
        .sort((a, b) => a.name.localeCompare(b.name)),
      // Build -170 CRM: category + status facets over the same
      // whole book, so the find-by pickers never narrow away.
      categories: [...new Set(leads.map((l) => l.category || "").filter(Boolean))].sort(),
      statuses: STATUSES.slice(),
    };
    const cityF = String((query && query.city) || "");
    const nbF = String((query && query.neighborhood) || "");
    if (cityF) leads = leads.filter((l) => (l.city || "") === cityF);
    if (nbF) leads = leads.filter((l) => (l.neighborhood || "") === nbF);
    // Build -170 CRM: find by category and by status too.
    const catF = String((query && query.category) || "");
    const statusF = String((query && query.status) || "");
    if (catF) leads = leads.filter((l) => (l.category || "") === catF);
    if (statusF) leads = leads.filter((l) => statusOf(l) === statusF);
    const q = String((query && query.q) || "").toLowerCase();
    const filter = String((query && query.filter) || "all");
    const today = todayStr();
    if (q) leads = leads.filter((l) => [l.name, l.neighborhood, l.category, l.dmName].join(" ").toLowerCase().includes(q));
    if (filter === "due") leads = leads.filter((l) => l.nextAction && l.nextAction.date && l.nextAction.date <= today);
    else if (filter === "notvisited") leads = leads.filter((l) => l.stage === "Not visited yet");
    else if (filter === "thinking") leads = leads.filter((l) => ["Talked — needs to think", "Talked — wants a follow-up", "Visited — owner not in"].includes(l.stage));
    else if (filter === "claimed") leads = leads.filter((l) => l.stage === STAGE_CLAIMED);
    else if (filter === "checked") leads = leads.filter((l) => l.hqDecision && l.hqDecision.decision === "rejected");
    // Build -210 (item 41): one business, one row in the rep's
    // book too — the same dedupeLeads210 basis as HQ's surfaces.
    leads = dedupeLeads210(leads);
    leads.sort((a, b) => String((a.nextAction && a.nextAction.date) || "9999").localeCompare(String((b.nextAction && b.nextAction.date) || "9999")));
    // Viewing the list clears the "new" badge.
    for (const l of leads) if (l.isNewForRep) { l.isNewForRep = false; await saveLead(l); }
    return json(200, { leads: leads.map((l) => repLeadPayload(l)), facets, seat: seatSummary(effSeat) });
  }

  // POST /bdev/leads — rep adds a lead (work now, counts after Jeff approves)
  if (method === "POST" && seg[1] === "leads" && seg.length === 2) {
    const name = String(b.name || "").trim();
    if (!name) return err(400, "The business needs a name.");
    if (!CATEGORIES.includes(b.category)) return err(400, "Pick the business kind from the list.");
    const candidate = {
      marketId: effSeat.marketId, name, neighborhood: String(b.neighborhood || "").trim(),
      phone1: b.phone || null, instagram: b.instagram || null, email: b.email || null,
    };
    const marketLeads = await leadsOfMarket(effSeat.marketId, { fresh: true });
    const global = await allLeads({ fresh: true });
    const dup = await dupCheck(marketLeads, global, candidate, null);
    if (dup.hard) {
      if (dup.inMarket && leadInSeatBook(dup.hard, seat)) return json(200, { duplicate: "own", leadId: dup.hard.id, message: "This business is already in your book." });
      return json(200, { duplicate: "taken", message: "This business is already on Magpie — Jeff's team has it." });
    }
    if (dup.soft) {
      return json(200, { duplicate: "soft", message: "A business with this name is already in this neighborhood. If it's the same one, open that record. If it's a different business, Jeff will check it.", existingId: dup.soft.id });
    }
    const lead = {
      id: uuid(), marketId: effSeat.marketId, marketName: effSeat.marketName, locationId: uuid(), masterId: null,
      assignedRepId: seat.userId, source: "Added by rep", championName: null,
      name, shortName: null, category: b.category, subType: String(b.subType || ""),
      neighborhood: candidate.neighborhood, city: String(b.city || ""), address: b.address || null, website: null,
      dmName: String(b.contactName || "").trim() || null, dmRole: null, dmRoleLabel: String(b.contactRole || "").trim() || null, secondContact: null, usuallyHere: null,
      repNotes: String(b.notes || "").trim() || null,
      phone1: candidate.phone1, phone1Verify: false, phone1Note: null, phone2: null, phone2Verify: false, phone2Note: null,
      email: candidate.email, instagram: candidate.instagram,
      hqTier: "B", flags: { doNotContact: false, jeffHandles: false, chain: false },
      stage: "Not visited yet", stageHistory: [{ stage: "Not visited yet", at: nowIso(), by: "Rep added" }],
      founding: { status: "Not claimed", claimedAt: null, claimedVia: null, confirmedAt: null, planInterest: null },
      attribution: { repCode: seat.repCode, firstTouchAt: null, source: "Added by rep" },
      nextAction: { type: "Visit", date: null, what: "First visit" }, lastTouch: null,
      pendingApproval: true, hqDecision: null, isNewForRep: false,
      // Shared books (2026-11-12): a lead either man adds by
      // hand in a shared market joins the shared book at birth,
      // so the other sees it in his list the same moment.
      ...(seat.sharedBook && SHARED_MARKETS.includes(effSeat.marketId) ? { sharedBook: true, sharedGroup: SHARED_GROUP } : {}),
      createdAt: nowIso(), updatedAt: nowIso(),
    };
    lead.masterId = lead.id;
    const dncHit = await dncHitFor(lead, await dncRecords());
    if (dncHit) lead.flags.doNotContact = true;
    await store().set(`bdevlead:${lead.id}`, lead);
    await logCapture({ type: "bdev_lead_added", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: { source: "Added by rep" } });
    return json(200, { lead: repLeadPayload(lead, { full: true, viewerRepCode: seat.repCode }) });
  }

  // Build -170 CRM: the rolodex (contacts) — lead contacts read
  // from the lead records plus contacts the seller adds by hand.
  if (seg[1] === "contacts" && seg.length === 2) {
    if (method === "GET") {
      const all = await rolodexEntries170(seat.userId, seat);
      const cities = [...new Set(all.map((c) => c.city).filter(Boolean))].sort();
      const q = String((query && query.q) || "").toLowerCase();
      const cityF = String((query && query.city) || "");
      let contacts = all;
      if (cityF) contacts = contacts.filter((c) => c.city === cityF);
      if (q) contacts = contacts.filter((c) => [c.name, c.business, c.city, c.role].join(" ").toLowerCase().includes(q));
      // Build -188 (PL-20): the count, with its makeup, computed
      // over the UNFILTERED rolodex so the header always
      // reconciles with the book (Manage's lead count).
      const bizIds = new Set(all.filter((c) => c.source === "lead").map((c) => c.leadId));
      const summary = {
        businesses: bizIds.size,
        people: all.filter((c) => c.kind === "person").length,
        secondContacts: all.filter((c) => c.kind === "second").length,
        businessContacts: all.filter((c) => c.kind === "business").length,
        added: all.filter((c) => c.source === "added").length,
        total: all.length,
      };
      return json(200, { contacts, cities, summary });
    }
    if (method === "POST") {
      const name = String(b.name || "").trim();
      if (!name) return err(400, "The contact needs a name.");
      const rec = {
        id: uuid(), ownerId: seat.userId,
        name: name.slice(0, 80), business: String(b.business || "").trim().slice(0, 120),
        role: String(b.role || "").trim().slice(0, 60), email: String(b.email || "").trim().slice(0, 120),
        phone: String(b.phone || "").trim().slice(0, 40), city: String(b.city || "").trim().slice(0, 60),
        notes: String(b.notes || "").trim().slice(0, 500),
        createdAt: nowIso(), updatedAt: nowIso(),
      };
      await store().set(`bdevcontact:${rec.id}`, rec);
      return json(201, { contact: rec });
    }
  }
  if (method === "POST" && seg[1] === "contacts" && seg.length === 3) {
    const rec = await store().get(`bdevcontact:${seg[2]}`);
    if (!rec || rec.ownerId !== seat.userId) return err(404, "That contact isn't in your rolodex.");
    for (const k of ["name", "business", "role", "email", "phone", "city", "notes"]) {
      if (b[k] !== undefined) rec[k] = String(b[k] || "").trim().slice(0, k === "notes" ? 500 : 120);
    }
    if (!rec.name) return err(400, "The contact needs a name.");
    rec.updatedAt = nowIso();
    await store().set(`bdevcontact:${rec.id}`, rec);
    return json(200, { contact: rec });
  }

  // Build -170 CRM: orders a seller records by hand. Display and
  // record only — no payment processing, no comp math (the
  // locked comp rules read activations, never these records).
  if (seg[1] === "orders" && seg.length === 2) {
    if (method === "GET") return json(200, { orders: await ordersOf170(seat.userId) });
    if (method === "POST") {
      const businessName = String(b.businessName || "").trim();
      if (!businessName) return err(400, "The order needs the business name.");
      const plan = [199, 349, 599].includes(Number(b.plan)) ? Number(b.plan) : null;
      const rec = {
        id: uuid(), ownerId: seat.userId, leadId: b.leadId ? String(b.leadId) : null,
        businessName: businessName.slice(0, 120), plan,
        date: String(b.date || "").slice(0, 10) || todayStr(),
        notes: String(b.notes || "").trim().slice(0, 500),
        createdAt: nowIso(),
      };
      await store().set(`bdevorder:${rec.id}`, rec);
      return json(201, { order: rec });
    }
  }

  // Lead-scoped routes
  if (seg[1] === "leads" && seg.length >= 3) {
    const lead = await getLead(seg[2]);
    if (!lead || lead.marketId !== effSeat.marketId) return err(404, "Not in your market — ask HQ.");
    if (!leadInSeatBook(lead, seat)) return err(404, "That lead isn't in your book.");

    if (method === "GET" && seg.length === 3) {
      const logs = await allLogs(lead.id);
      return json(200, { lead: repLeadPayload(lead, { full: true, viewerRepCode: seat.repCode }), logs: logs.filter((v) => v.outcome || v.type === "price_shown" || v.type === "show_session").slice(-20) });
    }

    // POST /bdev/leads/:id/work-claim + /work-release — the
    // shared-book work claim (2026-11-12): either man stakes an
    // unclaimed business with one action; the badge (claimedBy +
    // claimedAt) is on the shared record, so the other sees it
    // in list and detail the moment it lands. Claiming NEVER
    // hides the business from the other — both keep full read
    // and write. Only the claimer can release their own claim.
    if (method === "POST" && seg[3] === "work-claim") {
      const wc = workClaimOf(lead);
      if (wc && wc.byUserId !== seat.userId) {
        return json(409, { error: `${wc.byName || wc.byRepCode} is already working this one.`, workClaim: { byName: wc.byName, byRepCode: wc.byRepCode, at: wc.at } });
      }
      if (!wc) {
        lead.workClaim = { byUserId: seat.userId, byName: String(user.name || "").trim() || seat.repCode, byRepCode: seat.repCode, at: nowIso() };
        await saveLead(lead);
        await logEvent({ type: "bdev_work_claimed", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: { business: lead.name, repCode: seat.repCode } });
      }
      return json(200, { ok: true, lead: repLeadPayload(lead, { full: true, viewerRepCode: seat.repCode }) });
    }
    if (method === "POST" && seg[3] === "work-release") {
      const wc = workClaimOf(lead);
      if (wc && wc.byUserId !== seat.userId) return err(403, `Only ${wc.byName || wc.byRepCode} can release their claim on this one.`);
      if (wc) {
        lead.workClaim = null;
        await saveLead(lead);
        await logEvent({ type: "bdev_work_released", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: { business: lead.name, repCode: seat.repCode } });
      }
      return json(200, { ok: true, lead: repLeadPayload(lead, { full: true, viewerRepCode: seat.repCode }) });
    }

    // POST /bdev/leads/:id/status — the official status control
    // (Build -157). Distinct from the stage machine: the stage
    // still moves only by logging outcomes; this is the short
    // status list HQ rolls up.
    if (method === "POST" && seg[3] === "status") {
      const status = String(b.status || "");
      if (!STATUSES.includes(status)) return err(400, "Pick a status from the list.");
      // History is rep-facing: record the actor's NAME, never
      // the raw user id (a UUID rendered on the lead page in
      // the -161 rendered QA). Older entries already carrying
      // an id are hidden client-side.
      await setLeadStatus(lead, status, String(user.name || "").trim() || seat.repCode || "Rep");
      return json(200, { ok: true, lead: repLeadPayload(lead, { full: true, viewerRepCode: seat.repCode }) });
    }

    if (method === "POST" && seg[3] === "checkin") {
      const open = { id: uuid(), leadId: lead.id, repId: seat.userId, marketId: effSeat.marketId, type: "visit", visitAt: nowIso(), createdAt: nowIso(), open: true, outcome: null };
      await store().set(`bdevlog:${open.id}`, open);
      return json(200, { logId: open.id, visitAt: open.visitAt });
    }

    if (method === "POST" && seg[3] === "log") {
      const outcome = String(b.outcome || "");
      if (!OUTCOMES.includes(outcome)) return err(400, "Pick what happened.");
      if (!b.spokeWith) return err(400, "Say who you talked to.");
      const logs = await allLogs(lead.id);
      // Offline retries carry a client uid — a log that already
      // landed is returned, never doubled.
      if (b.clientUid) {
        const dupe = logs.find((v) => v.clientUid === String(b.clientUid) && v.repId === seat.userId);
        if (dupe) return json(200, { ok: true, message: "Logged.", lead: repLeadPayload(lead, { full: true, viewerRepCode: seat.repCode }), deduped: true });
      }
      let log = logs.find((v) => v.open && v.repId === seat.userId);
      if (!log) log = { id: uuid(), leadId: lead.id, repId: seat.userId, marketId: effSeat.marketId, type: "visit", visitAt: b.visitAt || nowIso(), createdAt: nowIso() };
      log.open = false;
      log.outcome = outcome;
      log.spokeWith = String(b.spokeWith);
      log.spokeName = b.spokeName ? String(b.spokeName).slice(0, 80) : null;
      log.interest = b.interest || null;
      log.objections = Array.isArray(b.objections) ? b.objections.filter((o) => OBJECTIONS.includes(o)) : [];
      log.catsWanted = Array.isArray(b.catsWanted) ? b.catsWanted.filter((c) => WANT_CATS.includes(c)) : [];
      log.supplyGap = b.supplyGap ? String(b.supplyGap).slice(0, 200) : null;
      log.competitor = COMPETITORS.includes(b.competitor) ? b.competitor : null;
      log.referral = b.referral ? String(b.referral).slice(0, 120) : null;
      log.saidWords = b.saidWords ? String(b.saidWords).slice(0, 1000) : null;
      log.walkInIntel = b.walkInIntel ? String(b.walkInIntel).slice(0, 1000) : null;
      log.visitType = ["In person", "Call", "Text", "Email", "Intro by someone"].includes(b.visitType) ? b.visitType : "In person";
      log.hasPhoto = !!b.hasPhoto;
      if (b.clientUid) log.clientUid = String(b.clientUid).slice(0, 60);
      if (b.photoData && typeof b.photoData === "string" && b.photoData.length < 900000) {
        await store().set(`bdevphoto:${lead.id}`, { dataBase64: b.photoData, contentType: String(b.photoType || "image/jpeg"), at: nowIso(), by: seat.userId });
        log.hasPhoto = true;
        lead.hasStorefrontPhoto = true;
      }
      log.syncedAt = nowIso();
      await store().set(`bdevlog:${log.id}`, log);

      // Stage machine — the rep never edits the stage by hand.
      const fromStage = lead.stage;
      const toStage = OUTCOME_STAGE[outcome];
      if (toStage && toStage !== fromStage) {
        lead.stage = toStage;
        lead.stageHistory = [...(lead.stageHistory || []), { stage: toStage, at: nowIso(), by: "Visit log" }];
      }
      lead.lastTouch = { at: log.visitAt, type: log.visitType, outcome };
      // Follow-up: explicit pick wins; otherwise the outcome default.
      let fuDate = null, fuWhat = "";
      if (b.followUp === "none") { fuDate = null; }
      else if (b.followUpDate) { fuDate = String(b.followUpDate).slice(0, 10); }
      else {
        const def = OUTCOME_DEFAULT_FOLLOWUP[outcome];
        if (def != null) fuDate = addDaysStr(todayStr(), def);
      }
      if (outcome === "Claimed a founding spot") {
        lead.founding = { ...(lead.founding || {}), status: lead.founding && lead.founding.status === "Confirmed" ? "Confirmed" : "Claimed", claimedAt: (lead.founding && lead.founding.claimedAt) || nowIso(), claimedVia: (lead.founding && lead.founding.claimedVia) || "In person (verbal)" };
        lead.nextAction = null;
        await logCapture({ type: "bdev_claim", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: { via: "verbal", repCode: seat.repCode } });
        await logEvent({ type: "bdev_founding_claimed", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: { business: lead.name, repCode: seat.repCode } });
      } else if (fuDate) {
        fuWhat = outcome === "Owner not in" ? "Try again — catch the owner" : outcome.startsWith("Very interested") ? "Follow up while it's warm" : "Follow up";
        lead.nextAction = { type: b.followUpType || "Visit", date: fuDate, what: fuWhat };
      } else {
        lead.nextAction = null;
      }
      if (b.notFitReason && NOT_FIT_REASONS.includes(b.notFitReason)) lead.notFitReason = b.notFitReason;
      if (!lead.attribution.firstTouchAt) lead.attribution.firstTouchAt = log.visitAt;
      // Never-contact-again: lock the lead + platform DNC, same sync.
      if (outcome === "Owner said never contact again") {
        lead.flags = { ...(lead.flags || {}), doNotContact: true };
        for (const k of leadMatchKeys(lead)) await addDnc({ key: k, kind: "lead", label: lead.name, source: "Rep log: owner said never contact again" });
        await logEvent({ type: "bdev_dnc_set_by_log", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: { business: lead.name } });
      }
      if (log.referral) {
        const pendId = uuid();
        await store().set(`bdevpending:${pendId}`, { id: pendId, name: log.referral, fromLeadId: lead.id, fromRepId: seat.userId, marketId: effSeat.marketId, createdAt: nowIso(), status: "pending" });
      }
      await saveLead(lead);
      await logCapture({ type: "bdev_visit", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: { outcome, objections: log.objections, catsWanted: log.catsWanted, supplyGap: log.supplyGap, competitor: log.competitor, spokeWith: log.spokeWith } });
      const confirm = outcome === "Claimed a founding spot" ? "Logged. Founding spot claimed — HQ confirms it." : fuDate ? `Logged. Follow-up set for ${fuDate}.` : "Logged.";
      return json(200, { ok: true, message: confirm, lead: repLeadPayload(lead, { full: true, viewerRepCode: seat.repCode }) });
    }

    if (method === "POST" && seg[3] === "escalate") {
      const rec = { id: uuid(), leadId: lead.id, repId: seat.userId, marketId: effSeat.marketId, reason: String(b.reason || "Other").slice(0, 80), note: String(b.note || "").slice(0, 500), status: "open", createdAt: nowIso() };
      await store().set(`bdevesc:${rec.id}`, rec);
      await logEvent({ type: "bdev_escalation", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: { business: lead.name, reason: rec.reason } });
      return json(200, { ok: true, holdingLine: kitFor(effSeat).holdingLine });
    }

    if (method === "POST" && seg[3] === "price-shown") {
      const rec = { id: uuid(), leadId: lead.id, repId: seat.userId, marketId: effSeat.marketId, type: "price_shown", visitAt: null, createdAt: nowIso(), outcome: null };
      await store().set(`bdevlog:${rec.id}`, rec);
      await logCapture({ type: "bdev_price_shown", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: {} });
      return json(200, { ok: true });
    }

    if (method === "POST" && seg[3] === "show-session") {
      const rec = { id: uuid(), leadId: lead.id, repId: seat.userId, marketId: effSeat.marketId, type: "show_session", visitAt: null, createdAt: nowIso(), outcome: null, pages: Number(b.pages) || 0, seconds: Number(b.seconds) || 0 };
      await store().set(`bdevlog:${rec.id}`, rec);
      await logCapture({ type: "bdev_show_session", actorId: user.id, actorRole: "bizdev", subjectId: lead.id, market: effSeat.marketName, data: { pages: rec.pages, seconds: rec.seconds } });
      return json(200, { ok: true });
    }

    if (method === "POST" && seg[3] === "send-claim") {
      lead.nextAction = { type: "Wait", date: addDaysStr(todayStr(), 2), what: "Said yes — claim link not finished" };
      await saveLead(lead);
      const myLead = lead.sharedBook && lead.attribution ? { ...lead, attribution: { ...lead.attribution, repCode: seat.repCode } } : lead;
      return json(200, { ok: true, claimUrl: `${process.env.APP_URL || ""}${claimPath(myLead)}`, message: "Send them this link — it carries your code, so the claim comes back to you." });
    }

    if (method === "GET" && seg[3] === "show") {
      if (lead.flags && (lead.flags.doNotContact || lead.flags.jeffHandles)) return err(403, "This lead can't be shown.");
      const show = await showBench(effSeat.marketId, lead.category, { neighborhood: lead.neighborhood || "", city: lead.city || "" }, effSeat.marketName);
      const progress = await marketProgress(effSeat.marketId);
      void progress;
      return json(200, {
        lead: { id: lead.id, name: lead.name, category: lead.category },
        marketName: effSeat.marketName,
        bench: show.cards,
        areaFraming: show.areaFraming,
        // Shared books: Show Mode's claim link carries the
        // SHOWING rep's code, never the record owner's.
        claimUrl: claimPath(lead.sharedBook && lead.attribution ? { ...lead, attribution: { ...lead.attribution, repCode: seat.repCode } } : lead),
        repFirstName: String(user.name || "").split(" ")[0] || "",
      });
    }

    if (method === "GET" && seg[3] === "oneliner") {
      const logs = await allLogs(lead.id);
      const last = [...logs].reverse().find((v) => v.outcome);
      const parts = [];
      if (lead.dmName) parts.push(`${lead.dmName.split(" ")[0]} ${lead.dmRoleLabel ? `(${lead.dmRoleLabel.toLowerCase()}) ` : ""}runs it.`);
      if (lead.usuallyHere) parts.push(`Usually here ${lead.usuallyHere}.`);
      if (last && last.objections && last.objections.length) parts.push(`Last time they pushed back on: ${last.objections.join(", ").toLowerCase()}.`);
      else if (last) parts.push(`Last visit: ${last.outcome.toLowerCase()}.`);
      if (!parts.length) parts.push("First visit — no history yet. Ask who owns it and when they're usually in.");
      return json(200, { text: parts.join(" ") });
    }
  }

  // GET /bdev/kit — Build -157 adds the practice set (its answers
  // are the live kit's own words, joined at module load).
  if (method === "GET" && seg[1] === "kit" && seg.length === 2) { const k161 = kitFor(effSeat, user && user.name); return json(200, { kit: k161, practice: practiceFor157(k161), seat: seatSummary(effSeat) }); }

  // POST /bdev/maggie/coach — kit answers only, word for word.
  // Money/terms questions NEVER get a kit-text match: they route
  // to the holding line (ruling 4 + the do-not-say list).
  if (method === "POST" && seg[1] === "maggie" && seg[2] === "coach") {
    const q = String(b.q || "").toLowerCase();
    if (/discount|free month|cheaper|split|percent|commission|guarantee|promise|exclusive|refund|contract|sign.*today|waive/.test(q)) {
      return json(200, effSeat.hqSeat
        ? { answer: `That one is your call — your holding line, word for word: “${kitFor(effSeat).holdingLine}”`, title: "Your call" }
        : { answer: `That one is Jeff's call — use the holding line, word for word: “${KIT.holdingLine}”`, title: "Ask Jeff" });
    }
    const coachKit161 = kitFor(effSeat);
    const pool = [...coachKit161.objections.map((o) => ({ title: o.q, text: o.a })), ...coachKit161.priceAnswers.map((o) => ({ title: o.title, text: o.text }))];
    const words = q.split(/[^a-z0-9%$]+/).filter((w) => w.length > 2);
    let best = null, bestScore = 0;
    for (const item of pool) {
      const hay = (item.title + " " + item.text).toLowerCase();
      const score = words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
      if (score > bestScore) { bestScore = score; best = item; }
    }
    if (best && bestScore >= 2) return json(200, { answer: best.text, title: best.title });
    return json(200, effSeat.hqSeat
      ? { answer: `That one isn't in your Seller Kit — don't guess at it out loud. Your holding line: “${kitFor(effSeat).holdingLine}”`, title: "Your call" }
      : { answer: `That one isn't in the Seller Kit — don't guess at it. Use the Ask Jeff line: “${KIT.holdingLine}”`, title: "Ask Jeff" });
  }

  // GET /bdev/money — the payload builder is shared with HQ's
  // read-only preview (moneyPayload157); behavior is unchanged.
  if (method === "GET" && seg[1] === "money" && seg.length === 2) {
    return json(200, await moneyPayload157(effSeat));
  }

  // POST /bdev/pin {pin} set · POST /bdev/pin/verify {pin}
  if (method === "POST" && seg[1] === "pin") {
    const pin = String(b.pin || "");
    if (!/^\d{4}$/.test(pin)) return err(400, "The PIN is 4 numbers.");
    if (seg[2] === "verify") {
      if (!seat.pinHash) return err(400, "No PIN set yet.");
      return json(200, { ok: pinHashOf(pin, seat.pinSalt) === seat.pinHash });
    }
    seat.pinSalt = crypto.randomBytes(8).toString("hex");
    seat.pinHash = pinHashOf(pin, seat.pinSalt);
    await store().set(`bdevrep:${seat.userId}`, seat);
    return json(200, { ok: true });
  }

  return err(404, "Route not found");
}

// ---------------- public founding claim ----------------

async function publicClaim(event) {
  const b = parseBody(event);
  const repCode = String(b.rep || "").slice(0, 40);
  const leadId = String(b.lead || "").slice(0, 80);
  const srcTag = String(b.src || "").slice(0, 40);
  const businessName = String(b.businessName || "").trim().slice(0, 120);
  const contactName = String(b.name || "").trim().slice(0, 80);
  const contact = String(b.contact || "").trim().slice(0, 120);
  if (!businessName || !contact || !b.yes) return err(400, "Add your business name, the best way to reach you, and tick the founding-list box.");
  // Resolve the rep from the code (the seat is the attribution).
  let seat = null;
  if (repCode) {
    const rows = await store().list("bdevrep:");
    seat = rows.map((r) => r.value).find((v) => v && v.active && v.repCode === repCode) || null;
  }
  let lead = leadId ? await getLead(leadId) : null;
  // Build -161: a multi-market seat's code resolves in ANY of its
  // markets (Jeff's code works in Hampton Roads and Nashville).
  if (lead && seat && !seatHasMarket(seat, lead.marketId)) lead = null;
  let matchedVia = lead ? "lead link" : null;
  if (!lead) {
    // No link (or a code-only claim): resolve the business by name,
    // then phone, then Instagram — inside the rep's market when a
    // code came with it, across every market when it didn't (the
    // verbal-yes hold below then does the crediting).
    const pool = seat
      ? (await Promise.all(seatMarkets(seat).map((m) => leadsOfMarket(m.marketId, { fresh: true })))).flat()
      : (await store().list("bdevlead:")).map((r) => r.value).filter(Boolean);
    lead = pool.find((l) => normName(l.name) === normName(businessName))
      || pool.find((l) => digits(l.phone1) && digits(l.phone1) === digits(contact))
      || pool.find((l) => l.instagram && normIg(l.instagram) === normIg(contact)) || null;
    if (lead) matchedVia = "name/contact match";
  }
  // Verbal-yes hold (ruling 6): an unattributed claim still credits
  // the rep whose visit log on this business is inside 30 days.
  let holdRepId = null;
  if (lead && !seat) {
    const logs = await allLogs(lead.id);
    const recent = [...logs].reverse().find((v) => v.outcome && (Date.now() - Date.parse(v.visitAt || v.createdAt)) < 30 * 86400000);
    if (recent) holdRepId = recent.repId;
  }
  const claim = {
    id: uuid(), leadId: lead ? lead.id : null, businessName, contactName, contact,
    repCode: seat ? seat.repCode : (holdRepId ? "hold" : null),
    repId: seat ? seat.userId : holdRepId,
    marketId: lead ? lead.marketId : (seat ? seat.marketId : null),
    matchedVia: matchedVia || (holdRepId ? "verbal-yes hold (log match)" : null),
    planInterest: [199, 349, 599].includes(Number(b.plan)) ? Number(b.plan) : null,
    src: srcTag || null,
    status: "waiting HQ confirm", createdAt: nowIso(),
  };
  await store().set(`bdevclaim:${claim.id}`, claim);
  if (lead) {
    lead.founding = { ...(lead.founding || {}), status: lead.founding && lead.founding.status === "Confirmed" ? "Confirmed" : "Claimed", claimedAt: nowIso(), claimedVia: matchedVia === "lead link" ? "Claim form (rep link)" : "Claim form (card/QR)", planInterest: claim.planInterest || (lead.founding && lead.founding.planInterest) || null };
    if (lead.stage !== STAGE_CLAIMED) {
      lead.stage = STAGE_CLAIMED;
      lead.stageHistory = [...(lead.stageHistory || []), { stage: STAGE_CLAIMED, at: nowIso(), by: "Founding claim form" }];
    }
    lead.nextAction = null;
    await saveLead(lead);
  }
  await logCapture({ type: "bdev_claim", actorId: claim.repId, actorRole: "bizdev", subjectId: lead ? lead.id : claim.id, market: seat ? seat.marketName : null, data: { via: "claim form", matchedVia: claim.matchedVia } });
  await logEvent({ type: "bdev_founding_claimed", actorId: claim.repId, actorRole: "bizdev", subjectId: lead ? lead.id : claim.id, market: seat ? seat.marketName : null, data: { business: businessName, via: "claim form" } });
  return json(200, { ok: true, message: "You're on the list. We'll be in touch as the founding roster fills — and you'll hear from us before we open." });
}

function claimPageHtml(query) {
  const rep = esc((query && query.rep) || "");
  const lead = esc((query && query.lead) || "");
  // Build -312: audit pre-fill. The business audit report's claim
  // button lands here with the fields the owner already typed into
  // the audit form (biz, nm, market) plus the src tag, so claiming
  // never asks for the same information twice.
  const preBiz = esc((query && query.biz) || "");
  const preName = esc((query && query.nm) || "");
  const preMarket = esc((query && query.market) || "");
  return htmlPage(`<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Claim your founding spot — Magpie</title><meta name="robots" content="noindex">
<link rel="icon" href="/assets/icon.png">
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Instrument+Serif&display=swap" rel="stylesheet">
<style>
 body{margin:0;font-family:'Instrument Sans',system-ui,sans-serif;background:#fff;color:#0B0D0C}
 .wrap{max-width:560px;margin:0 auto;padding:28px 20px 48px}
 .logo{height:34px}
 h1{font-family:'Instrument Serif',serif;font-weight:400;font-size:34px;line-height:1.15;margin:22px 0 10px}
 p{font-size:16px;line-height:1.55;color:#333}
 label{display:block;font-size:13px;font-weight:600;margin:18px 0 6px}
 input[type=text],input[type=tel]{width:100%;box-sizing:border-box;padding:13px 14px;font-size:16px;border:1px solid #D8DCD9;border-radius:12px}
 .check{display:flex;gap:10px;align-items:flex-start;margin:22px 0;font-size:15px;line-height:1.45}
 .check input{width:20px;height:20px;margin-top:2px}
 button{width:100%;padding:15px;font-size:16px;font-weight:600;background:#0B0D0C;color:#fff;border:0;border-radius:999px;cursor:pointer}
 .fine{font-size:13px;color:#6B7268}
 .ok{background:#F2F7F3;border:1px solid #D8E5DA;border-radius:14px;padding:16px;font-size:16px;line-height:1.5}
 .err{background:#FBF1EC;border:1px solid #EDD5CB;border-radius:14px;padding:12px 16px;font-size:14px;display:none}
</style></head><body><div class="wrap">
<img class="logo" src="/assets/logo.png" alt="Magpie">
<h1>Claim your founding spot</h1>
<p data-mkt>Magpie is building the founding creator list for Hampton Roads right now. Shops that claim a founding spot are first in line when we open — first pick of creators, founding pricing locked, and we'll set your page up with you. There's nothing to pay today.</p>
<div class="err" id="err"></div>
<form id="f">
 <label for="biz">Business name</label><input type="text" id="biz" autocomplete="organization" required value="${preBiz}">
 <label for="nm">Your name</label><input type="text" id="nm" autocomplete="name" value="${preName}">
 <label for="ct">Best phone or Instagram to reach you</label><input type="text" id="ct" required>
 <div class="check"><input type="checkbox" id="yes"><span data-mkt>Yes — put us on the Hampton Roads founding list.</span></div>
 <button type="submit">Claim your founding spot</button>
 <p class="fine">No payment today, and no date promised — we open when the founding creator roster is full, and founding shops hear first.</p>
</form>
<div class="ok" id="done" style="display:none">You're on the list. We'll be in touch as the founding roster fills — and you'll hear from us before we open.</div>
<script>
 const rep=${JSON.stringify((query && query.rep) || "")}, lead=${JSON.stringify((query && query.lead) || "")}, preSrc=${JSON.stringify((query && query.src) || "")}, preMarket=${JSON.stringify((query && query.market) || "")};
 if (preMarket && preMarket !== 'Hampton Roads') { document.querySelectorAll('[data-mkt]').forEach(function (el) { el.textContent = el.textContent.split('Hampton Roads').join(preMarket); }); }
 if (lead) { fetch('/api/bdev/claim-info?lead=' + encodeURIComponent(lead)).then(r => r.json()).then(d => { if (d && d.businessName) document.getElementById('biz').value = d.businessName; if (d && d.marketName && d.marketName !== 'Hampton Roads') { document.querySelectorAll('[data-mkt]').forEach(function (el) { el.textContent = el.textContent.split('Hampton Roads').join(d.marketName); }); } }).catch(() => {}); }
 document.getElementById('f').addEventListener('submit', async (e) => {
   e.preventDefault();
   const err = document.getElementById('err'); err.style.display = 'none';
   const body = { rep, lead, src: preSrc, businessName: document.getElementById('biz').value, name: document.getElementById('nm').value, contact: document.getElementById('ct').value, yes: document.getElementById('yes').checked };
   try {
     const r = await fetch('/api/bdev/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
     const d = await r.json();
     if (!r.ok) throw new Error(d.error || 'Something went wrong.');
     document.getElementById('f').style.display = 'none';
     document.getElementById('done').style.display = 'block';
   } catch (ex) { err.textContent = ex.message; err.style.display = 'block'; }
 });
</script></div></body></html>`);
}

// ---------------- HQ / Admin API ----------------

function adminLeadPayload(lead) {
  // Build -170 note: a slimmed list shape was tried here and
  // reverted the same day — verify-build157 locks HQ research
  // notes into this payload ("on the admin payload only"), and
  // -170's rule is that -155..-169 behavior stays green. The
  // speed win on this endpoint is the read memo (370 record
  // fetches -> ~3 on repeat), not the payload trim.
  return {
    ...repLeadPayload(lead, { full: true }),
    marketId: lead.marketId, assignedRepId: lead.assignedRepId,
    hqTier: lead.hqTier, dmNameRaw: lead.dmName || null,
    status: statusOf(lead),
    statusHistory: lead.statusHistory || [],
    hqResearch: lead.hqResearch || null,
    hasPlaybook: !!lead.playbook,
    attribution: lead.attribution || null, hqDecision: lead.hqDecision || null,
    notFitReason: lead.notFitReason || null, updatedAt: lead.updatedAt,
  };
}

async function handleAdminBizdevApi({ user, seg, method, event }) {
  if (!user || user.role !== "admin") return err(403, "Admins only.");
  const b = method === "POST" ? parseBody(event) : {};
  const sub = seg[2];

  // Build -157 PREVIEW ("See Tony's view") — GET-only and strictly
  // read-only: no store.set, no logEvent, no logCapture anywhere
  // in these paths (the home builder runs with its Monday
  // scoreboard generation suppressed, and lead payloads are built
  // directly — the rep list route's isNewForRep clearing write is
  // never reused here).
  if (method === "GET" && sub === "preview" && seg.length === 3) {
    const qp = event.queryStringParameters || {};
    const seat = await previewSeat157(String(qp.repId || ""));
    if (!seat) return err(404, "That rep seat isn't active.");
    const targetUser = await userRecord157(seat.userId);
    const home = await buildRepHome157(seat, targetUser, { lazyScoreboard: false });
    const book = (await leadsOfMarket(seat.marketId)).filter((l) => leadInSeatBook(l, seat));
    const bench = await benchCreators157(seat.marketId);
    return json(200, {
      preview: true,
      seat: { userId: seat.userId, repName: targetUser.name || "", repCode: seat.repCode, marketName: seat.marketName, marketId: seat.marketId },
      home,
      leads: book.map((l) => repLeadPayload(l)),
      kit: { kit: KIT, practice: PRACTICE157 },
      money: await moneyPayload157(seat),
      queue: buildQueue157(book, bench),
      trips: buildTrips157(book, bench),
      contacts: await rolodexEntries170(seat.userId, seat),
      orders: await ordersOf170(seat.userId),
    });
  }

  if (method === "GET" && sub === "preview" && seg.length === 4 && seg[3] === "lead") {
    const qp = event.queryStringParameters || {};
    const repId = String(qp.repId || "");
    const seat = await previewSeat157(repId);
    if (!seat) return err(404, "That rep seat isn't active.");
    const lead = await getLead(String(qp.lead || ""));
    if (!lead || lead.marketId !== seat.marketId || !leadInSeatBook(lead, seat)) return err(404, "That lead isn't in this rep's book.");
    const targetUser = await userRecord157(seat.userId);
    const logs = await allLogs(lead.id);
    const show = await showBench(seat.marketId, lead.category, { neighborhood: lead.neighborhood || "", city: lead.city || "" }, seat.marketName);
    return json(200, {
      preview: true,
      lead: repLeadPayload(lead, { full: true, viewerRepCode: seat.repCode }),
      logs: logs.filter((v) => v.outcome || v.type === "price_shown" || v.type === "show_session").slice(-20),
      show: {
        lead: { id: lead.id, name: lead.name, category: lead.category },
        marketName: seat.marketName,
        bench: show.cards,
        areaFraming: show.areaFraming,
        // Shared books: the preview shows the claim link as the
        // PREVIEWED rep's own — same viewer rule as the payload.
        claimUrl: claimPath(lead.sharedBook && lead.attribution ? { ...lead, attribution: { ...lead.attribution, repCode: seat.repCode } } : lead),
        repFirstName: String(targetUser.name || "").split(" ")[0] || "",
      },
    });
  }

  // Build -170 CRM: HQ sees every book's rolodex + orders.
  if (method === "GET" && sub === "contacts" && seg.length === 3) {
    return json(200, { contacts: await rolodexEntries170(null) });
  }
  if (method === "GET" && sub === "orders" && seg.length === 3) {
    return json(200, { orders: await ordersOf170(null) });
  }
  if (method === "GET" && sub === "overview" && seg.length === 3) {
    // Build -218 (LOADER RULE): this handler used to await a
    // dozen full prefix lists strictly one after another (leads,
    // seats, users, then claims, escalations, referrals,
    // activations, liability, prewarm, scoreboards, alarms, DNC),
    // each one a Blobs list walk of N round trips at bounded
    // concurrency. In series on a cold instance that stacked to
    // the ~10s skeleton Jeff hit on the Biz Dev tab. Every read
    // below is independent, so they now run in parallel through
    // the same memoized listPrefix170 / list helpers — no serial
    // per-key scans anywhere, and no read changed its meaning.
    const [rawLeads, seatRows, users] = await Promise.all([allLeads(), listPrefix170("bdevrep:"), allUsers170()]);
    // Build -210 (item 41): market counts and the status rollup
    // run on the SAME deduped basis as the All leads list (one
    // business counted once) — the cards used to count raw
    // records (Hampton Roads 98 + Nashville 76 = 174) against a
    // ~90-row list. The pending-approval queue below stays on the
    // raw set: it is an action queue, and an approval must never
    // hide behind a dedupe.
    const leads = dedupeLeads210(rawLeads);
    const seats = seatRows.filter((v) => v && v.active);
    const byId = new Map(users.map((u) => [u.id, u]));
    const markets = {};
    for (const l of leads) {
      const m = markets[l.marketId] || (markets[l.marketId] = { marketId: l.marketId, marketName: l.marketName || l.marketId, loaded: 0, touched: 0, visited: 0, interested: 0, claimed: 0, confirmed: 0, ready: 0, active: 0 });
      m.loaded += 1;
      if (l.lastTouch) m.touched += 1;
      if (l.lastTouch && l.lastTouch.type === "In person") m.visited += 1;
      if (["Talked — needs to think", "Talked — wants a follow-up"].includes(l.stage)) m.interested += 1;
      if (l.stage === STAGE_CLAIMED) { m.claimed += 1; if (l.founding && l.founding.status === "Confirmed") m.confirmed += 1; }
    }
    // Build -218: per-market progress/state and every remaining
    // prefix read in this handler are independent — one parallel
    // batch, not a serial chain (see the note at the handler top).
    const marketIds218 = Object.keys(markets);
    const [claimRows, escRows, pendingRefRows, acts, liabilityCalc, prewarmRows, scoreRows, alarmRows, dncRows, loaderStatus] = await Promise.all([
      listPrefix170("bdevclaim:"),
      listPrefix170("bdevesc:"),
      listPrefix170("bdevpending:"),
      allActivations(),
      liability(),
      listPrefix170("bdevprewarm:"),
      listPrefix170("bdevscore:"),
      listPrefix170("bdevalarm:"),
      dncRecords(),
      loaderStatusRecord(),
      ...marketIds218.map(async (mid) => {
        const [progress, state] = await Promise.all([marketProgress(mid), marketState(mid)]);
        markets[mid].progress = progress;
        markets[mid].state = state;
        return mid;
      }),
    ]);
    const claims = claimRows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const escalations = escRows.filter((v) => v && v.status === "open")
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const pendingLeads = rawLeads.filter((l) => l.pendingApproval);
    const pendingReferrals = pendingRefRows.filter((v) => v && v.status === "pending");
    for (const mid of Object.keys(markets)) markets[mid].active = acts.filter((a) => a.marketId === mid).length;
    // Disputes: unmatched claims + soft-duplicate holds + double-source.
    const disputes = claims.filter((c) => !c.leadId).map((c) => ({ kind: "unmatched-claim", id: c.id, businessName: c.businessName, contact: c.contact, createdAt: c.createdAt }));
    // Build -157: status rollup per market / city / neighborhood,
    // over every lead, read through the official status control.
    const emptyStatusCounts = () => Object.fromEntries(STATUSES.map((s) => [s, 0]));
    const statusRollup = {};
    for (const l of leads) {
      const m = statusRollup[l.marketId] || (statusRollup[l.marketId] = { marketId: l.marketId, byStatus: emptyStatusCounts(), _city: new Map(), _nb: new Map() });
      const st = statusOf(l);
      m.byStatus[st] += 1;
      const city = l.city || "";
      if (!m._city.has(city)) m._city.set(city, emptyStatusCounts());
      m._city.get(city)[st] += 1;
      const nb = l.neighborhood || "";
      const nbKey = `${nb}||${city}`;
      if (!m._nb.has(nbKey)) m._nb.set(nbKey, { neighborhood: nb, city, counts: emptyStatusCounts() });
      m._nb.get(nbKey).counts[st] += 1;
    }
    for (const m of Object.values(statusRollup)) {
      m.byCity = [...m._city.entries()].map(([city, counts]) => ({ city, counts })).sort((a, b) => a.city.localeCompare(b.city));
      m.byNeighborhood = [...m._nb.values()].sort((a, b) => a.neighborhood.localeCompare(b.neighborhood) || a.city.localeCompare(b.city));
      delete m._city; delete m._nb;
    }
    // Build -210 (item 41): one pre-warm draft per business +
    // recipient — duplicate lead records each carried a draft
    // ("Commune · for Kevin" twice). The surviving draft is the
    // one attached to the dedupe keeper lead when there is one.
    const keeperIds210 = new Set(leads.map((l) => l.id));
    const pwSeen210 = new Map();
    for (const r of prewarmRows) {
      const p = { leadId: r.leadId, business: r.business, toName: r.toName, draft: r.draft };
      const k = `${String(p.business || "").trim().toLowerCase()}|${String(p.toName || "").trim().toLowerCase()}`;
      const cur = pwSeen210.get(k);
      if (!cur || (keeperIds210.has(p.leadId) && !keeperIds210.has(cur.leadId))) pwSeen210.set(k, p);
    }
    const prewarm = [...pwSeen210.values()].sort((a, b) => String(a.business).localeCompare(String(b.business)));
    const latestByRep = (rows) => {
      const map = new Map();
      for (const r of rows) {
        const cur = map.get(r.repId);
        if (!cur || String(r.createdAt || r.date || "") > String(cur.createdAt || cur.date || "")) map.set(r.repId, r);
      }
      return [...map.values()];
    };
    const scoreboards = latestByRep(scoreRows)
      .map((r) => ({ repId: r.repId, weekOf: r.weekOf, lines: r.lines, stats: r.stats, createdAt: r.createdAt }))
      .sort((a, b) => String(a.repId).localeCompare(String(b.repId)));
    const alarmSummary = latestByRep(alarmRows)
      .map((r) => ({ repId: r.repId, date: r.date, count: Array.isArray(r.items) ? r.items.length : 0 }))
      .sort((a, b) => String(a.repId).localeCompare(String(b.repId)));
    return json(200, {
      markets: Object.values(markets),
      // Build -167: the loader states ride the Manage view's own
      // payload — a stalled seed/enrich/dest/Jeff-seat load is
      // visible here (and in GET /api/verify/counts) instead of
      // silently leaving every book empty.
      loaderStatus,
      statusRollup, prewarm, scoreboards, alarmSummary,
      reps: seats.map((s) => { const u = byId.get(s.userId); return { userId: s.userId, name: u ? u.name : "", email: u ? u.email : "", marketId: s.marketId, marketName: s.marketName, repCode: s.repCode, seatState: s.seatState, vestedAt: s.vestedAt || null, warningMonth: s.warningMonth || null, atRisk: s.atRisk || null, hqSeat: !!s.hqSeat, markets: seatMarkets(s) }; }),
      unconfirmedClaims: claims.filter((c) => c.status === "waiting HQ confirm"),
      escalations, pendingLeads: pendingLeads.map((l) => adminLeadPayload(l)), pendingReferrals,
      disputes, liability: liabilityCalc,
      dnc: dncRows,
    });
  }

  if (method === "GET" && sub === "leads" && seg.length === 3) {
    const qp = event.queryStringParameters || {};
    const marketId = qp.market || null;
    let leads = await allLeads();
    if (marketId) leads = leads.filter((l) => l.marketId === marketId);
    // Build -157: facets come from the set BEFORE the new
    // city/neighborhood/status filters apply (the market filter
    // above still scopes them, as it always has).
    const cities = [...new Set(leads.map((l) => l.city || "").filter(Boolean))].sort();
    const nbSeen = new Map();
    for (const l of leads) {
      const name = l.neighborhood || "";
      if (!name) continue;
      const k = `${name}||${l.city || ""}`;
      if (!nbSeen.has(k)) nbSeen.set(k, { name, city: l.city || "" });
    }
    const facets = { cities, neighborhoods: [...nbSeen.values()].sort((a, b) => a.name.localeCompare(b.name) || a.city.localeCompare(b.city)) };
    if (qp.city) leads = leads.filter((l) => (l.city || "") === qp.city);
    if (qp.neighborhood) leads = leads.filter((l) => (l.neighborhood || "") === qp.neighborhood);
    if (qp.status) leads = leads.filter((l) => statusOf(l) === qp.status);
    leads.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    // Build -202: read-time dedupe by normalized name+city+market,
    // preferring masterId-linked / most recent. Build -210: the
    // shared dedupeLeads210 helper — the same basis the rolodex
    // and the overview counts now use (item 41).
    leads = dedupeLeads210(leads);
    return json(200, { leads: leads.map((l) => adminLeadPayload(l)), facets });
  }

  if (method === "POST" && sub === "reps" && seg[3] === "assign") {
    const email = normEmail(b.email || "");
    const idx = await store().get(`email:${email}`);
    if (!idx || !idx.userId) return err(404, "No account with that email.");
    const target = await store().get(`user:${idx.userId}`);
    if (!target) return err(404, "Account not found.");
    const marketId = String(b.marketId || "hampton-roads");
    const marketName = String(b.marketName || "Hampton Roads");
    const repCode = String(b.repCode || "").trim();
    if (!repCode) return err(400, "A rep code is required.");
    const seat = await assignSeat({ userId: target.id, marketId, marketName, repCode, seatState: b.seatState || "probation" });
    await stampUserSeat(target, seat);
    await logEvent({ type: "bdev_seat_assigned", actorId: user.id, actorRole: "admin", subjectId: target.id, market: marketName, data: { repCode } });
    return json(200, { ok: true, seat: { userId: target.id, repCode, marketId } });
  }

  if (method === "POST" && sub === "markets" && seg[3] === "state") {
    const state = String(b.state || "");
    if (!["Building", "Ready", "Open"].includes(state)) return err(400, "Market state must be Building, Ready, or Open.");
    await setMarketState(String(b.marketId || ""), state);
    await logEvent({ type: "bdev_market_state", actorId: user.id, actorRole: "admin", subjectId: null, market: b.marketId || null, data: { state } });
    return json(200, { ok: true });
  }

  if (method === "POST" && sub === "leads" && seg.length >= 4) {
    const lead = await getLead(seg[3]);
    if (!lead) return err(404, "Lead not found.");
    const action = seg[4];
    if (action === "status") {
      const status = String(b.status || "");
      if (!STATUSES.includes(status)) return err(400, "Pick a status from the list.");
      await setLeadStatus(lead, status, "Jeff (HQ)");
      return json(200, { ok: true });
    }
    if (action === "approve") {
      lead.pendingApproval = false; lead.hqDecision = { decision: "approved", at: nowIso(), by: user.id };
      await saveLead(lead);
      return json(200, { ok: true });
    }
    if (action === "reject") {
      lead.pendingApproval = false;
      lead.hqDecision = { decision: "rejected", line: String(b.line || "Not approved — talk to Jeff.").slice(0, 200), at: nowIso(), by: user.id };
      await saveLead(lead);
      return json(200, { ok: true });
    }
    if (action === "confirm-claim") {
      lead.founding = { ...(lead.founding || {}), status: "Confirmed", confirmedAt: nowIso(), confirmedBy: user.id };
      await saveLead(lead);
      const claimRows = (await store().list("bdevclaim:")).map((r) => r.value).filter((c) => c && c.leadId === lead.id && c.status === "waiting HQ confirm");
      for (const c of claimRows) { c.status = "confirmed"; await store().set(`bdevclaim:${c.id}`, c); }
      await logEvent({ type: "bdev_claim_confirmed", actorId: user.id, actorRole: "admin", subjectId: lead.id, market: lead.marketName || lead.marketId, data: { business: lead.name, note: "HQ sends the business its confirmation via the business lane (outside the app)." } });
      return json(200, { ok: true });
    }
    if (action === "flags") {
      lead.flags = { ...(lead.flags || {}) };
      if (typeof b.doNotContact === "boolean") {
        lead.flags.doNotContact = b.doNotContact;
        if (b.doNotContact) for (const k of leadMatchKeys(lead)) await addDnc({ key: k, kind: "lead", label: lead.name, source: "HQ flag" });
      }
      if (typeof b.jeffHandles === "boolean") lead.flags.jeffHandles = b.jeffHandles;
      if (typeof b.chain === "boolean") lead.flags.chain = b.chain;
      await saveLead(lead);
      return json(200, { ok: true });
    }
    if (action === "reassign") {
      const targetSeat = await store().get(`bdevrep:${String(b.repId || "")}`);
      if (!targetSeat || !targetSeat.active) return err(404, "That rep seat isn't active.");
      lead.assignedRepId = targetSeat.userId;
      lead.isNewForRep = true;
      if (lead.attribution) lead.attribution.repCode = targetSeat.repCode;
      await saveLead(lead);
      return json(200, { ok: true });
    }
    if (action === "activate") {
      const state = await marketState(lead.marketId);
      if (state !== "Open") return err(409, "This market isn't open for payments — activation stays dormant until Jeff opens it.");
      const plan = [199, 349, 599].includes(Number(b.plan)) ? Number(b.plan) : null;
      const act = {
        // Shared books (2026-11-12): on a shared lead the
        // record's assignedRepId is just whichever copy won
        // the merge — credit follows the WORK CLAIM instead
        // (the man who staked and worked the business), and
        // falls back to the record owner when nobody claimed it.
        id: uuid(), repId: (lead.sharedBook && workClaimOf(lead)) ? workClaimOf(lead).byUserId : lead.assignedRepId, marketId: lead.marketId, leadId: lead.id,
        businessName: lead.name, direct: true, plan,
        championName: lead.attribution && lead.attribution.championName ? lead.attribution.championName : null,
        activatedAt: nowIso(), windowStart: monthOf(nowIso()), months: [],
      };
      await store().set(`bdevact:${act.id}`, act);
      lead.founding = { ...(lead.founding || {}), status: "Confirmed" };
      lead.activatedAt = act.activatedAt;
      await saveLead(lead);
      await logEvent({ type: "bdev_activation_confirmed", actorId: user.id, actorRole: "admin", subjectId: lead.id, market: lead.marketName || lead.marketId, data: { business: lead.name, plan } });
      return json(200, { ok: true, activation: act });
    }
    return err(404, "Action not found.");
  }

  if (method === "POST" && sub === "claims" && seg[3] && seg[4] === "match") {
    const claim = await store().get(`bdevclaim:${seg[3]}`);
    if (!claim) return err(404, "Claim not found.");
    const lead = await getLead(String(b.leadId || ""));
    if (!lead) return err(404, "Lead not found.");
    claim.leadId = lead.id; claim.repId = lead.assignedRepId; claim.repCode = lead.attribution ? lead.attribution.repCode : claim.repCode;
    claim.matchedVia = "HQ match (disputes queue)";
    await store().set(`bdevclaim:${claim.id}`, claim);
    lead.founding = { ...(lead.founding || {}), status: "Claimed", claimedAt: claim.createdAt, claimedVia: "Claim form (card/QR)" };
    lead.stage = STAGE_CLAIMED;
    await saveLead(lead);
    return json(200, { ok: true });
  }

  if (method === "POST" && sub === "escalations" && seg[3] && seg[4] === "close") {
    const rec = await store().get(`bdevesc:${seg[3]}`);
    if (!rec) return err(404, "Escalation not found.");
    rec.status = "closed"; rec.closedAt = nowIso();
    await store().set(`bdevesc:${rec.id}`, rec);
    return json(200, { ok: true });
  }

  if (method === "POST" && sub === "dnc" && seg.length === 3) {
    if (b.removeKey) { await store().del(`bdevdnc:${String(b.removeKey)}`); return json(200, { ok: true }); }
    const label = String(b.label || "").trim();
    if (!label) return err(400, "Name the business.");
    await addDnc({ key: "nm:" + normName(label), kind: "manual", label, source: "HQ manual entry" });
    // Lock any matching lead immediately (outreach -> dashboard direction).
    for (const lead of await allLeads()) {
      if (normName(lead.name) === normName(label) && !lead.flags.doNotContact) {
        lead.flags = { ...(lead.flags || {}), doNotContact: true };
        await saveLead(lead);
      }
    }
    return json(200, { ok: true });
  }

  return err(404, "Route not found");
}

// Build -212: the Admin Home Biz Dev waiting counts, computed
// WITHOUT the full overview build. Home's panel consumes only
// abdWaitingCounts(overview) — four counts over three small
// prefixes — while the overview itself also builds per-market
// progress/state, the liability calc, status rollups, prewarm
// drafts and scoreboards (the ~5s cold read the -212 diagnosis
// measured). This helper reads the same three source sets the
// overview reads and applies the same definitions, so the
// counts are identical to abdWaitingCounts(overview):
//   claims      = claims stamped "waiting HQ confirm" that are
//                 matched to a lead (abdConfirmableClaims)
//   leads       = raw lead records flagged pendingApproval
//   unmatched   = claims with no leadId (the overview disputes)
//   escalations = open escalation records
// The Admin Home summary refresh (router.js) calls this; the
// overview endpoint itself is unchanged.
async function waitingCounts212() {
  const claims = await listPrefix170("bdevclaim:");
  const rawLeads = await allLeads();
  const escalations = (await listPrefix170("bdevesc:")).filter((v) => v && v.status === "open");
  const c = {
    claims: claims.filter((x) => x && x.status === "waiting HQ confirm" && x.leadId).length,
    leads: rawLeads.filter((l) => l && l.pendingApproval).length,
    unmatched: claims.filter((x) => x && !x.leadId).length,
    escalations: escalations.length,
  };
  c.total = c.claims + c.leads + c.unmatched + c.escalations;
  return c;
}

module.exports = {
  init, handleBizdevApi, handleAdminBizdevApi, maybeSeedBizdev, maybeEnrich157, maybeLoadDest20261109, maybeLoadJeffSeat161, maybeCleanup169, maybeCleanupTony170, maybeLoadTonyNashville20261112, maybeUnifySharedBooks20261112, maybeTonyBook257, maybeTonyBook258, runBizdevSweep, bdevHealth, waitingCounts212,
  claimPageHtml, seatOf, KIT,
  _test: { rateForMonth, vestingOf, keptBookAt, normName, digits, reachLine, OUTCOME_STAGE, STATUSES, statusOf, weekWindow, queueCandidates, creatorsToShow, seatMarkets, seatHasMarket, effectiveSeat, kitFor, jeffKit161, practiceFor157, renderPlaybookLinks, claimUrlAbs, findAccountStable, leadInSeatBook, workClaimOf, SHARED_MARKETS, revoicePlaybookForViewer, repLeadPayload },
};
