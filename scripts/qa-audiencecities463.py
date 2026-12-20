#!/usr/bin/env python3
"""Build -463 QA renders: audience cities, Direction B3.
States: (A) step open + section empty + popup unconnected,
(B) filled cities + connected suggestion, then just-added
(after "Add these cities") and form-open (after the big add
button), plus the connected popup, (C) home-only settled.
Checklist, profile section, popup — desktop 1440 + phone 390.
"""
import os, sys, subprocess, tempfile, time

sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build-463")
OUT = os.path.expanduser("~/workspace/build-audience-cities-b-2026-12-20/qa-renders")
os.makedirs(OUT, exist_ok=True)
PORT = 9263
BASE = f"http://127.0.0.1:{PORT}"
tmp = tempfile.mkdtemp(prefix="signl-b463-qa-")
db = os.path.join(tmp, "db.json")
PW = "qa-pass-1234"

seed_js = r"""
const crypto = require("crypto");
const fs = require("fs");
const PW = "qa-pass-1234";
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PW, salt, 64).toString("hex");
const D1 = "2026-11-01T00:00:00.000Z";
const data = {};
const add = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
const base = { role: "creator", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1 };
const prof = { categories: ["Food & Drink"], languages: ["English"], bio: "Nashville food and neighborhood finds, posted daily.", neighborhood: "East Nashville", avgViews: 4200, paidRate: 180, hasPhoto: true, audienceStack: { instagram: 12400, tiktok: 3100 }, totalAudience: 15500, followerCount: 15500, localAudiencePct: 62 };
add({ ...base, id: "qa-open463", email: "open463@qa.dev", name: "Maya Open", creator: { ...prof, handle: "mayaeatsnash" } });
add({ ...base, id: "qa-filled463", email: "filled463@qa.dev", name: "June Filled", creator: { ...prof, handle: "juneintheville", audienceMarkets: [{ market: "Atlanta", pct: 38, active: true }, { market: "Chicago", pct: 7, active: false }], audienceVerification: { source: "instagram", status: "verified", perMarket: { Nashville: 62, Atlanta: 38, Miami: 9 } } } });
add({ ...base, id: "qa-home463", email: "home463@qa.dev", name: "Ana Home", creator: { ...prof, handle: "anaathome", audienceHomeOnlyAt: "2026-12-18" } });
fs.writeFileSync(process.argv[2], JSON.stringify(data));
"""
seed_path = os.path.join(tmp, "seed.cjs")
with open(seed_path, "w") as f:
    f.write(seed_js)
subprocess.run(["node", seed_path, db], check=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": db, "SIGNL_MAIL_STUB": "1",
       "APP_URL": BASE, "ADMIN_EMAIL": "admin@qa.dev", "ADMIN_PASSWORD": PW, "NO_PROXY": "127.0.0.1,localhost", "no_proxy": "127.0.0.1,localhost"}
for k in ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "RESEND_API_KEY", "META_APP_ID", "META_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "SIG_AI_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY"]:
    env.pop(k, None)
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    import urllib.request
    for _ in range(60):
        try:
            urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2)
            break
        except Exception:
            time.sleep(0.25)

    def dismiss(page):
        page.evaluate("""() => {
          if (typeof ob342WelcomeClose === 'function') { try { ob342WelcomeClose(false); } catch (e) {} }
          const w = document.getElementById('ob342-welcome'); if (w) w.style.display = 'none';
        }""")
        got = page.get_by_text("Got it")
        if got.count():
            try:
                got.first.click(timeout=1500)
            except Exception:
                pass
        page.wait_for_timeout(400)

    def login(ctx, email):
        r = ctx.request.post(BASE + "/api/auth/login", data={"email": email, "password": PW})
        assert r.ok, f"login {email}: {r.status}"

    def shot(page, name):
        page.screenshot(path=os.path.join(OUT, name))
        print("shot", name)

    def el_shot(page, selector, name):
        loc = page.locator(selector).first
        loc.scroll_into_view_if_needed()
        page.wait_for_timeout(350)
        loc.screenshot(path=os.path.join(OUT, name))
        print("shot", name)

    def open_profile(page):
        page.evaluate("go('dashboard','Profile')")
        page.wait_for_timeout(1800)
        page.evaluate("profileSegGo119('audience')")
        page.wait_for_timeout(700)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-proxy-server"])
        for vp, suffix in [({"width": 1440, "height": 1000}, "desktop"), ({"width": 390, "height": 844}, "mobile")]:
            # ---- (A) open: hero checklist, empty section, unconnected popup
            ctx = browser.new_context(viewport=vp)
            page = ctx.new_page()
            login(ctx, "open463@qa.dev")
            page.goto(BASE + "/")
            page.wait_for_timeout(2500)
            dismiss(page)
            page.evaluate("go('dashboard','GettingStarted')")
            page.wait_for_timeout(1500)
            shot(page, f"checklist-open-{suffix}.png")
            open_profile(page)
            el_shot(page, "#pf-audience-cities461", f"section-empty-{suffix}.png")
            dismiss(page)
            page.locator("#pf-audience-cities461").first.scroll_into_view_if_needed()
            page.get_by_text("How to find your cities").first.click()
            page.wait_for_timeout(600)
            el_shot(page, "#aud-help461 .sheet", f"popup-unconnected-{suffix}.png")
            ctx.close()

            # ---- (B) filled: populated, just-added, form-open, connected popup
            ctx = browser.new_context(viewport=vp)
            page = ctx.new_page()
            login(ctx, "filled463@qa.dev")
            page.goto(BASE + "/")
            page.wait_for_timeout(2500)
            dismiss(page)
            page.evaluate("go('dashboard','GettingStarted')")
            page.wait_for_timeout(1500)
            shot(page, f"checklist-done-{suffix}.png")
            open_profile(page)
            el_shot(page, "#pf-audience-cities461", f"section-populated-{suffix}.png")
            # just-added: one-tap suggestion add fires the strip
            page.locator("#pf-audience-cities461").first.scroll_into_view_if_needed()
            page.get_by_text("Add these cities").first.click()
            page.wait_for_timeout(600)
            el_shot(page, "#pf-audience-cities461", f"section-justadded-{suffix}.png")
            # form-open: the big add button opens a blank row panel
            page.locator("#p-am-add").first.click()
            page.wait_for_timeout(600)
            el_shot(page, "#pf-audience-cities461", f"section-formopen-{suffix}.png")
            # connected popup
            dismiss(page)
            page.locator("#pf-audience-cities461").first.scroll_into_view_if_needed()
            page.get_by_text("How to find your cities").first.click()
            page.wait_for_timeout(600)
            el_shot(page, "#aud-help461 .sheet", f"popup-connected-{suffix}.png")
            ctx.close()

            # ---- (C) home-only settled
            ctx = browser.new_context(viewport=vp)
            page = ctx.new_page()
            login(ctx, "home463@qa.dev")
            page.goto(BASE + "/")
            page.wait_for_timeout(2500)
            dismiss(page)
            open_profile(page)
            el_shot(page, "#pf-audience-cities461", f"section-homeonly-{suffix}.png")
            ctx.close()
        browser.close()
finally:
    server.kill()
print("QA renders done ->", OUT)
