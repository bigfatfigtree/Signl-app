# Build -485 verification: the native-shell Instagram connect
# handoff. Jeff's order 2026-12-22: build the interim, verify
# it six ways, and only then email Jay.
#
# What runs here (checks 2, 3 and 6 of the six; checks 1, 4, 5
# are the diff review, the live served-code read, and the live
# production walk, done outside this script):
#   A. API legs against the dev server with Instagram stubbed
#      at the module's documented seams (INSTAGRAM_AUTH_URL /
#      INSTAGRAM_TOKEN_URL / INSTAGRAM_GRAPH_BASE):
#      browser-link minting, token shape in the store, the
#      continue route binding a session in a FRESH browser jar,
#      single-use + expiry, the via=browser mark riding the
#      OAuth state, the callback landing on /connect/done, the
#      platconn record saved, and the plain web flow landing
#      exactly where it always has (/?ig=connected).
#   B. Token unit checks (single-use, TTL) straight against
#      lib/platform-connect.js on a throwaway store.
#   C. Browser walks (Playwright, iPhone viewport):
#      - shell context (window.Capacitor stubbed in before the
#        app loads): the Connect Instagram tap POSTs for a
#        handoff link and leaves for the handoff URL; it never
#        navigates the tab at the authorize host directly, and
#        the chain ends on the "You're connected" page.
#      - plain browser context: the tap navigates straight to
#        /start as it always has (regression).
#      - return-to-app: with the Connected Accounts panel open
#        and Instagram unconnected, completing the connect
#        out-of-band and returning focus to the tab flips the
#        row to Connected with no reload.
#
# Run: PYTHONPATH=~/workspace/xmedium-qa/pylibs python3 scripts/verify-build485.py
import http.server
import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request
import urllib.error
import http.cookiejar

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_PORT = 8971
STUB_PORT = 8972
BASE = f"http://localhost:{APP_PORT}"
STUB = f"http://localhost:{STUB_PORT}"
ADMIN_EMAIL = "jeff@joinsignl.com"
ADMIN_PASSWORD = "Build485Admin!"
CREATOR_PASSWORD = "GeoProof!485"
DB = f"/tmp/signl-verify-build485-{int(time.time())}.json"

results = []
def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:300]) if (extra and not cond) else ""))

# ---------------- Instagram stub ----------------
class Stub(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass
    def _json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        u = urllib.request.urllib.parse.urlparse(self.path) if False else None
        from urllib.parse import urlparse, parse_qs
        p = urlparse(self.path)
        q = parse_qs(p.query)
        if p.path == "/oauth/authorize":
            redirect_uri = q["redirect_uri"][0]
            state = q["state"][0]
            self.send_response(302)
            self.send_header("Location", f"{redirect_uri}?code=stubcode&state={state}")
            self.end_headers()
            return
        if p.path == "/access_token":
            self._json({"access_token": "long-token", "token_type": "bearer", "expires_in": 5184000})
            return
        if p.path == "/refresh_access_token":
            self._json({"access_token": "long-token", "token_type": "bearer", "expires_in": 5184000})
            return
        if p.path == "/me":
            self._json({"id": "424242", "username": "stubcreator", "followers_count": 2500, "profile_picture_url": ""})
            return
        if p.path.endswith("/insights"):
            self._json({"data": []})
            return
        self._json({}, 404)
    def do_POST(self):
        from urllib.parse import urlparse
        p = urlparse(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        self.rfile.read(length)
        if p.path == "/oauth/access_token":
            self._json({"access_token": "short-token", "user_id": 424242, "permissions": ["instagram_business_basic"]})
            return
        self._json({}, 404)

stub = http.server.ThreadingHTTPServer(("127.0.0.1", STUB_PORT), Stub)
threading.Thread(target=stub.serve_forever, daemon=True).start()

# ---------------- dev server ----------------
env = dict(os.environ)
env.update({
    "SIGNL_LOCAL": "1",
    "SIGNL_LOCAL_DB": DB,
    "ADMIN_EMAIL": ADMIN_EMAIL,
    "ADMIN_PASSWORD": ADMIN_PASSWORD,
    "APP_URL": BASE,
    "META_APP_ID": "stub-ig-app",
    "META_APP_SECRET": "stub-secret",
    "INSTAGRAM_AUTH_URL": f"{STUB}/oauth/authorize",
    "INSTAGRAM_TOKEN_URL": f"{STUB}/oauth/access_token",
    "INSTAGRAM_GRAPH_BASE": STUB,
    "CONNECT_HANDOFF_BASE": BASE,  # plays the legacy host's role locally
    "SIGNL_TEST_ALLOW_BUSINESS": "1",
})
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs", str(APP_PORT)],
    cwd=ROOT, env=env,
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)

def wait_boot():
    for _ in range(80):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r:
                if r.status == 200:
                    return True
        except Exception:
            time.sleep(0.25)
    return False

class Jar:
    """Minimal cookie-jar client with manual redirect handling."""
    def __init__(self):
        self.cj = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cj))
    def call(self, method, url, body=None, headers=None):
        data = None
        hdrs = dict(headers or {})
        if body is not None:
            data = json.dumps(body).encode()
            hdrs["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, method=method, headers=hdrs)
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *a, **k):
                return None
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cj), NoRedirect)
        try:
            with opener.open(req, timeout=15) as r:
                return r.status, dict(r.headers), r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers), e.read().decode("utf-8", "replace")

def dbread():
    try:
        with open(DB) as f:
            return json.load(f)
    except Exception:
        return {}

def api(jar, method, path, body=None):
    status, headers, text = jar.call(method, BASE + path, body)
    try:
        data = json.loads(text)
    except Exception:
        data = {"_text": text}
    return status, headers, data

try:
    check("dev server boots and /api/bootstrap responds", wait_boot())

    admin = Jar()
    s, _, _ = api(admin, "POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    check("admin login", s == 200, s)

    def make_creator(email, handle):
        c = Jar()
        s, _, d = api(c, "POST", "/api/auth/register", {
            "role": "creator", "name": "Handoff Creator", "email": email,
            "password": CREATOR_PASSWORD, "market": "Richmond", "city": "Richmond",
            "handle": handle, "followerCount": 3000, "localAudiencePct": 62,
            "categories": ["Food & Drink"],
            "agreedHonestPosts": True, "agreedFtcDisclosure": True,
            "agreedPostCompliance": True, "agreedTerms": True,
        })
        assert s == 201, f"register {handle}: {s} {d}"
        uid = d["user"]["id"]
        s2, _, _ = api(admin, "POST", "/api/admin/review", {"userId": uid, "decision": "approve"})
        assert s2 == 200, f"approve {handle}: {s2}"
        return c, uid

    jarA, uidA = make_creator("handoff-a@fixtures.dev", "handoffone")
    jarB2, uidB = make_creator("handoff-b@fixtures.dev", "handofftwo")

    # ---------- A. API legs ----------
    anon = Jar()
    s, _, _ = api(anon, "POST", "/api/me/platforms/instagram/browser-link")
    check("browser-link refuses signed-out callers", s in (401, 403), s)

    s, _, d = api(jarA, "POST", "/api/me/platforms/instagram/browser-link")
    check("browser-link mints for an approved creator", s == 200 and d.get("url"), f"{s} {d}")
    handoff_url = d.get("url") or ""
    m = re.match(r"^" + re.escape(BASE) + r"/connect/instagram\?t=([0-9a-f]{64})$", handoff_url)
    check("handoff URL is the connect-continue path carrying a 64-hex token", bool(m), handoff_url)
    token = m.group(1) if m else ""

    rec = dbread().get(f"connecthandoff:{token}") or {}
    check("handoff record is user-bound, platform instagram, fresh",
          rec.get("userId") == uidA and rec.get("platform") == "instagram" and abs(time.time() * 1000 - (rec.get("createdAt") or 0)) < 60000,
          rec)

    fresh = Jar()  # the "Safari" jar: no Magpie session at all
    s, headers, _ = fresh.call("GET", handoff_url)
    loc = headers.get("Location") or ""
    setcookie = headers.get("Set-Cookie") or ""
    check("continue route 302s to the marked start and binds a session cookie",
          s == 302 and loc == "/api/me/platforms/instagram/start?via=browser" and "signl_session=" in setcookie,
          f"{s} loc={loc} cookie={setcookie[:40]}")

    third = Jar()
    s, _, text = third.call("GET", handoff_url)
    check("handoff token is single-use: second open lands on the expired page",
          s == 200 and "This link has expired" in text, f"{s} {text[:120]}")

    s, headers, _ = fresh.call("GET", BASE + "/api/me/platforms/instagram/start?via=browser")
    auth_loc = headers.get("Location") or ""
    check("marked start 302s to the authorize endpoint", s == 302 and auth_loc.startswith(f"{STUB}/oauth/authorize"), auth_loc)
    from urllib.parse import urlparse, parse_qs
    q = parse_qs(urlparse(auth_loc).query)
    state = (q.get("state") or [""])[0]
    check("authorize URL carries the production shape (client, redirect, scopes)",
          q.get("client_id") == ["stub-ig-app"] and q.get("redirect_uri") == [f"{BASE}/api/me/platforms/instagram/callback"]
          and q.get("scope") == ["instagram_business_basic,instagram_business_manage_insights"],
          auth_loc)
    srec = dbread().get(f"oauthstate:{state}") or {}
    check("OAuth state record carries viaBrowser for the handoff flow", srec.get("viaBrowser") is True and srec.get("userId") == uidA, srec)

    s, headers, _ = fresh.call("GET", auth_loc)  # stub consent: 302 back with code+state
    cb_loc = headers.get("Location") or ""
    check("stub consent returns to the callback with code and state",
          s == 302 and cb_loc.startswith(f"{BASE}/api/me/platforms/instagram/callback") and "code=stubcode" in cb_loc, cb_loc)
    s, headers, _ = fresh.call("GET", cb_loc)
    done_loc = headers.get("Location") or ""
    check("browser-flow callback lands on the connected page, not the app shell",
          s == 302 and done_loc == f"{BASE}/connect/done?platform=instagram", done_loc)
    s, _, text = fresh.call("GET", done_loc)
    check("connected page says it plainly", s == 200 and "You're connected" in text and "Head back to the Magpie app" in text, text[:160])

    conn = dbread().get(f"platconn:{uidA}:instagram") or {}
    check("connection record saved server-side (@stubcreator)",
          conn.get("accountLabel") == "@stubcreator" and bool(conn.get("accessToken")), {k: conn.get(k) for k in ("accountLabel", "platform")})
    s, _, d = api(fresh, "GET", "/api/me/platforms")
    ig = [p for p in d.get("platforms", []) if p.get("platform") == "instagram"]
    check("the browser-bound session sees Instagram connected via /me/platforms",
          ig and ig[0].get("state") == "connected", d.get("platforms"))

    # Plain web flow regression (same creator, second connect in own jar)
    s, headers, _ = jarA.call("GET", BASE + "/api/me/platforms/instagram/start")
    web_loc = headers.get("Location") or ""
    q2 = parse_qs(urlparse(web_loc).query)
    state2 = (q2.get("state") or [""])[0]
    srec2 = dbread().get(f"oauthstate:{state2}") or {}
    check("plain start mints an unmarked state", s == 302 and web_loc.startswith(f"{STUB}/oauth/authorize") and "viaBrowser" not in srec2, srec2)
    s, headers, _ = jarA.call("GET", web_loc)
    cb2 = headers.get("Location") or ""
    s, headers, _ = jarA.call("GET", cb2)
    check("plain web callback still lands on /?ig=connected",
          s == 302 and (headers.get("Location") or "") == f"{BASE}/?ig=connected", headers.get("Location"))

    # Business gate
    biz = Jar()
    s, _, d = api(biz, "POST", "/api/auth/register", {
        "role": "business", "name": "Handoff Biz", "email": "handoff-biz@fixtures.dev",
        "password": CREATOR_PASSWORD, "market": "Richmond", "city": "Richmond",
        "businessName": "Handoff Biz LLC", "agreedTerms": True,
    })
    if s == 201:
        api(admin, "POST", "/api/admin/review", {"userId": d["user"]["id"], "decision": "approve"})
        s, _, _ = api(biz, "POST", "/api/me/platforms/instagram/browser-link")
        check("browser-link refuses businesses", s == 403, s)
    else:
        check("browser-link refuses businesses", False, f"business register failed: {s} {d}")

    # ---------- B. token unit checks ----------
    unit = subprocess.run(
        ["node", "-e", """
          process.env.SIGNL_LOCAL = "1";
          process.env.SIGNL_LOCAL_DB = process.env.UNIT_DB;
          const pc = require("./netlify/functions/lib/platform-connect.js");
          const store = require("./netlify/functions/lib/store.js");
          (async () => {
            const t = await pc.createConnectHandoff("unit-user", "instagram");
            const first = await pc.consumeConnectHandoff(t);
            const second = await pc.consumeConnectHandoff(t);
            const t2 = await pc.createConnectHandoff("unit-user", "instagram");
            const rec = await store.get("connecthandoff:" + t2);
            rec.createdAt = Date.now() - 11 * 60 * 1000;
            await store.set("connecthandoff:" + t2, rec);
            const expired = await pc.consumeConnectHandoff(t2);
            console.log(JSON.stringify({ first: !!first, second: !!second, expired: !!expired }));
          })().catch((e) => { console.error(e); process.exit(1); });
        """],
        cwd=ROOT, env={**os.environ, "UNIT_DB": f"/tmp/signl-verify-build485-unit-{int(time.time())}.json"},
        capture_output=True, text=True, timeout=60,
    )
    try:
        u = json.loads(unit.stdout.strip().splitlines()[-1])
    except Exception:
        u = {}
    check("handoff token: first consume succeeds, second is refused, 11-minute-old is refused",
          u.get("first") is True and u.get("second") is False and u.get("expired") is False,
          unit.stdout + unit.stderr)

    # ---------- C. browser walks ----------
    sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
    from playwright.sync_api import sync_playwright

    def pw_login(page, email):
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(1000)
        r = page.evaluate("""async (creds) => {
          const res = await fetch('/api/auth/login', { method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(creds) });
          return { status: res.status };
        }""", {"email": email, "password": CREATOR_PASSWORD})
        assert r["status"] == 200, f"pw login {email}: {r}"
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(2200)

    def dismiss_welcome(page):
        # The first-run onboarding welcome (ob342) is a scrim
        # over the whole surface; close it with its own button,
        # the way a person would.
        try:
            scrim = page.locator("#ob342-welcome .ob342-x")
            if scrim.count() > 0 and scrim.first.is_visible():
                scrim.first.click()
                page.wait_for_timeout(400)
        except Exception:
            pass

    def goto_connect_button(page):
        # Land on My Social Accounts, the surface whose rows
        # render the Connect Instagram button (the same surface
        # Jay used).
        dismiss_welcome(page)
        page.evaluate("() => { try { go('dashboard', 'SocialAccounts'); } catch (e) {} }")
        page.wait_for_timeout(1500)
        dismiss_welcome(page)
        try:
            page.get_by_role("button", name="Connect Instagram").first.wait_for(state="visible", timeout=6000)
            return True
        except Exception:
            return False

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")

        # --- shell walk (check 2) ---
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        ctx.add_init_script("window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {} };")
        page = ctx.new_page()
        reqs = []
        page.on("request", lambda r: reqs.append(r.url))
        pw_login(page, "handoff-b@fixtures.dev")
        ok = goto_connect_button(page)
        check("shell walk: Connect Instagram button renders", ok)
        if ok:
            reqs.clear()
            page.get_by_role("button", name="Connect Instagram").first.click()
            page.wait_for_timeout(3500)
            first_out = [u for u in reqs if "browser-link" in u or "/connect/instagram" in u or "/oauth/authorize" in u]
            check("shell tap asks for a handoff link first", any("browser-link" in u for u in reqs), reqs[:8])
            check("shell tap leaves for the handoff URL", any("/connect/instagram?t=" in u for u in reqs), reqs[:8])
            order = [("browser-link" in u, "/connect/instagram" in u, "/oauth/authorize" in u) for u in reqs]
            seq = [next((i for i, f in enumerate(flags) if f), -1) for flags in order]
            seq = [x for x in seq if x >= 0]
            check("shell order: handoff link, then continue, then authorize (never authorize first)",
                  seq == sorted(seq) and seq and seq[0] == 0, reqs[:10])
            body = page.inner_text("body") if page else ""
            check("shell walk ends on the You're connected page",
                  "You're connected" in body and "/connect/done" in page.url, page.url)
        ctx.close()

        # --- plain browser walk (check 3, UI half) ---
        make_creator("handoff-d@fixtures.dev", "handofffour")
        ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        page2 = ctx2.new_page()
        reqs2 = []
        page2.on("request", lambda r: reqs2.append(r.url))
        pw_login(page2, "handoff-d@fixtures.dev")
        ok2 = goto_connect_button(page2)
        check("web walk: Connect Instagram button renders", ok2)
        if ok2:
            reqs2.clear()
            page2.get_by_role("button", name="Connect Instagram").first.click()
            page2.wait_for_timeout(3500)
            check("web tap goes straight to /start (no handoff)",
                  any("/api/me/platforms/instagram/start" in u for u in reqs2) and not any("browser-link" in u for u in reqs2),
                  reqs2[:8])
            # The callback's /?ig=connected landing is proven at
            # the API level above; the shell consumes the param
            # at boot, lands on the Profile tab, renders the
            # "Instagram is connected." notice and strips the
            # query. The UI proof is that notice plus the
            # connected row on Social Accounts.
            body2a = page2.inner_text("body")
            page2.evaluate("() => { try { go('dashboard', 'SocialAccounts'); } catch (e) {} }")
            page2.wait_for_timeout(1800)
            body2 = page2.inner_text("body")
            check("web walk lands back in the app with ig=connected",
                  "Instagram is connected." in body2a and "@stubcreator" in body2,
                  f"url={page2.url} landing={body2a[:160]}")
        ctx2.close()

        # --- return-to-app refresh (check 6, second half) ---
        jarC, uidC = make_creator("handoff-c@fixtures.dev", "handoffthree")
        ctx3 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        page3 = ctx3.new_page()
        pw_login(page3, "handoff-c@fixtures.dev")
        ok3 = goto_connect_button(page3)
        check("return walk: panel renders with Instagram unconnected", ok3)
        if ok3:
            # Complete the connect out-of-band (the browser flow,
            # in a separate jar), as the creator would in Safari.
            s, _, d = api(jarC, "POST", "/api/me/platforms/instagram/browser-link")
            safari = Jar()
            s, headers, _ = safari.call("GET", d["url"])
            s, headers, _ = safari.call("GET", BASE + headers["Location"])
            s, headers, _ = safari.call("GET", headers["Location"])  # stub consent
            s, headers, _ = safari.call("GET", headers["Location"])  # callback
            check("out-of-band browser connect completed", (headers.get("Location") or "").endswith("/connect/done?platform=instagram"), headers.get("Location"))
            page3.evaluate("""() => {
              window.__noReload485 = true;
              document.dispatchEvent(new Event('visibilitychange'));
              window.dispatchEvent(new Event('focus'));
            }""")
            page3.wait_for_timeout(2500)
            body3 = page3.inner_text("body")
            still = page3.evaluate("() => window.__noReload485 === true")
            check("returning to the app flips the row to Connected with no reload",
                  still and ("@stubcreator" in body3 or "Synced" in body3 or "Connected" in body3), body3[:200])
        ctx3.close()
        browser.close()
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except Exception:
        server.kill()
    stub.shutdown()

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
if failed:
    print("FAILURES:")
    for n in failed:
        print(" -", n)
    sys.exit(1)
