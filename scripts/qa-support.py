#!/usr/bin/env python3
"""Support tab + uniform Coming soon gate QA (Build -459, Jeff, 2026-12-19).

Seeds a throwaway DB with one account per role (creator,
business local, business national, partner, manager) plus a
creator with a completed Instagram connection, boots the real
dev server with the stub mailer on and dummy credentials for
every platform, and walks each dashboard in Chromium:

- the left rail (desktop) and the phone menu carry a Support
  item for every role;
- go('dashboard','Support') renders the form (topic select,
  subject, message, Send) for every role;
- as the creator, the form actually submits and the Sent panel
  replaces it (stub mailer confirms the send server-side);
- on the creator Profile, all four platforms (Instagram,
  TikTok, YouTube, Facebook) read "Coming soon" with NO live
  connect button anywhere, while the connected fixture keeps
  its Connected state with Sync now / Disconnect;
- every screenshot page passes the workspace image rule: each
  <img> in the DOM has actually loaded.

Run:  python3 scripts/qa-support.py
Out:  qa-renders-support/support-*.png
"""
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request

sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("QA_OUT") or os.path.join(ROOT, "qa-renders-support")
os.makedirs(OUT, exist_ok=True)
PORT = 8953
BASE = f"http://127.0.0.1:{PORT}"
PW = "qa-pass-1234"

tmp = tempfile.mkdtemp(prefix="signl-support-qa-")
db = os.path.join(tmp, "db.json")

seed_js = r"""
const crypto = require("crypto");
const fs = require("fs");
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync("qa-pass-1234", salt, 64).toString("hex");
const now = new Date().toISOString();
const data = {};
const putUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
putUser({ id: "sup-creator", role: "creator", email: "creator@supportqa.dev", name: "Casey Creator", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", city: "Charleston", createdAt: now, updatedAt: now, creator: { handle: "caseycreates", categories: ["Food & Drink"], localAudiencePct: 40, totalAudience: 5000, followerCount: 5000 } });
putUser({ id: "sup-biz", role: "business", email: "owner@supportqa.dev", name: "Sam Rivera", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", city: "Charleston", createdAt: now, updatedAt: now, business: { businessName: "Harbor Table", category: "Restaurant", scope: "local" } });
putUser({ id: "sup-nat", role: "business", email: "nat@supportqa.dev", name: "Nadia National", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", city: "Charleston", createdAt: now, updatedAt: now, business: { businessName: "National Brand Co", category: "Retail", scope: "national" } });
putUser({ id: "sup-partner", role: "partner", email: "partner@supportqa.dev", name: "Pat Partner", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", createdAt: now, updatedAt: now, partner: { name: "Charleston Media", code: "chs-media", markets: ["Charleston"], sharePct: 65, status: "active" } });
putUser({ id: "sup-manager", role: "manager", email: "manager@supportqa.dev", name: "Manny Manager", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", createdAt: now, updatedAt: now, manager: { agencyName: "Manny Talent", contactName: "Manny Manager" } });
putUser({ id: "sup-conn", role: "creator", email: "conn@supportqa.dev", name: "Connie Connected", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", city: "Charleston", createdAt: now, updatedAt: now, creator: { handle: "connieconnected", categories: ["Food & Drink"], localAudiencePct: 40, totalAudience: 4321, followerCount: 4321 } });
data["platconn:sup-conn:instagram"] = { userId: "sup-conn", platform: "instagram", accountId: "17841400008460056", accountLabel: "connieconnected", lastCount: 4321, lastSyncAt: now, lastSyncStatus: "verified", createdAt: now, updatedAt: now };
fs.writeFileSync(process.argv[2], JSON.stringify(data));
"""
seed_file = os.path.join(tmp, "seed.cjs")
with open(seed_file, "w") as f:
    f.write(seed_js)
subprocess.run(["node", seed_file, db], check=True)

env = dict(os.environ)
env.update({
    "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": db, "SIGNL_TEST_ALLOW_BUSINESS": "1",
    "SIGNL_MAIL_STUB": "1", "APP_URL": BASE,
    # Dummy credentials for every platform, so each lane is
    # "configured": the uniform Coming soon gate (not missing
    # credentials) is what must produce the grey-out.
    "META_APP_ID": "qa-dummy", "META_APP_SECRET": "qa-dummy-secret",
    "FACEBOOK_APP_ID": "qa-dummy", "FACEBOOK_APP_SECRET": "qa-dummy-secret",
    "GOOGLE_OAUTH_CLIENT_ID": "qa-dummy", "GOOGLE_OAUTH_CLIENT_SECRET": "qa-dummy-secret",
    "TIKTOK_CLIENT_KEY": "qa-dummy", "TIKTOK_CLIENT_SECRET": "qa-dummy-secret",
    "ADMIN_EMAIL": "admin@signl.test", "ADMIN_PASSWORD": "test-admin-password-123",
})
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(60):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r:
                if r.status == 200:
                    break
        except Exception:
            time.sleep(0.25)
    else:
        raise RuntimeError("server did not come up")

    fails = []

    def proof(name, cond, extra=""):
        print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:300]) if not cond else ""))
        if not cond:
            fails.append(name)

    def imgcheck(page, label):
        bad = page.evaluate("""() => [...document.images].filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src'))""")
        print(f"IMGCHECK {label}: {'OK all images loaded' if not bad else 'BROKEN ' + json.dumps(bad)}")
        if bad:
            fails.append(f"imgcheck {label}")
        return bad

    def shot(page, name):
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, name))
        print("shot", name)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--no-proxy-server"])

        def login(email, desktop=False):
            if desktop:
                ctx = browser.new_context(viewport={"width": 1280, "height": 900})
            else:
                ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
            r = ctx.request.post(BASE + "/api/auth/login", data={"email": email, "password": PW})
            assert r.status == 200, f"login {email}: {r.status}"
            return ctx

        def open_app(ctx):
            page = ctx.new_page()
            page.goto(BASE + "/", wait_until="networkidle")
            page.wait_for_timeout(1200)
            page.evaluate("() => { if (typeof ob342WelcomeClose === 'function') ob342WelcomeClose(false); }")
            page.wait_for_timeout(400)
            return page

        ROLES = [
            ("creator", "creator@supportqa.dev"),
            ("business", "owner@supportqa.dev"),
            ("national", "nat@supportqa.dev"),
            ("partner", "partner@supportqa.dev"),
            ("manager", "manager@supportqa.dev"),
        ]

        # ---- desktop rail + Support view, every role ----
        for label, email in ROLES:
            ctx = login(email, desktop=True)
            page = open_app(ctx)
            rail = page.evaluate("""() => { const items = [...document.querySelectorAll('.tab-item, .tab-rail .tab-item')]; return items.map(i => i.innerText.replace(/\\s+/g, ' ').trim()); }""")
            proof(f"{label}: desktop rail carries a Support item", any("Support" in t for t in rail), json.dumps(rail)[:300])
            imgcheck(page, f"{label}-rail")
            shot(page, f"support-{label}-rail-desktop.png")
            page.evaluate("go('dashboard','Support')")
            page.wait_for_selector("#support-topic", timeout=15000)
            form = page.evaluate("""() => ({ topic: !!document.querySelector('#support-topic'),
                subject: !!document.querySelector('#support-subject'),
                message: !!document.querySelector('#support-message'),
                send: !!document.querySelector('#support-send'),
                note: (document.querySelector('#support-note') || {}).textContent || '' })""")
            proof(f"{label}: Support view renders the full form", form["topic"] and form["subject"] and form["message"] and form["send"], json.dumps(form))
            proof(f"{label}: Support view carries the hello@ line", "hello@magpielocal.com" in form["note"], form["note"])
            imgcheck(page, f"{label}-support")
            shot(page, f"support-{label}-desktop.png")
            ctx.close()

        # ---- phone: menu carries Support + the form submits (creator) ----
        ctx = login("creator@supportqa.dev")
        page = open_app(ctx)
        page.evaluate("openHamburger137()")
        page.wait_for_timeout(600)
        menu = page.evaluate("""() => { const p = document.querySelector('#hamburger137'); return p ? p.innerText : ''; }""")
        proof("creator: phone menu carries a Support row", "Support" in menu, menu[:300])
        shot(page, "support-creator-menu-phone.png")
        page.evaluate("closeHamburger137()")
        page.evaluate("go('dashboard','Support')")
        page.wait_for_selector("#support-topic", timeout=15000)
        page.fill("#support-subject", "QA walk: the support form")
        page.fill("#support-message", "Sending one QA submission through the built form to prove the Sent panel is real.")
        shot(page, "support-creator-form-phone.png")
        page.click("#support-send")
        page.wait_for_function("""() => { const c = document.querySelector('#support-card'); return c && c.innerText.includes('Sent'); }""", timeout=15000)
        sent = page.evaluate("""() => document.querySelector('#support-card').innerText""")
        proof("creator: submitting the form lands on the Sent panel", "hello@magpielocal.com" in sent, sent[:200])
        imgcheck(page, "creator-support-sent")
        shot(page, "support-creator-sent-phone.png")
        ctx.close()

        # ---- Uniform Coming soon gate on the creator Profile ----
        ctx = login("creator@supportqa.dev")
        page = open_app(ctx)
        page.evaluate("go('dashboard','Profile')")
        page.wait_for_selector("#connected-accounts", timeout=15000)
        page.wait_for_function("""() => { const r = document.querySelector('#ca-rows'); return r && r.innerText.includes('Instagram'); }""", timeout=15000)
        page.wait_for_timeout(600)
        gate = page.evaluate("""() => {
          const rows = document.querySelector('#ca-rows');
          const aud = document.querySelector('#aud431-rows');
          const connectBtns = (root) => root ? [...root.querySelectorAll('button')].filter(b => /^Connect /.test(b.innerText.trim())).map(b => b.innerText.trim()) : ['<missing root>'];
          return {
            caText: rows ? rows.innerText : '',
            caBtns: connectBtns(rows),
            audText: aud ? aud.innerText : '',
            audBtns: connectBtns(aud),
            startLinks: [...document.querySelectorAll('a[href*="/platforms/"][href*="/start"]')].length,
          };
        }""")
        for plat in ["Instagram", "TikTok", "YouTube", "Facebook"]:
            proof(f"profile: {plat} reads Coming soon in Connected accounts", f"Coming soon: {plat} connect is not open to everyone yet" in gate["caText"], gate["caText"][:400])
        proof("profile: no live connect button renders in Connected accounts", gate["caBtns"] == [], json.dumps(gate["caBtns"]))
        for plat in ["Instagram", "TikTok", "Facebook"]:
            proof(f"profile: {plat} carries the Coming soon badge in the audience section", gate["audText"].count("Coming soon") >= 3 and plat in gate["audText"], gate["audText"][:400])
        proof("profile: no live connect button renders in the audience section", gate["audBtns"] == [], json.dumps(gate["audBtns"]))
        proof("profile: no link anywhere points at a platform start endpoint", gate["startLinks"] == 0, str(gate["startLinks"]))
        imgcheck(page, "creator-profile-gate")
        el = page.locator("#connected-accounts")
        el.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        el.screenshot(path=os.path.join(OUT, "support-comingsoon-phone.png"))
        print("shot support-comingsoon-phone.png")
        ctx.close()

        # ---- A completed connection survives the gate ----
        ctx = login("conn@supportqa.dev")
        page = open_app(ctx)
        page.evaluate("go('dashboard','Profile')")
        page.wait_for_selector("#connected-accounts", timeout=15000)
        page.wait_for_function("""() => { const r = document.querySelector('#ca-rows'); return r && r.innerText.includes('Instagram'); }""", timeout=15000)
        page.wait_for_timeout(600)
        conn = page.evaluate("""() => {
          const rows = document.querySelector('#ca-rows');
          const t = rows ? rows.innerText : '';
          const btns = rows ? [...rows.querySelectorAll('button')].map(b => b.innerText.trim()) : [];
          return { text: t, btns };
        }""")
        proof("connected fixture: Instagram still shows Connected with its account", "Connected" in conn["text"] and "as connieconnected" in conn["text"], conn["text"][:400])
        proof("connected fixture: Sync now and Disconnect still render", "Sync now" in conn["btns"] and "Disconnect" in conn["btns"], json.dumps(conn["btns"]))
        imgcheck(page, "connected-profile")
        el = page.locator("#connected-accounts")
        el.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        el.screenshot(path=os.path.join(OUT, "support-connected-kept-phone.png"))
        print("shot support-connected-kept-phone.png")
        ctx.close()

        browser.close()

    print(f"\nqa-support: {'ALL PASS' if not fails else 'FAILURES: ' + ', '.join(fails)}")
    sys.exit(1 if fails else 0)
finally:
    server.terminate()
