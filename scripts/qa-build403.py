#!/usr/bin/env python3
"""Build -403 rendered QA: Instagram connect go-live.

Renders the creator surfaces against the dev server in both gate
states, desktop (1280) and phone (390):
  B (no META_* env): the Getting Started guide shows the new
    connect step open (3/6); the Connected accounts panel and the
    audience grid read "being switched on" for Instagram; the
    words "in review with Meta" appear nowhere.
  A (stub META_* env + seeded connection): the guide shows the
    connect step done (4/6); the panel shows Connected as
    @avatarfixture WITH the avatar image actually loaded
    (naturalWidth > 0); the grid row reads Synced.
Screenshots + a JSON verdict land in
~/workspace/build-ig-connect-2026-12-15/qa/.
"""
import base64, json, os, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, HTTPServer

sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

APP = os.path.expanduser("~/workspace/build-ig-connect-2026-12-15/app")
OUT = os.path.expanduser("~/workspace/build-ig-connect-2026-12-15/qa")
os.makedirs(OUT, exist_ok=True)
PORTA, PORTB, PORTIMG = 9143, 9145, 9144
BASEA, BASEB = f"http://127.0.0.1:{PORTA}", f"http://127.0.0.1:{PORTB}"
AVATAR_URL = f"http://127.0.0.1:{PORTIMG}/avatar.png"
PW = "fixture-pass-403"
SALT = "qa403salt"
import subprocess as sp
HASH = sp.run(["node", "-e",
    "const c=require('crypto');process.stdout.write(c.scryptSync(process.argv[1],process.argv[2],64).toString('hex'))",
    PW, SALT], capture_output=True, text=True, check=True).stdout.strip()

# A real 48x48 PNG (solid brand-ish block) for the avatar.
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk"
    "+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")

class ImgHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "image/png")
        self.send_header("Content-Length", str(len(PNG)))
        self.end_headers()
        self.wfile.write(PNG)
    def log_message(self, *a):
        pass

threading.Thread(target=HTTPServer(("127.0.0.1", PORTIMG), ImgHandler).serve_forever, daemon=True).start()

def creator_base():
    return {"id": "cr-403", "role": "creator", "email": "cr-403@b403.dev", "name": "Avatar Fixture",
            "passwordSalt": SALT, "passwordHash": HASH, "status": "approved", "market": "Nashville",
            "city": "Nashville", "createdAt": "2026-09-01T00:00:00.000Z", "updatedAt": "2026-09-01T00:00:00.000Z",
            "creator": {"handle": "avatarfixture403", "categories": ["Food & Drink"], "localAudiencePct": 62,
                        "audienceStack": {"instagram": 640}, "totalAudience": 640, "followerCount": 640,
                        "tierBand": "Neighbors", "publicPage": True,
                        "bio": "Fixture creator for the Instagram go-live.", "neighborhood": "East Nashville",
                        "hasPhoto": True, "audienceMarketsAsOf": "2026-12-12"}}

def seed(connected):
    data = {}
    u = creator_base()
    if connected:
        u["creator"]["audienceStack"] = {"instagram": 1200}
        u["creator"]["totalAudience"] = 1200
        u["creator"]["followerCount"] = 1200
        u["creator"]["platformSync"] = {"instagram": {"lastSyncAt": "2026-12-15T09:00:00.000Z", "lastCount": 1200,
                                        "accountLabel": "@avatarfixture", "verified": True, "syncStatus": "ok"}}
        u["creator"]["audienceVerification"] = {"source": "instagram", "status": "verified",
            "verifiedAt": "2026-12-15T09:00:00.000Z", "lastCheckedAt": "2026-12-15T09:00:00.000Z",
            "perMarket": {"Nashville": {"igPct": 62, "selfPct": 62, "withinTolerance": True}},
            "followerCountVerified": 1200, "note": None}
        data["platconn:cr-403:instagram"] = {"userId": "cr-403", "platform": "instagram", "accountId": "ig-a",
            "accountLabel": "@avatarfixture", "accountAvatarUrl": AVATAR_URL, "accessToken": "stub-token",
            "refreshToken": None, "tokenExpiresAt": 1798000000000, "connectedAt": "2026-12-15T09:00:00.000Z",
            "lastSyncAt": "2026-12-15T09:00:00.000Z", "lastCount": 1200, "lastSyncStatus": "ok",
            "updatedAt": "2026-12-15T09:00:00.000Z"}
    data["user:cr-403"] = u
    data["email:cr-403@b403.dev"] = {"userId": "cr-403"}
    tmp = tempfile.mkdtemp(prefix="signl-qa403-")
    dbpath = os.path.join(tmp, "db.json")
    with open(dbpath, "w") as f:
        json.dump(data, f)
    return dbpath

def boot(port, dbpath, extra):
    env = {k: v for k, v in os.environ.items() if "TWILIO" not in k and "RESEND" not in k and not k.startswith("META_")}
    env.update({"SIGNL_LOCAL": "1", "SIGNL_MAIL_STUB": "1", "SIGNL_LOCAL_DB": dbpath,
                "SIGNL_TEST_ALLOW_BUSINESS": "1", "APP_URL": f"http://127.0.0.1:{port}",
                "ADMIN_EMAIL": "admin@b403.dev", "ADMIN_PASSWORD": "fixture-admin-403", **extra})
    srv = subprocess.Popen(["node", "scripts/dev-server.mjs", str(port)], cwd=APP, env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    import urllib.request
    for _ in range(80):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/api/bootstrap", timeout=2)
            return srv
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"server {port} did not boot")

results = []
def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond), "extra": str(extra)[:200]})
    print(("  ok - " if cond else "FAIL - ") + name + ("" if cond else f" :: {extra}"))

STUB_META = {"META_APP_ID": "stub-app-403", "META_APP_SECRET": "stub-secret-403"}
srvA = boot(PORTA, seed(True), STUB_META)
srvB = boot(PORTB, seed(False), {})

def login(ctx, base):
    r = ctx.request.post(base + "/api/auth/login", data={"email": "cr-403@b403.dev", "password": PW},
                         headers={"Content-Type": "application/json"})
    assert r.ok, f"login: {r.status}"

def close_welcome(page):
    # Close via the X only: the modal's CTA button walks to the
    # next setup step (it would navigate away from Home).
    try:
        x = page.locator("#ob342-welcome .ob342-x")
        if x.count():
            x.click(timeout=1500)
            page.wait_for_timeout(300)
    except Exception:
        pass

def run_state(pw, base, tag, connected):
    for vp, suffix in [({"width": 1280, "height": 900}, "desktop"), ({"width": 390, "height": 844}, "390")]:
        ctx = pw.chromium.launch(channel="chromium").new_context(viewport=vp)
        login(ctx, base)
        page = ctx.new_page()
        page.goto(base + "/", wait_until="networkidle")
        page.wait_for_timeout(1200)
        close_welcome(page)
        # --- Home: Getting Started guide ---
        card = page.locator("#ob342-card")
        check(f"{tag}/{suffix}: Getting Started card renders", card.count() == 1)
        if card.count():
            ctext = card.inner_text()
            check(f"{tag}/{suffix}: guide names the connect step", "Connect Instagram or TikTok so your counts verify themselves" in ctext)
            step = card.locator(".ob342-step", has_text="Connect Instagram or TikTok")
            done = step.count() == 1 and "done" in (step.get_attribute("class") or "")
            check(f"{tag}/{suffix}: connect step done == {connected}", done == connected,
                  f"class={step.get_attribute('class') if step.count() else 'missing'}")
            want = "4/6" if connected else "3/6"
            check(f"{tag}/{suffix}: guide count reads {want}", want in ctext, ctext.replace("\n", " ")[:120])
        page.screenshot(path=os.path.join(OUT, f"{tag}-home-{suffix}.png"), full_page=False)
        # --- Profile: Connected accounts + audience grid ---
        page.evaluate("go('dashboard','Profile')")
        page.wait_for_selector("#connected-accounts", timeout=8000)
        page.wait_for_function("document.querySelector('#ca-rows') && document.querySelector('#ca-rows').innerText.includes('Instagram')", timeout=8000)
        page.wait_for_timeout(600)
        panel = page.locator("#connected-accounts")
        ptext = panel.inner_text()
        body_text = page.locator("body").inner_text()
        check(f"{tag}/{suffix}: no stale Instagram review claim on the Profile page", "Instagram connect is in review" not in body_text and "Instagram verification is in review" not in body_text and "same Meta review" not in body_text)
        check(f"{tag}/{suffix}: Facebook row carries its own-review wording (Build -404)", "Facebook connect is in review with Meta under its own App Review" in body_text)
        if connected:
            check(f"{tag}/{suffix}: panel shows Connected as @avatarfixture", "Connected" in ptext and "@avatarfixture" in ptext, ptext.replace("\n", " ")[:160])
            imgs = panel.locator("img")
            ok_img = False
            for i in range(imgs.count()):
                if imgs.nth(i).evaluate("e => e.complete && e.naturalWidth > 0"):
                    ok_img = True
            check(f"{tag}/{suffix}: avatar image in panel actually loaded", ok_img, f"imgs={imgs.count()}")
            note = page.locator("#pf-note-instagram")
            ntext = note.inner_text() if note.count() else ""
            check(f"{tag}/{suffix}: grid row reads Synced @avatarfixture", "Synced" in ntext and "@avatarfixture" in ntext, ntext.replace("\n", " ")[:160])
        else:
            check(f"{tag}/{suffix}: panel reads 'Instagram connect is being switched on'", "Instagram connect is being switched on" in ptext, ptext.replace("\n", " ")[:200])
            note = page.locator("#pf-note-instagram")
            ntext = note.inner_text() if note.count() else ""
            check(f"{tag}/{suffix}: grid note reads 'being switched on'", "being switched on" in ntext, ntext.replace("\n", " ")[:160])
        panel.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, f"{tag}-profile-{suffix}.png"), full_page=False)
        ctx.close()

with sync_playwright() as pw:
    run_state(pw, BASEB, "enabling", False)
    run_state(pw, BASEA, "connected", True)

srvA.terminate(); srvB.terminate()
failed = [r for r in results if not r["pass"]]
print(f"\nqa-build403: {len(results) - len(failed)} passed, {len(failed)} failed")
with open(os.path.join(OUT, "qa-results.json"), "w") as f:
    json.dump(results, f, indent=2)
sys.exit(1 if failed else 0)
