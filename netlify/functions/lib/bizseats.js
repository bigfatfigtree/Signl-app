// Local business team seats (Build -353, 2026-12-12).
//
// The local lane's mirror of the national team seats (Build -351,
// lib/national.js): the owner of a local business invites people
// by email; the invitee signs in (or signs up) with that email
// and accepts; from then on the router resolves their working
// surfaces to the OWNER's record (see the seat swap in
// lib/router.js route()), so offers, bookings, messages and
// reports are the owner's, shared by the whole team.
//
// Records owned by this module:
//   bseat:{businessId}:{email}   { businessId, email, role,
//     status: invited|accepted|left|removed, invitedBy,
//     memberId, createdAt, updatedAt, acceptedAt }
//
// Roles (Build -353, both lanes): "admin" | "member". A seat
// record with no role reads as "member" (the -351 migration
// rule). The owner is the account itself, never a seat record.
//   Member: daily work only. No seat management.
//   Admin:  daily work + managing MEMBER seats (invite as
//           member, remove members). Never admins, never role
//           changes, never plan/billing or profile ownership.
//   Owner:  everything, including role changes.
//
// LOADER RULE: reads here are point gets, one prefix list
// scoped to a single business (bseat:{businessId}:) for the
// seat list, and one full bseat: prefix list for the invitee's
// own invites read (rows filtered to the caller's email in
// memory), the same shape the national seats use. Nothing
// here runs on any other route's request path.
const store = require("./store");
const { logEvent } = require("./events");
const national = require("./national");

function seatRoleOf(seat) {
  return seat && seat.role === "admin" ? "admin" : "member";
}

// Fix pass (Build -353 review M2): removal and leave must not
// leave the owner's business identity mirrored on the
// ex-member's record. At accept time the member's pre-accept
// business object (and market) is stashed on the seat record
// as priorBusiness / priorMarket; ending the seat restores
// exactly that. Seats accepted before the stash existed carry
// no priorBusiness: fall back to blanking the identity fields
// the local accept mirror writes, so the ex-member's home no
// longer presents the owner's name and copy as their own.
const LOCAL_MIRROR_FIELDS353 = ["businessName", "category", "about", "neighborhood", "zip"];
function restoredLocalBusiness(member, seat) {
  if (seat && Object.prototype.hasOwnProperty.call(seat, "priorBusiness")) {
    return seat.priorBusiness ? JSON.parse(JSON.stringify(seat.priorBusiness)) : {};
  }
  const b = { ...((member && member.business) || {}) };
  delete b.seatOf;
  for (const f of LOCAL_MIRROR_FIELDS353) b[f] = "";
  return b;
}
function restoreLocalMember(member, seat) {
  member.business = restoredLocalBusiness(member, seat);
  if (seat && Object.prototype.hasOwnProperty.call(seat, "priorMarket")) {
    if (seat.priorMarket) member.market = seat.priorMarket;
    else delete member.market;
  }
}

function businessDisplayName(user) {
  const b = (user && user.business) || {};
  return b.businessName || b.brandName || (user && user.name) || "A local business";
}

function isLocalBusiness(user) {
  return !!user && user.role === "business" && !national.isNationalBusiness(user);
}

// Resolve who the seat-management caller is for a business:
// the owner acting on their own account, or an accepted seat
// member acting inside it. Returns { owner, viewerRole } or
// null when the caller has no standing here.
async function resolveSeatViewer(user) {
  if (!user || user.role !== "business") return null;
  const myEmail = String(user.email || "").toLowerCase();
  if (user.business && user.business.seatOf && user.business.seatOf !== user.id) {
    const ownerRec = await store.get(`user:${user.business.seatOf}`);
    if (!ownerRec || !isLocalBusiness(ownerRec)) return null;
    const seat = await store.get(`bseat:${ownerRec.id}:${myEmail}`);
    if (!seat || seat.status !== "accepted") return null;
    return { owner: ownerRec, viewerRole: seatRoleOf(seat) };
  }
  if (!isLocalBusiness(user)) return null;
  return { owner: user, viewerRole: "owner" };
}

async function handleBizSeatsApi(ctx) {
  const { user, seg, method, event, deps } = ctx;
  const { json, err, parseBody, nowIso, notifyUser } = deps;
  if (!user) return err(401, "Sign in required");
  const b = method === "GET" ? {} : parseBody(event);
  const myEmail = String(user.email || "").toLowerCase();

  // ----- the invitee's side -----
  if (seg[2] === "invites" && method === "GET") {
    if (user.role !== "business") return json(200, { invites: [] });
    const rows = await store.list("bseat:");
    const mine = [];
    for (const r of rows) {
      const s = r.value;
      if (!s || s.status !== "invited" || s.email !== myEmail) continue;
      const ownerRec = await store.get(`user:${s.businessId}`);
      mine.push({ businessId: s.businessId, business: ownerRec ? businessDisplayName(ownerRec) : "A local business", role: seatRoleOf(s), invitedAt: s.createdAt });
    }
    return json(200, { invites: mine });
  }

  if (seg[2] === "accept" && method === "POST") {
    if (user.role !== "business") return err(400, "Team seats belong to business accounts. Sign in with a business account for this email, then accept from here.");
    const businessId = String(b.businessId || "");
    const seat = businessId ? await store.get(`bseat:${businessId}:${myEmail}`) : null;
    if (!seat || seat.status !== "invited") return err(404, "That invitation is not waiting for this account.");
    if (user.business && user.business.seatOf) return err(409, "This account already sits on a team. Leave that team first, then accept this one.");
    const ownerRec = await store.get(`user:${businessId}`);
    if (!ownerRec || !isLocalBusiness(ownerRec)) return err(404, "That business account is no longer there.");
    if (user.business && user.business.planId) return err(409, "This account runs its own local business on Magpie, so it cannot also sit on another business's team. Use a separate account for the seat.");
    if (national.isNationalBusiness(user)) {
      const ownCampaigns = (await store.list("ncampaign:")).map((r) => r.value).filter((c) => c && c.businessId === user.id);
      if (ownCampaigns.length) return err(409, "This account runs its own national campaigns, so it cannot also sit on a local business's team. Use a separate account for the seat.");
    }
    // Stash the member's own pre-accept business (and market)
    // on the seat record BEFORE the mirror overwrites them, so
    // removal or leave can restore exactly what was there
    // (Build -353 fix pass, review M2).
    seat.priorBusiness = user.business ? JSON.parse(JSON.stringify(user.business)) : null;
    seat.priorMarket = user.market || null;
    // Mirror the owner's business onto the member's record, the
    // way the national accept does: their header and surfaces
    // name the business they work for, and seatOf is the pointer
    // the router's seat swap resolves on every request.
    const ob = ownerRec.business || {};
    user.business = {
      ...(user.business || {}),
      scope: ob.scope || "market",
      seatOf: businessId,
      businessName: ob.businessName || "",
      category: ob.category || "",
      about: ob.about || "",
      neighborhood: ob.neighborhood || "",
      zip: ob.zip || "",
    };
    if (ownerRec.market) user.market = ownerRec.market;
    await store.set(`user:${user.id}`, user);
    seat.status = "accepted";
    seat.memberId = user.id;
    seat.acceptedAt = nowIso();
    seat.updatedAt = nowIso();
    await store.set(`bseat:${businessId}:${myEmail}`, seat);
    await notifyUser(ownerRec.id, "business_seat_joined", `${user.name || myEmail} joined your team. They can now work in your business dashboard: offers, bookings, messages and reports.`, {}).catch(() => {});
    await logEvent({ type: "business_seat_accepted", actorId: user.id, actorRole: "business", subjectId: businessId, market: ownerRec.market || null, data: { email: myEmail } });
    return json(200, { ok: true, business: businessDisplayName(ownerRec) });
  }

  if (seg[2] === "leave" && method === "POST") {
    if (!user.business || !user.business.seatOf) return err(400, "This account is not sitting on a team.");
    const ownerRec = await store.get(`user:${user.business.seatOf}`);
    if (!ownerRec || !isLocalBusiness(ownerRec)) return err(400, "This account is not sitting on a local business team.");
    const key = `bseat:${ownerRec.id}:${myEmail}`;
    const seat = await store.get(key);
    if (seat) { seat.status = "left"; seat.updatedAt = nowIso(); await store.set(key, seat); }
    restoreLocalMember(user, seat);
    await store.set(`user:${user.id}`, user);
    await logEvent({ type: "business_seat_left", actorId: user.id, actorRole: "business", subjectId: ownerRec.id, market: ownerRec.market || null, data: { email: myEmail } });
    return json(200, { ok: true });
  }

  // ----- seat management: owner + admin (members only) -----
  const viewer = await resolveSeatViewer(user);
  if (!viewer) return err(404, "Not found");
  const { owner, viewerRole } = viewer;

  if (seg[2] === "role" && method === "POST") {
    if (viewerRole !== "owner") return err(403, "Only the account owner changes team roles.");
    const email = String(b.email || "").trim().toLowerCase();
    const role = String(b.role || "").trim().toLowerCase();
    if (role !== "admin" && role !== "member") return err(400, "A seat is an admin or a member. Pick one of those.");
    const key = `bseat:${owner.id}:${email}`;
    const seat = await store.get(key);
    if (!seat || seat.status === "removed" || seat.status === "left") return err(404, "That email is not on your team list.");
    seat.role = role;
    seat.updatedAt = nowIso();
    await store.set(key, seat);
    await logEvent({ type: "business_seat_role", actorId: user.id, actorRole: "business", subjectId: owner.id, market: owner.market || null, data: { email, role } });
    return json(200, { ok: true, seat: { email, role } });
  }

  if (seg.length === 2 && method === "GET") {
    if (viewerRole === "member") return err(403, "Only the account owner and admins manage the team seats.");
    const rows = await store.list(`bseat:${owner.id}:`);
    const seats = [];
    for (const r of rows) {
      const s = r.value;
      if (!s || s.status === "left" || s.status === "removed") continue;
      let memberName = "";
      if (s.memberId) { const m = await store.get(`user:${s.memberId}`); memberName = m ? (m.name || "") : ""; }
      seats.push({ email: s.email, status: s.status, role: seatRoleOf(s), memberName, invitedAt: s.createdAt, acceptedAt: s.acceptedAt || null });
    }
    seats.sort((a, z) => String(a.email).localeCompare(String(z.email)));
    return json(200, { seats, viewerRole });
  }

  if (seg.length === 2 && method === "POST") {
    if (viewerRole === "member") return err(403, "Only the account owner and admins manage the team seats.");
    const email = String(b.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err(400, "Enter the team member's email address.");
    if (email === String(owner.email || "").toLowerCase()) return err(400, "That is the owner's email. The owner is already on this account.");
    let role = String(b.role || "member").trim().toLowerCase();
    if (role !== "admin" && role !== "member") return err(400, "A seat is an admin or a member. Pick one of those.");
    if (role === "admin" && viewerRole !== "owner") return err(403, "Only the account owner adds an admin. Admins can invite members.");
    const key = `bseat:${owner.id}:${email}`;
    const existing = await store.get(key);
    if (existing && (existing.status === "invited" || existing.status === "accepted")) return err(409, "That email is already on your team list.");
    const seat = { businessId: owner.id, email, role, status: "invited", invitedBy: user.id, memberId: null, createdAt: nowIso(), updatedAt: nowIso(), acceptedAt: null };
    await store.set(key, seat);
    const idx = await store.get(`email:${email}`).catch(() => null);
    if (idx && idx.userId) await notifyUser(idx.userId, "business_seat_invite", `${businessDisplayName(owner)} invited you to join their team on Magpie. Open your dashboard to accept.`, {}).catch(() => {});
    await logEvent({ type: "business_seat_invited", actorId: user.id, actorRole: "business", subjectId: owner.id, market: owner.market || null, data: { email, role } });
    return json(201, { seat: { email, status: "invited", role, invitedAt: seat.createdAt } });
  }

  if (seg.length === 2 && method === "DELETE") {
    if (viewerRole === "member") return err(403, "Only the account owner and admins manage the team seats.");
    const email = String(b.email || "").trim().toLowerCase();
    const key = `bseat:${owner.id}:${email}`;
    const seat = await store.get(key);
    if (!seat || seat.status === "removed" || seat.status === "left") return err(404, "That email is not on your team list.");
    if (viewerRole === "admin" && seatRoleOf(seat) === "admin") return err(403, "Admins can remove member seats. Only the account owner removes an admin.");
    seat.status = "removed";
    seat.updatedAt = nowIso();
    await store.set(key, seat);
    if (seat.memberId) {
      const m = await store.get(`user:${seat.memberId}`);
      if (m && m.business && m.business.seatOf === owner.id) {
        restoreLocalMember(m, seat);
        await store.set(`user:${m.id}`, m);
      }
    }
    await logEvent({ type: "business_seat_removed", actorId: user.id, actorRole: "business", subjectId: owner.id, market: owner.market || null, data: { email } });
    return json(200, { ok: true });
  }

  return err(404, "Not found");
}

module.exports = { handleBizSeatsApi, seatRoleOf, resolveSeatViewer, businessDisplayName, isLocalBusiness };
