// Sig PHRASING verification — REWRITTEN at Build -437.
//
// The original suite (Build -131) regression-tested how the
// assistant phrased its answers. The assistant is removed from
// the client (Jeff, 2026-12-17), so this suite now guards the
// phrasing of what replaced her on the surfaces she used to
// speak on:
//   - No surface speaks as the persona: no "Maggie" anywhere in
//     the client, no "Ask Maggie", no "Maggie noticed", no
//     "Drafted by Maggie", no first-person helper lines.
//   - The pitch system speaks plainly: "You were pitched to",
//     "Picks for you", "You are being pitched".
//   - The onboarding banner speaks as the platform: "We can
//     walk you through getting set up, step by step."
//   - The prompt-slot cards keep their own voice: "An idea for
//     you" / "Your next step", with no persona avatar.
//   - The bookings slot reads "Bookings" on the phone bar.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log("  ok -", name);
  else { failures++; console.log("  FAIL -", name, extra || ""); }
}

const BANNED = [
  "Maggie", "Ask Maggie", "Maggie noticed", "Drafted by Maggie", "drafted by Maggie",
  "Maggie has an idea", "Maggie's picks", "Maggie is pitching", "Talk to Maggie",
  "Practice with Maggie", "Maggie picked", "Maggie can", "Maggie will", "Maggie first",
];
check("no persona phrasing remains anywhere in the client", BANNED.every((s) => !appJs.includes(s)), BANNED.filter((s) => appJs.includes(s)).join(" | "));
check("pitch cards speak plainly (creator side)", appJs.includes("You were pitched to"));
check("pitch cards speak plainly (business side)", appJs.includes("was pitched to you"));
check("picks heading is plain", appJs.includes("Picks for you"));
check("onboarding banner speaks as the platform", appJs.includes("We can walk you through getting set up, step by step."));
check("prompt card kicker is persona-free", appJs.includes("An idea for you") && !appJs.includes("sig-turn-ava"));
check("bookings bar label reads Bookings", appJs.includes('"Visits & Posts": "Bookings"'));
check("biz dev brief heading is plain", appJs.includes("Your morning brief"));
check("admin suggestions board is persona-free", appJs.includes("Your board is being prepared."));

console.log(failures ? `\nverify-sigphrasing: ${failures} FAILURES` : "\nverify-sigphrasing: all checks pass");
process.exit(failures ? 1 : 0);
