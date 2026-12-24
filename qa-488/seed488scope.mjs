// Item 6 (Build -488) API verification: By audience scope.
// Usage: node /tmp/seed488scope.mjs <port>
// Expects the dev server already running on <port> with a fresh DB
// and ADMIN_EMAIL=jeff@joinsignl.com / ADMIN_PASSWORD=ScopePass!488x.
const PORT = process.argv[2] || "8953";
const BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log("  PASS  " + name); }
  else { failed++; console.log("  FAIL  " + name + (extra ? " :: " + extra : "")); }
}
function client() {
  const jar = new Map();
  return async function call(method, p, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); }
    }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  };
}

const boot = await (await fetch(BASE + "/api/bootstrap")).json();
const cat = (boot.creatorCategories || ["Food & Drink"])[0];

const admin = client();
const adminLogin = await admin("POST", "/api/auth/login", { email: "jeff@joinsignl.com", password: "ScopePass!488x" });
check("admin login", adminLogin.status === 200, JSON.stringify(adminLogin.data).slice(0, 160));

// Business in Virginia Beach
const biz = client();
const bizReg = await biz("POST", "/api/auth/register", {
  role: "business", name: "Scope Owner", businessName: "Scope Test Bakery",
  email: "scopebiz@walkmail.dev", password: "scopepassword1",
  market: "Virginia Beach", city: "Virginia Beach", category: "Restaurant",
  planId: "growth", agreedTerms: true, agreedPostCompliance: true,
});
check("business register", bizReg.status === 201, JSON.stringify(bizReg.data).slice(0, 200));
const bizId = bizReg.data.user && bizReg.data.user.id;
await admin("POST", "/api/admin/review", { userId: bizId, decision: "approve" });
const act = await admin("POST", "/api/admin/businesses/activate", { userId: bizId });
check("business approved + activated", act.status === 200 && act.data.user.business.accessState === "active", JSON.stringify(act.data).slice(0, 160));

async function makeCreator({ email, handle, market, city, stack, remote }) {
  const c = client();
  const body = {
    role: "creator", quickClaim: true, email, password: "scopepassword1",
    market, city, handle, primaryPlatform: "instagram",
    audienceStack: { instagram: stack }, followerCount: stack,
    localAudiencePct: 50, categories: [cat],
    agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true,
  };
  if (remote !== undefined) body.openToRemoteOffers = remote;
  const r = await c("POST", "/api/auth/register", body);
  if (r.status !== 201) { check("register " + handle, false, JSON.stringify(r.data).slice(0, 200)); return null; }
  const id = r.data.user.id;
  const ap = await admin("POST", "/api/admin/review", { userId: id, decision: "approve" });
  if (!(ap.status === 200 && ap.data.user.status === "approved")) check("approve " + handle, false, JSON.stringify(ap.data).slice(0, 160));
  return id;
}

const idA = await makeCreator({ email: "londonremote@walkmail.dev", handle: "londonremote", market: "London", city: "London", stack: 9000, remote: true });
const idB = await makeCreator({ email: "milanremote@walkmail.dev", handle: "milanremote", market: "Milan", city: "Milan", stack: 12000, remote: true });
const idC = await makeCreator({ email: "milanoff@walkmail.dev", handle: "milanoff", market: "Milan", city: "Milan", stack: 15000, remote: false });
const idD = await makeCreator({ email: "londonoff@walkmail.dev", handle: "londonoff", market: "London", city: "London", stack: 20000, remote: false });
const idE = await makeCreator({ email: "vbremote@walkmail.dev", handle: "vbremote", market: "Virginia Beach", city: "Norfolk", stack: 11000, remote: true });
const idF = await makeCreator({ email: "parisdefault@walkmail.dev", handle: "parisdefault", market: "Paris", city: "Paris", stack: 13000, remote: undefined });

// Flag default: F never sent the field -> record must read false
const fc = client();
await fc("POST", "/api/auth/login", { email: "parisdefault@walkmail.dev", password: "scopepassword1" });
const fme = await fc("GET", "/api/auth/me");
check("flag defaults OFF when never sent", fme.data.user.creator.openToRemoteOffers === false, JSON.stringify(fme.data.user.creator.openToRemoteOffers));

const ids = (r) => (r.data.creators || []).map((c) => c.userId);

// Country scope: Italy -> only B (Milan, flag ON). Not C (flag OFF).
const italy = await biz("GET", "/api/discover/audience?scope=country&country=" + encodeURIComponent("Italy"));
check("country Italy returns 200 + scope echo", italy.status === 200 && italy.data.scope === "country", JSON.stringify(italy.data).slice(0, 160));
check("country Italy includes Milan flag-ON creator", ids(italy).includes(idB), ids(italy).join(","));
check("country Italy excludes Milan flag-OFF creator", !ids(italy).includes(idC));
check("country Italy excludes London flag-ON creator", !ids(italy).includes(idA));
const bCard = (italy.data.creators || []).find((c) => c.userId === idB);
check("country card is posts_only + remoteOffers", !!bCard && bCard.bookingKind === "posts_only" && bCard.remoteOffers === true && bCard.homeMarket === "Milan", JSON.stringify(bCard || {}).slice(0, 200));

// Anywhere scope: A + B only. Not C/D (flag off), not E (business's own market), not F (default off).
const anyw = await biz("GET", "/api/discover/audience?scope=anywhere");
check("anywhere includes London + Milan flag-ON", ids(anyw).includes(idA) && ids(anyw).includes(idB), ids(anyw).join(","));
check("anywhere excludes flag-OFF creators", !ids(anyw).includes(idC) && !ids(anyw).includes(idD));
check("anywhere excludes own-market creator (pools never mix)", !ids(anyw).includes(idE));
check("anywhere excludes default-off creator", !ids(anyw).includes(idF));

// Market scope unchanged: London market pool is the audience-listed pool; home-London creators never appear.
const london = await biz("GET", "/api/discover/audience?market=" + encodeURIComponent("London"));
check("market scope still answers", london.status === 200 && Array.isArray(london.data.creators));
check("market scope excludes home-market creators", !ids(london).includes(idA) && !ids(london).includes(idD));

// Country scope with no country -> empty, not an error.
const noc = await biz("GET", "/api/discover/audience?scope=country");
check("country scope without country returns empty", noc.status === 200 && (noc.data.creators || []).length === 0);

console.log(`\nSCOPE API: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
