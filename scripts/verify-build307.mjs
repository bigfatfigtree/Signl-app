#!/usr/bin/env node
// Build -307 static verification: Admin Automations & connections
// redesign (Jeff, 2026-12-10). Automations first as cards with a
// REAL visible switch (the -138 .a138-tgl input rule hid the
// checkbox — opacity:0/width:0/height:0 with no .tr track in the
// markup), detail view carries a switch too, connections below,
// no endpoint/catalog/router changes.
// Run: node scripts/verify-build307.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const check = (n, ok, extra="") => { if (ok){pass++;console.log(`  PASS  ${n}`);} else {fail++;console.log(`  FAIL  ${n}${extra?` — ${extra}`:""}`);} };
const appJs = fs.readFileSync(path.join(ROOT,"public/app.js"),"utf8");
const css = fs.readFileSync(path.join(ROOT,"public/theme-v3.css"),"utf8");
const buildJs = fs.readFileSync(path.join(ROOT,"netlify/functions/lib/build.js"),"utf8");
const indexHtml = fs.readFileSync(path.join(ROOT,"public/index.html"),"utf8");
const catalog = fs.readFileSync(path.join(ROOT,"netlify/functions/lib/automations-catalog.js"),"utf8");
const router = fs.readFileSync(path.join(ROOT,"netlify/functions/lib/router.js"),"utf8");

console.log("== stamp ==");
check("BUILD_ID is 2026.12.10-307", buildJs.includes('exports.BUILD_ID = "2026.12.10-307"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.10-307"') && (indexHtml.match(/2026\.12\.10-307/g)||[]).length>=5);

const fnStart = appJs.indexOf("async function loadAdminAutomations138()");
const fnEnd = appJs.indexOf("async function a138ConnNote", fnStart);
const fn = appJs.slice(fnStart, fnEnd);
console.log("== layout ==");
check("renderer found", fn.length>500);
check("card markers present (a307-card / a307-grid / data-auto-id)", fn.includes("a307-card") && fn.includes("a307-grid") && fn.includes("data-auto-id"));
check("connections are cards below (a307-conn-card / a307-connections)", fn.includes("a307-conn-card") && fn.includes("a307-connections"));
check("old intro paragraph gone", !fn.includes("what sets it off, and its switch") && !fn.includes("can never be turned off. Last checked") && !appJs.includes("The ones that keep people in their accounts — password reset"));
check("new one-line intro present", fn.includes("Every email and text Magpie sends on its own. Account-critical mail always stays on."));
check("Last checked kept, small/quiet", fn.includes("a307-checked") && fn.includes("Last checked"));
check("detail container before groups, groups before connections", fn.indexOf('id="a138-auto-detail"')>-1 && fn.indexOf('id="a138-auto-detail"') < fn.indexOf("${groupsHtml}") && fn.indexOf("${groupsHtml}") < fn.indexOf("a307-connections"));
check("welcome follow-ups still in catalog (Joining)", catalog.includes('id: "welcome_followup_creator"') && catalog.includes('id: "welcome_followup_business"'));

console.log("== switch semantics ==");
check("card switch: same handler + checked-unless-off + disabled when !canManage", fn.includes('onchange="return a138AutoToggle(\'${e.id}\', this.checked)"') && fn.includes('e.state === "off" ? "" : "checked"') && fn.includes('auto.canManage ? "" : "disabled"'));
check("card switch only for on/off/recipient; always_on shows Always on, no switch branch", fn.includes('e.state === "on" || e.state === "off" || e.state === "recipient"') && fn.includes("a307-always"));
check("recipient label preserved", fn.includes("On — follows their own settings"));
check("envNote + overridden indicators preserved", fn.includes("e.envNote") && fn.includes("Wording edited in Templates"));
check("mobile switch fix in CSS: opacity/visibility restored, 60x36 target", css.includes(".a307-tgl input.sw") && css.includes("opacity: 1 !important") && css.includes("width: 60px; height: 36px"));
check("root cause documented in CSS", css.includes(".a138-tgl input { opacity: 0"));

const openStart = appJs.indexOf("async function a138AutoOpen(");
const openFn = appJs.slice(openStart, appJs.indexOf("async function a138AutoTest", openStart));
console.log("== detail view ==");
check("detail switch present with same toggle handler/semantics", openFn.includes("a307-detail-tgl") && openFn.includes("a138AutoToggle('${e.id}', this.checked)") && openFn.includes('d.canManage ? "" : "disabled"'));
check("detail keeps test + edit-in-templates", openFn.includes("Send test to my inbox") && openFn.includes("Edit wording in Templates"));

console.log("== endpoints / untouched server ==");
check("toggle endpoint unchanged", appJs.includes("`/admin/automations/${id}/toggle`"));
check("detail GET + test POST unchanged", appJs.includes("`/admin/automations/${id}`") && appJs.includes("`/admin/automations/${id}/test`"));
check("connection note endpoint unchanged", appJs.includes("`/admin/connections/${id}/note`"));
check("catalog groups order unchanged", catalog.includes('const GROUPS = ["Joining", "Account", "Visits and posts", "Deals and licenses", "Trouble"]'));
check("router toggle route unchanged", router.includes('seg[3] === "toggle"') && router.includes("This one can't be turned off."));
console.log(`\nBuild -307 verification: ${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
