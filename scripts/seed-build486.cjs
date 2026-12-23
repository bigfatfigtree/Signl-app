// Build -486 verification seed: writes one local-store DB the
// control (pristine origin/main) and fixed trees both serve, so
// endpoint payloads can be diffed on identical data.
// Run: SIGNL_LOCAL=1 SIGNL_LOCAL_DB=<path> node scripts/seed-build486.cjs
process.env.SIGNL_LOCAL = "1";
const store = require("../netlify/functions/lib/store");
const auth = require("../netlify/functions/lib/auth");

const PW = process.env.SEED_PW || "creator-pass-486";
function pw() { return auth.hashPassword(PW); }
const T0 = "2026-12-20T12:00:00.000Z";

function user(o) {
  const { salt, hash } = pw();
  return { passwordSalt: salt, passwordHash: hash, createdAt: T0, updatedAt: T0, ...o };
}

(async () => {
  const records = {};
  const put = (k, v) => { records[k] = v; };

  // --- creators ---
  put("user:c1", user({
    id: "c1", role: "creator", name: "Casey One", email: "c1@fixtures.dev", status: "approved",
    market: "Nashville", city: "Nashville", country: "United States",
    creator: { handle: "caseyone", audienceStack: { instagram: 10000, tiktok: 5000 }, platformLocalPct: { instagram: 40, tiktok: 20 }, localAudiencePct: 33, categories: ["Food & Drink"] },
  }));
  put("user:c2", user({
    id: "c2", role: "creator", name: "Casey Two", email: "c2@fixtures.dev", status: "pending",
    market: "Nashville", city: "Nashville", country: "United States",
    creator: { handle: "caseytwo", audienceStack: { instagram: 2000 }, platformLocalPct: {}, localAudiencePct: 50, categories: ["Fitness"] },
  }));
  put("user:c3", user({
    id: "c3", role: "creator", name: "Casey Three", email: "c3@fixtures.dev", status: "approved",
    market: "Franklin", city: "Franklin", country: "United States",
    creator: { handle: "caseythree", audienceStack: { instagram: 7000 }, platformLocalPct: { instagram: 25 }, categories: ["Travel"] },
  }));
  put("user:c4", user({
    id: "c4", role: "creator", name: "Casey Four", email: "c4@fixtures.dev", status: "approved",
    market: "Not listed yet", city: "Franklin", country: "United States",
    creator: { handle: "caseyfour", audienceStack: { instagram: 3000 }, platformLocalPct: {}, localAudiencePct: 10, categories: ["Music"] },
  }));
  put("user:c5", user({
    id: "c5", role: "creator", name: "Tester Five", email: "c5@fixtures.dev", status: "approved", tester: true,
    market: "Nashville", city: "Nashville", country: "United States",
    creator: { handle: "testerfive", audienceStack: { instagram: 99999 }, platformLocalPct: { instagram: 90 }, categories: [] },
  }));
  put("user:c6", user({
    id: "c6", role: "creator", name: "Deleted Six", email: "c6@fixtures.dev", status: "approved", accountDeleted: true,
    market: "Nashville", city: "Nashville", country: "United States",
    creator: { handle: "deletedsix", audienceStack: { instagram: 88888 }, platformLocalPct: { instagram: 90 }, categories: [] },
  }));
  put("user:c7", user({
    id: "c7", role: "creator", name: "Casey Seven", email: "c7@fixtures.dev", status: "approved",
    market: "Miami", city: "Miami", country: "United States",
    creator: { handle: "caseyseven", audienceStack: { youtube: 4000, instagram: 1000 }, platformLocalPct: { youtube: 60 }, localAudiencePct: 15, categories: ["Beauty"] },
  }));

  // --- businesses ---
  put("user:b1", user({
    id: "b1", role: "business", name: "Biz One", email: "b1@fixtures.dev", status: "approved",
    market: "Nashville", city: "Nashville", country: "United States",
    business: { businessName: "Fixture Biz One", category: "Restaurant" },
  }));
  put("user:b2", user({
    id: "b2", role: "business", name: "Tester Biz", email: "b2@fixtures.dev", status: "approved", tester: true,
    market: "Nashville", city: "Nashville", country: "United States",
    business: { businessName: "Tester Biz Two", category: "Retail" },
  }));
  put("user:b3", user({
    id: "b3", role: "business", name: "Deleted Biz", email: "b3@fixtures.dev", status: "approved", accountDeleted: true,
    market: "Nashville", city: "Nashville", country: "United States",
    business: { businessName: "Deleted Biz Three", category: "Retail" },
  }));

  // email index records (login resolves through these)
  for (const id of ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "b1", "b2", "b3"]) {
    const u = records[`user:${id}`];
    put(`email:${u.email}`, { userId: id });
  }

  // --- pitches for c1 ---
  put("pitch:p1", { id: "p1", creatorId: "c1", businessId: "b1", status: "new", createdAt: "2026-12-22T09:00:00.000Z", market: "Nashville", reason: "fit", textForCreator: "Pitch one for creator", textForBusiness: "Pitch one for business", savedBy: [] });
  put("pitch:p2", { id: "p2", creatorId: "c1", businessId: "b3", status: "new", createdAt: "2026-12-22T10:00:00.000Z", market: "Nashville", reason: "fit", textForCreator: "Pitch two for creator", textForBusiness: "Pitch two for business", savedBy: [] });
  put("pitch:p3", { id: "p3", creatorId: "c1", businessId: "b2", status: "dismissed", createdAt: "2026-12-22T11:00:00.000Z", market: "Nashville", reason: "fit", textForCreator: "Pitch three", textForBusiness: "Pitch three", savedBy: [] });

  // --- bookings + licenses for c1 ---
  put("booking:bk1", { id: "bk1", creatorId: "c1", businessId: "b1", createdAt: T0, paidLane: { rate: 200, creatorNet: 194, escrowState: "held" } });
  put("booking:bk2", { id: "bk2", creatorId: "c1", businessId: "b2", createdAt: T0, paidLane: { rate: 300, creatorNet: 291, escrowState: "held" } });
  put("booking:bk3", { id: "bk3", creatorId: "c1", businessId: "b1", createdAt: T0, paidLane: { rate: 100, creatorNet: 97, escrowState: "released", funds: { state: "released" } } });
  put("license:l1", { id: "l1", creatorId: "c1", businessId: "b1", status: "pending", escrowState: "held", creatorNet: 50 });
  put("license:l2", { id: "l2", creatorId: "c1", businessId: "b2", status: "granted", creatorNet: 70 });
  put("license:l3", { id: "l3", creatorId: "c1", businessId: "b3", status: "granted", creatorNet: 30 });

  for (const [k, v] of Object.entries(records)) await store.set(k, v);
  console.log(`seeded ${Object.keys(records).length} records`);
})().catch((e) => { console.error(e); process.exit(1); });
