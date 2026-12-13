#!/usr/bin/env node
// Build -308 static verification: section MASTER switches on the
// Admin "Automations & connections" page (Jeff, 2026-12-10), on top
// of Build -307. Each automation section header carries a master
// switch on the title row; master state is honest (all on -> On,
// all off -> Off, mixed -> "Some on" + indeterminate); flipping it
// sets every switchable entry in the section via the same toggle
// endpoint/semantics as the per-card switches; critical always-on
// entries are never touched; Connections gets NO master switch.
// No catalog/router changes.
// Run: node scripts/verify-build308.mjs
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
check("BUILD_ID is 2026.12.10-308", buildJs.includes('exports.BUILD_ID = "2026.12.10-308"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.10-308"') && (indexHtml.match(/2026\.12\.10-308/g)||[]).length>=5);
check("no stale -307 stamp in shell/build", !indexHtml.includes("2026.12.10-307") && !buildJs.includes("2026.12.10-307"));

const fnStart = appJs.indexOf("async function loadAdminAutomations138()");
const fnEnd = appJs.indexOf("async function a138ConnNote", fnStart);
const fn = appJs.slice(fnStart, fnEnd);
console.log("== master rendering ==");
check("renderer found", fn.length>500);
check("-307 cards preserved (a307-card / data-auto-id)", fn.includes("a307-card") && fn.includes("data-auto-id"));
check("section header row carries title + master (a308-group-head + masterFor(g))", fn.includes("a308-group-head") && fn.includes("${masterFor(g)}") && fn.includes("a307-group-h"));
check("master switch markup: a308-master-sw, same a307-tgl treatment, checked only when fully on", fn.includes("a308-master-sw") && fn.includes("a307-tgl a308-master-tgl") && fn.includes('mState === "on" ? "checked" : ""'));
check("master disabled without permission (auto.canManage)", fn.includes('auto.canManage ? "" : "disabled"'));
check("master state computed from switchable entries only (on/off/recipient; always_on excluded)", fn.includes('e.state === "on" || e.state === "off" || e.state === "recipient"') && fn.includes('e.state !== "off"'));
check("honest tri-state: on / off / mixed from onCount", fn.includes('onCount === sw.length ? "on" : onCount === 0 ? "off" : "mixed"'));
check("mixed label is 'Some on'", fn.includes('"Some on"'));
check("mixed checkbox set indeterminate after render", fn.includes('inp.dataset.masterState === "mixed"') && fn.includes("inp.indeterminate = true"));
check("master onchange routes to group handler with section index", fn.includes("a138AutoToggleGroup(${gi}, this.checked)"));
check("groups stashed for the handler (a138.autoGroups)", fn.includes("a138.autoGroups = auto.groups"));
check("Connections section has NO master (header markup unchanged, no masterFor there)", fn.includes('<section class="a307-connections"><h3 class="a138-h a307-group-h">Connections</h3>') && !fn.slice(fn.indexOf("a307-connections")).includes("masterFor"));

const gStart = appJs.indexOf("async function a138AutoToggleGroup(");
const gFn = appJs.slice(gStart, appJs.indexOf("async function a138AutoOpen", gStart));
console.log("== master flip semantics ==");
check("group handler found", gStart>-1 && gFn.length>300);
check("targets = switchable entries only (critical/always_on never targeted)", gFn.includes('e.state === "on" || e.state === "off" || e.state === "recipient"'));
check("targets skip entries already in the requested state", gFn.includes('on ? e.state === "off" : e.state !== "off"'));
check("flips go through the SAME toggle endpoint, sequentially awaited", gFn.includes("`/admin/automations/${e.id}/toggle`") && gFn.includes("await api(") && gFn.includes("for (const e of targets)"));
check("partial failure counted + reported, then reload shows true state", gFn.includes("failed++") && gFn.includes("could not be") && gFn.includes("loadAdminAutomations138()"));
check("per-card toggle handler untouched", appJs.includes("async function a138AutoToggle(id, on)") && fn.includes("a138AutoToggle('${e.id}', this.checked)"));

console.log("== CSS ==");
check("header row layout (flex, title + switch same row)", css.includes(".a308-group-head { display: flex"));
check("indeterminate styling present (centred knob)", css.includes(".a308-master-sw:indeterminate"));

console.log("== catalog counts / untouched server ==");
const crit = (catalog.match(/critical: true/g)||[]).length;
const swCount = (catalog.match(/critical: false/g)||[]).length;
check("catalog: 59 switchable + 7 critical always-on", swCount===59 && crit===7, `switchable=${swCount} critical=${crit}`); // -363: +2 switchable (review_invite, review_reminder, per its supplement)
check("catalog groups order unchanged", catalog.includes('const GROUPS = ["Joining", "Account", "Visits and posts", "Deals and licenses", "Trouble"]'));
check("welcome follow-ups still in catalog", catalog.includes('id: "welcome_followup_creator"') && catalog.includes('id: "welcome_followup_business"'));
check("router toggle route unchanged (critical refused)", router.includes('seg[3] === "toggle"') && router.includes("This one can't be turned off."));
console.log(`\nBuild -308 verification: ${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
