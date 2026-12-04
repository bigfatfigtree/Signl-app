#!/usr/bin/env node
// One-time audience correction: Alessandra Mayr (2026-12-03).
//
// WHY: Alessandra typed her counts at sign-up as "32.6k"
// (Instagram) and "134k" (TikTok). The pre-fix parsers shrank
// them twice over — her live record reads Instagram 32, TikTok
// 134, total 166 (verified in the admin console 2026-12-03).
// Her true counts, from her own email: Instagram 32,600,
// TikTok 134,000. Until the count-parsing fix there was NO way
// to correct a stored record; the fix build adds the admin-only
// POST /api/admin/repairs/audience endpoint this script calls.
//
// RUN ONLY AFTER the fix/count-parsing-2026-12-03 bundle (or any
// bundle carrying it) is deployed. Steps:
//   1. Dry run first and read the before/after it prints:
//        node scripts/correct-alessandra-audience-2026-12-03.mjs --dry-run
//      Expect before = { instagram: 32, tiktok: 134 },
//      followerCount 32, totalAudience 166. If the before values
//      are anything else, STOP and re-check by hand — the record
//      may already have been corrected or changed.
//   2. The real run (same command without --dry-run). Expect
//      after/readBack = { instagram: 32600, tiktok: 134000 },
//      followerCount 32600, totalAudience 166600.
//   The sweep token comes from $SIGNL_SWEEP_TOKEN or --token,
//   the same credential the other admin repair runners use; an
//   admin browser session cookie works too but the token is the
//   scripted path. The script refuses to run without one, and
//   aborts if the response's readBack does not match the plan.
const args = process.argv.slice(2);
const argOf = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const BASE = argOf("--base", "https://app.magpielocal.com").replace(/\/$/, "");
const TOKEN = argOf("--token", process.env.SIGNL_SWEEP_TOKEN || "");
const DRY = args.includes("--dry-run");

const PAYLOAD = {
  handle: "alemayr",
  email: "business@alemayr.com",
  audienceStack: { instagram: 32600, tiktok: 134000 },
  followerCount: 32600,
  dryRun: DRY,
};
const EXPECT_AFTER = { instagram: 32600, tiktok: 134000 };

if (!TOKEN) {
  console.error("No sweep token: set $SIGNL_SWEEP_TOKEN or pass --token. Refusing to run.");
  process.exit(2);
}

const res = await fetch(`${BASE}/api/admin/repairs/audience`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-signl-sweep-token": TOKEN },
  body: JSON.stringify(PAYLOAD),
});
const data = await res.json().catch(() => null);
console.log(`POST ${BASE}/api/admin/repairs/audience -> ${res.status}`);
console.log(JSON.stringify(data, null, 2));
if (!res.ok || !data || data.ok !== true) {
  console.error("Correction did not land; see the response above.");
  process.exit(1);
}
const rb = data.readBack || {};
const stackOk = rb.audienceStack && rb.audienceStack.instagram === EXPECT_AFTER.instagram && rb.audienceStack.tiktok === EXPECT_AFTER.tiktok;
const countsOk = rb.followerCount === 32600 && rb.totalAudience === 166600;
if (!DRY && !(stackOk && countsOk)) {
  console.error("Read-back does not match the plan (expected instagram 32600, tiktok 134000, followerCount 32600, totalAudience 166600). Investigate before doing anything else.");
  process.exit(1);
}
console.log(DRY ? "Dry run OK: before/after shown above, nothing written." : "Correction verified in the read-back: Alessandra's record now carries her true counts.");
