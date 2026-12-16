// verify-build426.mjs — Build -426: SILENT Reject + Restore
// on the admin Review screen (Jeff, 2026-12-16).
//
//   - POST /admin/review/bulk-reject moves PENDING records to
//     rejected with NO email of any kind (no rejection email,
//     no fan-out, no manager notify), logging each decision
//     with silent: true. Only pending records may move: an
//     approved record aimed at this path is skipped untouched.
//   - POST /admin/review/restore brings a rejected record back
//     to pending (review stamps cleared, event logged, no
//     email). Approved or pending records are skipped.
//   - The Review List and Table views gain a Reject selected
//     button next to Approve selected, a per-row Reject button
//     in both pending renderers, and a Rejected block under
//     Decided with a Restore button per row.
//
// Proven here:
//   A. Source pins: both routes exist; the bulk-reject slice
//      carries the pending-only status guard and NO
//      deliverEmail call; the restore slice only fires on
//      status "rejected" and sends nothing; the client pins
//      (Reject selected, per-row Reject in both renderers, the
//      appended table column, the Rejected block + Restore,
//      the plain no-email confirm copy, no em dashes in the
//      new copy); both stamps read 2026.12.16-426; the router
//      store.get( count is 623 (621 at -425 plus one point get
//      per new route, the bulk-approve pattern, no prefix
//      scans: LOADER RULE).
//   B. Behavioral: bulk-rejecting 2 pending creators rejects
//      both, logs one silent application_rejected event each
//      and ZERO *_email_sent events; headline counts drop by
//      exactly the rejected pending count with approved
//      unchanged; an APPROVED creator aimed at bulk-reject is
//      skipped and stays approved with no event and no email;
//      a tester-flagged pending record rejects the same way;
//      restore returns a rejected record to pending (stamps
//      cleared, event logged, back in the queue) and skips an
//      approved record untouched; empty and oversize bulks are
//      refused; a non-admin is refused; the single emailed
//      reject and the bulk approve still behave.
// Run: node scripts/verify-build426.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build426-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
process.env.ADMIN_PASSWORD = ["verify", "admin", "pass"].join("-");
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { handler } = require("../netlify/functions/api.js");
const { runApprovalFanout246 } = require("../netlify/functions/lib/router.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");

check("both new routes exist",
  routerSrc.includes('seg[2] === "bulk-reject"') && routerSrc.includes('seg[2] === "restore"'), "");
const rejSlice = routerSrc.slice(routerSrc.indexOf('seg[2] === "bulk-reject"'), routerSrc.indexOf('seg[2] === "restore"'));
check("bulk-reject refuses empty and oversize selections in the bulk-approve wording style",
  rejSlice.includes("No applications were selected.") && rejSlice.includes("Reject at most 100 at a time."), "");
check("bulk-reject carries the hard pending-only status guard",
  rejSlice.includes('target.status !== "pending"'), "");
check("bulk-reject logs each rejection silent, via review_reject_426",
  rejSlice.includes("silent: true") && rejSlice.includes('via: "review_reject_426"')
  && rejSlice.includes('type: "application_rejected"'), "");
check("bulk-reject logs one summary event applications_bulk_rejected",
  rejSlice.includes('type: "applications_bulk_rejected"'), "");
check("bulk-reject handler contains NO deliverEmail call (the silence pin)",
  !rejSlice.includes("deliverEmail"), "");
const restoreSlice = routerSrc.slice(routerSrc.indexOf('seg[2] === "restore"'), routerSrc.indexOf("Profile backfill on demand"));
check("restore only fires on status rejected",
  restoreSlice.includes('target.status !== "rejected"'), "");
check("restore logs application_restored via review_restore_426 and sends nothing",
  restoreSlice.includes('type: "application_restored"') && restoreSlice.includes('via: "review_restore_426"')
  && !restoreSlice.includes("deliverEmail"), "");
check("both new routes check market scope like the decision core",
  rejSlice.includes("perms138.inMarketScope(user, target)") && restoreSlice.includes("perms138.inMarketScope(user, target)"), "");

check("client: Reject selected button sits in the bulk bar with the danger style",
  appSrc.includes(`<button class="btn small-btn danger" id="apps-reject-btn-\${role}"`)
  && appSrc.includes("adminAppRejectSelected243('${role}')\">Reject selected</button>"), "");
check("client: the selection refresh toggles the reject button too",
  appSrc.includes("apps-reject-btn-${role}") && appSrc.includes("rejectBtn.disabled = !sel.size"), "");
check("client: the silent reject and restore flows exist",
  appSrc.includes("async function adminAppRejectSelected243(role)")
  && appSrc.includes("async function adminAppRejectOne243(role, id)")
  && appSrc.includes("function adminAppRejectedHtml426(role, rejected)")
  && appSrc.includes("async function adminAppRestore426(id)")
  && appSrc.includes('api("POST", "/admin/review/bulk-reject", { userIds: chunkIds }, { deadlineMs: 60000 })')
  && appSrc.includes('api("POST", "/admin/review/restore", { userId: id }, { deadlineMs: 60000 })'), "");
const listSeg = appSrc.slice(appSrc.indexOf("function adminAppListPending243"), appSrc.indexOf("function adminAppTablePending243"));
const tableSeg = appSrc.slice(appSrc.indexOf("function adminAppTablePending243"), appSrc.indexOf("function adminAppSelRefresh243"));
check("client: per-row Reject button in the List renderer",
  listSeg.includes(`<button class="btn small-btn danger" onclick="adminAppRejectOne243('\${role}', '\${u.id}')">Reject</button>`), "");
check("client: per-row Reject button in the Table renderer",
  tableSeg.includes(`onclick="adminAppRejectOne243('\${role}', '\${u.id}')">Reject</button>`), "");
check("client: the six review columns still match as one contiguous string, with Decision appended after Claimed",
  appSrc.includes("<th>Name / handle</th><th>City</th><th>Followers</th><th>Local %</th><th>Profile complete</th><th>Claimed</th>")
  && appSrc.includes("<th>Claimed</th><th>Decision</th>"), "");
check("client: the Rejected block renders its heading, empty line and Restore buttons",
  appSrc.includes("Rejected (${rejected.length})") && appSrc.includes("No rejected applications.")
  && appSrc.includes(`onclick="adminAppRestore426('\${u.id}')">Restore</button>`)
  && appSrc.includes("adminAppDecidedHtml187(decOnly) + adminAppRejectedHtml426(role, rejected426)"), "");
check("client: the confirm copy says plainly that rejecting sends no email and records can be brought back",
  appSrc.includes("Rejecting sends no email to anyone.")
  && appSrc.includes("Rejecting sends no email to them.")
  && appSrc.includes("can be brought back from the Rejected list in this section"), "");
check("client: no em dashes in the new -426 copy",
  !appSrc.slice(appSrc.indexOf("// Build -426: silent bulk reject"), appSrc.indexOf("function adminAppSearchApply187")).includes("—"), "");

const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
check("server stamp is 2026.12.16-426", buildJs.includes('BUILD_ID = "2026.12.16-426"'), "");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("client stamps are 2026.12.16-426 (6 spots)",
  (indexHtml.match(/2026\.12\.16-426/g) || []).length === 6,
  String((indexHtml.match(/2026\.12\.16-426/g) || []).length));
const getCount = (routerSrc.match(/store\.get\(/g) || []).length;
check("router store.get( count is 623 (621 at -425 + 2 point gets, one per new route; LOADER RULE)",
  getCount === 623, String(getCount));

// --- B: behavioral ---------------------------------------------
console.log("== B: behavioral (silent reject, no regression, restore) ==");
function makeClient() {
  const jar = new Map();
  return async function api(method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({
      httpMethod: method, path: url.pathname, headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false,
    });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data };
  };
}
async function allEvents() {
  const rows = await store.list("event:");
  return rows.map((r) => r.value).filter(Boolean);
}
const eventsFor = async (userId, type) => (await allEvents()).filter((e) => e.subjectId === userId && e.type === type);
const emailsSentTo = async (userId) => (await allEvents()).filter((e) => e.subjectId === userId && /_email_sent$/.test(e.type));

const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
check("admin signs in", login.status === 200, `${login.status}`);

async function claimCreator(handle, followers) {
  const c = makeClient();
  const reg = await c("POST", "/api/auth/register", { role: "creator", quickClaim: true, handle, market: "Nashville", email: `${handle}@fixtures.dev`, password: [handle, "pass", "123"].join("-"), agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true, agreedHonestPosts: true, followerCount: followers, localAudiencePct: 40 });
  const id = reg.data && reg.data.user && reg.data.user.id;
  // Build -420 stamps @fixtures.dev signups tester at birth, so
  // they never enter the headline counts or the pending queue.
  // These fixtures stand in for real people: clear the stamp on
  // the stored record (the dedicated tester fixture below puts
  // it back on its own record).
  if (id) {
    const rec = await store.get(`user:${id}`);
    if (rec && rec.tester) { delete rec.tester; delete rec.testExcluded; await store.set(`user:${id}`, rec); }
  }
  return { client: c, reg, id };
}

const c1 = await claimCreator("silentone424", 1200);
const c2 = await claimCreator("silenttwo424", 1300);
check("two pending fixture creators claim spots", c1.reg.status === 201 && !!c1.id && c2.reg.status === 201 && !!c2.id, `${c1.reg.status} ${c2.reg.status}`);
const appr = await claimCreator("keepapproved424", 1500);
check("a third fixture creator claims a spot", appr.reg.status === 201 && !!appr.id, `${appr.reg.status}`);
const apprBulk = await admin("POST", "/api/admin/review/bulk", { userIds: [appr.id] });
await runApprovalFanout246();
check("the third fixture is approved through the existing bulk approve",
  apprBulk.status === 200 && apprBulk.data.approved === 1, `${apprBulk.status} ${JSON.stringify(apprBulk.data).slice(0, 160)}`);
const testerFx = await claimCreator("silenttester424", 1100);
check("a tester fixture creator claims a spot", testerFx.reg.status === 201 && !!testerFx.id, `${testerFx.reg.status}`);
const testerRec0 = await store.get(`user:${testerFx.id}`);
testerRec0.tester = true;
await store.set(`user:${testerFx.id}`, testerRec0);

const before = await admin("GET", "/api/admin/applications");
const sumBefore = before.data.summary;
check("headline counts before: pending and approved read from the applications summary",
  !!sumBefore && sumBefore.all.pending >= 2 && sumBefore.all.approved >= 1,
  JSON.stringify(sumBefore && sumBefore.all));

// (1) The silent bulk reject itself.
const rej = await admin("POST", "/api/admin/review/bulk-reject", { userIds: [c1.id, c2.id] });
check("bulk-reject of 2 pending creators returns 200 with rejected=2, total=2",
  rej.status === 200 && rej.data.rejected === 2 && rej.data.total === 2
  && (rej.data.results || []).every((r) => r.outcome === "rejected"),
  `${rej.status} ${JSON.stringify(rej.data).slice(0, 200)}`);
const rec1 = await store.get(`user:${c1.id}`);
const rec2 = await store.get(`user:${c2.id}`);
check("both records are now rejected, stamped with reviewer and time",
  !!rec1 && rec1.status === "rejected" && !!rec1.reviewedAt && !!rec1.reviewedBy
  && !!rec2 && rec2.status === "rejected", `${rec1 && rec1.status} ${rec2 && rec2.status}`);
let silentEventsOk = true;
for (const f of [c1, c2]) {
  const ev = await eventsFor(f.id, "application_rejected");
  if (ev.length !== 1 || !ev[0].data || ev[0].data.silent !== true || ev[0].data.via !== "review_reject_426") silentEventsOk = false;
}
check("one application_rejected event each, carrying silent: true", silentEventsOk, "");
check("ZERO email_sent events of any type for the rejected pair (the silence proof)",
  (await emailsSentTo(c1.id)).length === 0 && (await emailsSentTo(c2.id)).length === 0, "");
const summaries = (await allEvents()).filter((e) => e.type === "applications_bulk_rejected");
check("one applications_bulk_rejected summary event was logged",
  summaries.length === 1 && summaries[0].data && summaries[0].data.requested === 2 && summaries[0].data.rejected === 2 && summaries[0].data.skipped === 0,
  JSON.stringify(summaries.map((e) => e.data)));

// (2) Headline counts move exactly by the rejected pending count.
const after = await admin("GET", "/api/admin/applications");
const sumAfter = after.data.summary;
check("pending count drops by exactly 2 and approved count is unchanged",
  sumAfter.all.pending === sumBefore.all.pending - 2 && sumAfter.all.approved === sumBefore.all.approved,
  `${JSON.stringify(sumBefore.all)} -> ${JSON.stringify(sumAfter.all)}`);
check("realCreators (approved + pending) drops by exactly 2, so rejected records are excluded",
  sumAfter.realCreators === sumBefore.realCreators - 2,
  `${sumBefore.realCreators} -> ${sumAfter.realCreators}`);
const decIds = ((after.data && after.data.decided) || []).map((u) => u.id);
check("both rejected records ride the decided list the Rejected block reads",
  decIds.includes(c1.id) && decIds.includes(c2.id), "");

// (3) The no-regression proof: an approved record cannot move.
const rejApproved = await admin("POST", "/api/admin/review/bulk-reject", { userIds: [appr.id] });
const apprRec = await store.get(`user:${appr.id}`);
check("bulk-reject aimed at an APPROVED creator is skipped and the record stays approved",
  rejApproved.status === 200 && (rejApproved.data.results || [])[0].outcome === "skipped"
  && !!apprRec && apprRec.status === "approved",
  `${rejApproved.status} ${JSON.stringify(rejApproved.data).slice(0, 160)}`);
check("no rejection event and no new email for the approved record",
  (await eventsFor(appr.id, "application_rejected")).length === 0
  && (await emailsSentTo(appr.id)).filter((e) => e.type !== "approval_email_sent").length === 0, "");

// (4) A tester-flagged pending record rejects the same way.
const rejTester = await admin("POST", "/api/admin/review/bulk-reject", { userIds: [testerFx.id] });
const testerRec = await store.get(`user:${testerFx.id}`);
check("the tester-flagged pending fixture rejects the same way, silently",
  rejTester.status === 200 && (rejTester.data.results || [])[0].outcome === "rejected"
  && !!testerRec && testerRec.status === "rejected"
  && (await emailsSentTo(testerFx.id)).length === 0,
  `${rejTester.status}`);

// (5) Restore.
const rest1 = await admin("POST", "/api/admin/review/restore", { userId: c1.id });
const rec1b = await store.get(`user:${c1.id}`);
check("restore returns the rejected record to pending with review stamps cleared",
  rest1.status === 200 && rest1.data.restored === 1
  && !!rec1b && rec1b.status === "pending" && !rec1b.reviewedBy && !rec1b.reviewedAt,
  `${rest1.status} ${JSON.stringify(rest1.data).slice(0, 160)}`);
check("an application_restored event was logged for the restore",
  (await eventsFor(c1.id, "application_restored")).length === 1, "");
const appsAfterRestore = await admin("GET", "/api/admin/applications");
const pendIds = ((appsAfterRestore.data && appsAfterRestore.data.pending) || []).map((u) => u.id);
check("the restored record appears in the applications pending list again",
  pendIds.includes(c1.id) && !pendIds.includes(c2.id), "");
const restList = await admin("POST", "/api/admin/review/restore", { userIds: [c2.id] });
check("restore also accepts a userIds list",
  restList.status === 200 && restList.data.restored === 1
  && (await store.get(`user:${c2.id}`)).status === "pending", `${restList.status}`);
const restApproved = await admin("POST", "/api/admin/review/restore", { userId: appr.id });
const apprRec2 = await store.get(`user:${appr.id}`);
check("restore aimed at an approved record is skipped and untouched",
  restApproved.status === 200 && (restApproved.data.results || [])[0].outcome === "skipped"
  && !!apprRec2 && apprRec2.status === "approved"
  && (await eventsFor(appr.id, "application_restored")).length === 0, `${restApproved.status}`);

// (6) Refusals at the door.
const empty = await admin("POST", "/api/admin/review/bulk-reject", { userIds: [] });
check("an empty bulk-reject is refused with a 400", empty.status === 400, `${empty.status}`);
const oversize = await admin("POST", "/api/admin/review/bulk-reject", { userIds: Array.from({ length: 101 }, (_, i) => `usr_nope424_${i}`) });
check("a bulk-reject over 100 is refused with a 400", oversize.status === 400, `${oversize.status}`);
const nonAdmin = await c1.client("POST", "/api/admin/review/bulk-reject", { userIds: [c2.id] });
check("a non-admin caller cannot use the bulk-reject route", nonAdmin.status >= 400, `${nonAdmin.status}`);
const nonAdminRestore = await c1.client("POST", "/api/admin/review/restore", { userId: c2.id });
check("a non-admin caller cannot use the restore route", nonAdminRestore.status >= 400, `${nonAdminRestore.status}`);

// (7) The existing paths still behave.
const solo = await claimCreator("stillsolo424", 1600);
const bulkApprove = await admin("POST", "/api/admin/review/bulk", { userIds: [solo.id] });
await runApprovalFanout246();
check("the existing bulk approve still approves, with its approval email",
  bulkApprove.status === 200 && bulkApprove.data.approved === 1
  && (await store.get(`user:${solo.id}`)).status === "approved"
  && (await emailsSentTo(solo.id)).some((e) => e.type === "approval_email_sent"), `${bulkApprove.status}`);
const emailed = await claimCreator("stillemail424", 1600);
const singleReject = await admin("POST", "/api/admin/review", { userId: emailed.id, decision: "reject" });
check("the existing single emailed reject still rejects, with its rejection email",
  singleReject.status === 200 && singleReject.data.user.status === "rejected"
  && (await emailsSentTo(emailed.id)).some((e) => e.type === "rejection_email_sent"), `${singleReject.status}`);

console.log(`\nverify-build426: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
