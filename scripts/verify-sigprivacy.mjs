// Sig PRIVACY verification — REWRITTEN at Build -437.
//
// The original suite (Build -131) proved the assistant only ever
// answered from the asker's own scoped data. With the assistant
// removed from the client (Jeff, 2026-12-17), the privacy
// property is stronger and simpler to prove: the client holds no
// assistant code path at all, so no user data can be routed to
// an assistant endpoint from the app.
//   - No client call to /sig/ask or /sig/home (the two endpoints
//     that carried per-user assistant payloads).
//   - The only /sig/* calls left are the Build -148 prompt-slot
//     system's card actions (/sig/prompts, /sig/prompts/act,
//     /sig/coaching/act): server-decided cards, kept by design,
//     carrying a prompt id and an action, never a question.
//   - No assistant answer bank, fact builder, or thread state
//     survives in the client to ground answers in user data.
//   - The persona name is absent from the client entirely.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log("  ok -", name);
  else { failures++; console.log("  FAIL -", name, extra || ""); }
}

check("client never calls the Sig ask endpoint", !appJs.includes('"/sig/ask"'));
check("client never fetches the Sig home payload", !appJs.includes('"/sig/home"'));
const sigCalls = [...appJs.matchAll(/api\("(?:GET|POST)",\s*"(\/sig\/[^"]+)"/g)].map((m) => m[1]);
const ALLOWED = new Set(["/sig/prompts", "/sig/prompts/act", "/sig/coaching/act"]);
check("only prompt-slot /sig/* calls remain", sigCalls.every((p) => ALLOWED.has(p)), sigCalls.join(","));
check("no assistant bank or matcher survives", !appJs.includes("function sigBankFor(") && !appJs.includes("SIG_ADMIN_BANK") && !appJs.includes("function sigMatch("));
check("no assistant thread state survives", !appJs.includes("sigThreadHtml") && !appJs.includes("function sigAskSubmit("));
check("no per-user assistant context is assembled", !appJs.includes("function sigCtx(") && !appJs.includes("sigCampaignCtx187"));
check("persona name absent from the client", !appJs.includes("Maggie"));

console.log(failures ? `\nverify-sigprivacy: ${failures} FAILURES` : "\nverify-sigprivacy: all checks pass");
process.exit(failures ? 1 : 0);
