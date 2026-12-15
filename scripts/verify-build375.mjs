#!/usr/bin/env node
// Build -367 fixture suite: POST /api/admin/repairs/languages —
// the admin languages repair tool (Part 1 of the admin-
// languages build). It mirrors the audience-correction repair
// exactly: sweep token OR admin session, else 403 "Admin
// only"; target resolution userId -> email: index -> handle
// via normalizeHandle over allUsers() (409 multi-match, 404
// not found, 400 not a creator record). Set mode validates
// with cleanLanguages362 (off-list refused naming the value,
// null clears, dedupe, cap 20), writes ONLY creator.languages
// (+ updatedAt), audit-logs admin_languages_set with
// before/after, and reads the record back from the store.
// dryRun validates + reports but writes nothing and logs
// nothing. Inspect mode returns ONLY the language-relevant
// evidence fields and writes nothing. LOADER RULE: no new
// store reads beyond the audience repair's single-record gets
// (+ the handle path's allUsers(), identical to audience).
// Run: node scripts/verify-build375.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp ==");
check("BUILD_ID is 2026.12.15-401", buildJs.includes('exports.BUILD_ID = "2026.12.15-401"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-401"'));

console.log("== architecture (static): the languages repair ==");
const rStart = routerJs.indexOf('seg[2] === "languages"');
const rEnd = rStart >= 0 ? routerJs.indexOf("// Market launch (Build -278)", rStart) : -1;
const rSlice = rStart >= 0 && rEnd > rStart ? routerJs.slice(Math.max(0, rStart - 200), rEnd) : "";
check("POST /admin/repairs/languages handler found", rSlice.length > 1000, `len=${rSlice.length}`);
check("route is POST admin/repairs/languages", rSlice.includes('method === "POST" && seg[0] === "admin" && seg[1] === "repairs" && seg[2] === "languages"'));
check("auth: sweep token header + env, else admin session, else 403 Admin only",
  rSlice.includes('process.env.SIGNL_SWEEP_TOKEN') && rSlice.includes('"x-signl-sweep-token"') && rSlice.includes('"X-Signl-Sweep-Token"') &&
  rSlice.includes('if (!tokenOk && (!user || user.role !== "admin")) return err(403, "Admin only");'));
check("target resolution mirrors audience: userId get, email: index, handle via normalizeHandle over allUsers()",
  rSlice.includes("store.get(`user:${b.userId}`)") && rSlice.includes("store.get(`email:${String(b.email).toLowerCase()}`)") &&
  rSlice.includes("normalizeHandle(b.handle)") && rSlice.includes("await allUsers()"));
check("multi-match handle -> 409 naming userId instead", rSlice.includes("return err(409,") && rSlice.includes("correct by userId instead"));
check("not found -> 404 Creator not found", rSlice.includes('return err(404, "Creator not found")'));
check("non-creator -> 400 Target is not a creator record", rSlice.includes('if (target.role === "admin" || !target.creator) return err(400, "Target is not a creator record")'));
check("set validates with the existing cleanLanguages362", rSlice.includes("cleanLanguages362(b ? b.languages : undefined)") && rSlice.includes("if (langRes.error) return err(400, langRes.error);"));
check("write touches ONLY creator.languages + updatedAt, via store.set user:<id>",
  rSlice.includes("c.languages = [...after];") && rSlice.includes("target.updatedAt = nowIso();") && rSlice.includes("await store.set(`user:${target.id}`, target);") &&
  !/c\.(bio|spanishContent|spanishAudiencePct)\s*=[^=]/.test(rSlice) && !/target\.lang\s*=[^=]/.test(rSlice));
check("audit event admin_languages_set with handle/before/after/via",
  rSlice.includes('logEvent({ type: "admin_languages_set"') && rSlice.includes('actorRole: "admin"') &&
  rSlice.includes("data: { handle: c.handle, before, after, via: tokenOk && !user ? \"sweep_token\" : \"admin_session\" }"));
check("dryRun guards the write + the event (both inside if (!dryRun))",
  rSlice.indexOf("if (!dryRun) {") >= 0 && rSlice.indexOf("if (!dryRun) {") < rSlice.indexOf("c.languages = [...after];") && rSlice.indexOf("c.languages = [...after];") < rSlice.indexOf("const saved = dryRun ? target"));
check("response reads the record back from the store", rSlice.includes("const saved = dryRun ? target : await store.get(`user:${target.id}`);") && rSlice.includes("readBack: { languages:"));
check("inspect mode: inspect === true, field-scoped return, before any validation/write",
  rSlice.includes('if (b && b.inspect === true) {') && rSlice.indexOf('b.inspect === true') < rSlice.indexOf("cleanLanguages362(b ? b.languages") &&
  rSlice.includes("spanishContent:") && rSlice.includes("spanishAudiencePct:") && rSlice.includes("lang: target.lang || null") && rSlice.includes("bio: c.bio || null"));
check("LOADER RULE: no store.list / listKeys / prefix scans in the handler", !rSlice.includes("store.list") && !rSlice.includes("listKeys"));

// ---------- live fixture server ----------
const DB = fs.mkdtempSync("/tmp/signl-build375-") + "/db.json";
const PW = "verify-build375-pass";
const SALT = "verifybuild375salt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
{
  const seed = {};
  const mk = (id, over) => {
    const u = Object.assign({ id, role: "creator", email: `${id}@fixtures.dev`, name: id, passwordHash: HASH, passwordSalt: SALT, status: "approved", market: "Virginia Beach", city: "Virginia Beach", createdAt: iso(nowMs - 20 * 86400000), updatedAt: iso(nowMs - 86400000), tester: false,
      creator: { handle: id, categories: ["Food & Drink"], audienceStack: { instagram: 7000 }, totalAudience: 7000, languages: ["English"] } }, over);
    seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id };
  };
  mk("langa367", { lang: "es", creator: { handle: "langa367", categories: ["Food & Drink"], audienceStack: { instagram: 7000 }, totalAudience: 7000, languages: ["English"], spanishContent: true, spanishAudiencePct: 25, bio: "Hola, I post about food in Virginia Beach." } });
  mk("dup367a", { creator: { handle: "duphandle367", categories: [], audienceStack: { instagram: 900 }, totalAudience: 900, languages: ["English"] } });
  mk("dup367b", { creator: { handle: "duphandle367", categories: [], audienceStack: { instagram: 800 }, totalAudience: 800, languages: ["French"] } });
  mk("admin367", { role: "admin", creator: undefined });
  mk("biz367", { role: "business", creator: undefined, business: { name: "Biz 367" } });
  fs.writeFileSync(DB, JSON.stringify(seed));
}

const PORT = 9367;
const BASE = `http://127.0.0.1:${PORT}`;
const SWEEP = "suite-sweep-token-367";
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, SIGNL_SWEEP_TOKEN: SWEEP };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
const readDb = () => JSON.parse(fs.readFileSync(DB, "utf8"));
const recordStr = (id) => JSON.stringify(readDb()[`user:${id}`]);
const langEvents = () => Object.values(readDb()).filter((v) => v && v.type === "admin_languages_set");

async function login(id) {
  const r = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `${id}@fixtures.dev`, password: PW }) });
  const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  return { status: r.status, cookie: cookies.map((c) => c.split(";")[0]).join("; ") };
}
async function repair(body, opts = {}) {
  const headers = { "Content-Type": "application/json" };
  if (opts.cookie) headers.Cookie = opts.cookie;
  if (opts.token) headers["x-signl-sweep-token"] = opts.token;
  const r = await fetch(BASE + "/api/admin/repairs/languages", { method: "POST", headers, body: JSON.stringify(body) });
  const text = await r.text();
  let data = null; try { data = JSON.parse(text); } catch (e) {}
  return { status: r.status, text, data };
}
function diffPaths(a, b, prefix = "", out = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  if (Array.isArray(a) || Array.isArray(b)) { out.push(prefix); return out; }
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffPaths(a[k], b[k], prefix ? `${prefix}.${k}` : k, out);
    return out;
  }
  out.push(prefix); return out;
}

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }

  console.log("== behavior (live fixture): auth ==");
  const anon = await repair({ userId: "langa367", languages: ["Spanish"] });
  check("no auth: 403 Admin only", anon.status === 403 && anon.text.includes("Admin only"), `${anon.status} ${anon.text.slice(0, 120)}`);
  const badTok = await repair({ userId: "langa367", languages: ["Spanish"] }, { token: "wrong-token-367" });
  check("bad sweep token: 403 Admin only", badTok.status === 403 && badTok.text.includes("Admin only"), `${badTok.status}`);
  const creatorLogin = await login("langa367");
  check("creator login works (session is real)", creatorLogin.status === 200 && !!creatorLogin.cookie, `${creatorLogin.status}`);
  const creatorTry = await repair({ userId: "langa367", languages: ["Spanish"] }, { cookie: creatorLogin.cookie });
  check("creator session: 403 Admin only", creatorTry.status === 403, `${creatorTry.status}`);
  check("the refused calls wrote nothing", recordStr("langa367").includes('"languages":["English"]'));

  console.log("== behavior: set lands and reads back (sweep token, by handle) ==");
  const beforeRec = JSON.parse(recordStr("langa367"));
  const set1 = await repair({ handle: "@langa367", languages: ["English", "Portuguese", "Portuguese"] }, { token: SWEEP });
  check("set: 200 ok, deduped after", set1.status === 200 && !!set1.data && set1.data.ok === true && JSON.stringify(set1.data.after) === JSON.stringify(["English", "Portuguese"]), `${set1.status} ${set1.text.slice(0, 200)}`);
  check("set: before is the seeded list", !!set1.data && JSON.stringify(set1.data.before) === JSON.stringify(["English"]));
  check("set: readBack.languages matches what landed", !!set1.data && JSON.stringify(set1.data.readBack && set1.data.readBack.languages) === JSON.stringify(["English", "Portuguese"]));
  check("set: userId + handle reported", !!set1.data && set1.data.userId === "langa367" && set1.data.handle === "langa367");
  const afterRec = JSON.parse(recordStr("langa367"));
  check("set: store record carries the new languages", JSON.stringify(afterRec.creator.languages) === JSON.stringify(["English", "Portuguese"]));
  const diffs = diffPaths(beforeRec, afterRec).sort();
  check("full-record diff: ONLY creator.languages + updatedAt changed", JSON.stringify(diffs) === JSON.stringify(["creator.languages", "updatedAt"]), JSON.stringify(diffs));

  console.log("== behavior: audit event ==");
  const evs = langEvents();
  check("exactly one admin_languages_set event after one set", evs.length === 1, `n=${evs.length}`);
  const ev = evs[0] || {};
  check("event carries subject, before/after, via sweep_token",
    ev.subjectId === "langa367" && ev.actorRole === "admin" && !!ev.data && ev.data.handle === "langa367" &&
    JSON.stringify(ev.data.before) === JSON.stringify(["English"]) && JSON.stringify(ev.data.after) === JSON.stringify(["English", "Portuguese"]) && ev.data.via === "sweep_token",
    JSON.stringify(ev).slice(0, 240));

  console.log("== behavior: validation, dryRun, clear ==");
  const offList = await repair({ userId: "langa367", languages: ["English", "Klingon"] }, { token: SWEEP });
  check("off-list value: 400 naming the value", offList.status === 400 && offList.text.includes("Klingon"), `${offList.status} ${offList.text.slice(0, 160)}`);
  check("off-list refusal wrote nothing", JSON.stringify(JSON.parse(recordStr("langa367")).creator.languages) === JSON.stringify(["English", "Portuguese"]));
  const dryBefore = recordStr("langa367");
  const dry = await repair({ userId: "langa367", languages: ["Spanish"], dryRun: true }, { token: SWEEP });
  check("dryRun: 200, reports before/after", dry.status === 200 && !!dry.data && dry.data.dryRun === true && JSON.stringify(dry.data.after) === JSON.stringify(["Spanish"]) && JSON.stringify(dry.data.before) === JSON.stringify(["English", "Portuguese"]), `${dry.status} ${dry.text.slice(0, 200)}`);
  check("dryRun: record byte-identical", recordStr("langa367") === dryBefore);
  check("dryRun: no audit event written", langEvents().length === 1, `n=${langEvents().length}`);
  const clear = await repair({ email: "langa367@fixtures.dev", languages: null }, { token: SWEEP });
  check("null clears (resolved by email): after + readBack are []", clear.status === 200 && !!clear.data && JSON.stringify(clear.data.after) === "[]" && JSON.stringify(clear.data.readBack.languages) === "[]", `${clear.status} ${clear.text.slice(0, 200)}`);
  check("clear landed in the store", JSON.stringify(JSON.parse(recordStr("langa367")).creator.languages) === "[]");

  console.log("== behavior: admin session set ==");
  const adminLogin = await login("admin367");
  check("admin login works", adminLogin.status === 200 && !!adminLogin.cookie, `${adminLogin.status}`);
  const set2 = await repair({ userId: "langa367", languages: ["English", "Spanish"] }, { cookie: adminLogin.cookie });
  check("admin session set: 200 + readBack", set2.status === 200 && !!set2.data && JSON.stringify(set2.data.readBack.languages) === JSON.stringify(["English", "Spanish"]), `${set2.status} ${set2.text.slice(0, 200)}`);
  const ev2 = langEvents().find((e) => e.data && e.data.via === "admin_session");
  check("admin session event logged with via admin_session + actorId", !!ev2 && ev2.actorId === "admin367" && JSON.stringify(ev2.data.after) === JSON.stringify(["English", "Spanish"]));

  console.log("== behavior: target resolution failures ==");
  const nonCreator = await repair({ userId: "biz367", languages: ["English"] }, { token: SWEEP });
  check("non-creator target: 400 not a creator record", nonCreator.status === 400 && nonCreator.text.includes("not a creator record"), `${nonCreator.status} ${nonCreator.text.slice(0, 160)}`);
  const unknown = await repair({ userId: "nope367", languages: ["English"] }, { token: SWEEP });
  check("unknown target: 404", unknown.status === 404 && unknown.text.includes("Creator not found"), `${unknown.status}`);
  const multi = await repair({ handle: "duphandle367", languages: ["English"] }, { token: SWEEP });
  check("multi-match handle: 409", multi.status === 409 && multi.text.includes("matches 2 records"), `${multi.status} ${multi.text.slice(0, 160)}`);

  console.log("== behavior: inspect ==");
  const inspBefore = recordStr("langa367");
  const insp = await repair({ userId: "langa367", inspect: true }, { token: SWEEP });
  const wantKeys = ["bio", "handle", "lang", "languages", "spanishAudiencePct", "spanishContent", "status", "tester", "userId"];
  check("inspect: 200 with ONLY the evidence fields", insp.status === 200 && !!insp.data && JSON.stringify(Object.keys(insp.data).sort()) === JSON.stringify(wantKeys), `${insp.status} ${insp.text.slice(0, 240)}`);
  check("inspect: values are the record's evidence",
    !!insp.data && insp.data.userId === "langa367" && insp.data.handle === "langa367" && insp.data.status === "approved" && insp.data.tester === false &&
    JSON.stringify(insp.data.languages) === JSON.stringify(["English", "Spanish"]) && insp.data.spanishContent === true && insp.data.spanishAudiencePct === 25 &&
    insp.data.lang === "es" && insp.data.bio === "Hola, I post about food in Virginia Beach.",
    insp.text.slice(0, 240));
  check("inspect: record byte-identical (no write)", recordStr("langa367") === inspBefore);
  check("inspect: no audit event written (still the 3 real sets)", langEvents().length === 3, `n=${langEvents().length}`);
  const inspAnon = await repair({ userId: "langa367", inspect: true });
  check("inspect without auth: 403", inspAnon.status === 403, `${inspAnon.status}`);
} finally {
  server.kill("SIGKILL");
}

console.log(`\nBuild -367 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
