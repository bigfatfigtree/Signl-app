#!/usr/bin/env python3
# Rendered QA for Build -497: Malta joins the roster (Jeff's
# create-the-city rule, 2026-12-28) + POST /api/admin/repairs/market.
#   1. Bootstrap serves 151 markets; the Malta entry is exact
#      (id malta, country Malta, EUR/€/€45, the ten towns) and
#      Malta is NOT live.
#   2. A creator registering with market Malta / city Valletta
#      through the real register API files under Malta — the
#      exact path a Malta claim-link signup takes.
#   3. The repairs endpoint: dry-run writes nothing; a real run
#      moves a Casablanca-filed creator to Malta and the
#      response reads the record back as Malta; an unknown
#      handle 404s; a bad market 400s; no token + no session 403s.
#   4. Rendered: front door + a Malta claim page at desktop and
#      390px, every image asserted loaded, no horizontal overflow.
# Boots the dev server against a throwaway store and seeds
# through the real register API. Screenshots in docs/qa-497/.
import sys, os, json, time, subprocess, urllib.request, urllib.error
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8984
BASE = f"http://127.0.0.1:{PORT}"
DB = "/home/hatch/workspace/qa497-tmp/qa-497.json"
OUT = os.path.join(REPO, "docs", "qa-497")
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.dirname(DB), exist_ok=True)
ADMIN_EMAIL, ADMIN_PW = "jeff@magpielocal.com", "QaMalta!497"
SWEEP = "qa497-sweep-token"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:240]) if (extra and not cond) else ""))

def api(method, path, body=None, cookie="", token=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if cookie:
        headers["Cookie"] = cookie
    if token:
        headers["x-signl-sweep-token"] = token
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            sc = res.headers.get("Set-Cookie")
            return res.status, json.loads(res.read().decode() or "{}"), (sc.split(";")[0] if sc else cookie)
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or "{}"), cookie
        except Exception:
            return e.code, {}, cookie

def register_creator(handle, market, city):
    body = {"role": "creator", "quickClaim": True, "handle": handle, "primaryPlatform": "instagram",
            "email": handle + "@harborpost.com", "password": "password12345", "name": "Creator " + handle,
            "market": market, "city": city, "followerCount": 157000, "localAudiencePct": 50,
            "agreedTerms": True, "agreedPostCompliance": True, "agreedFtcDisclosure": True}
    s, r, _ = api("POST", "/api/auth/register", body)
    assert s in (200, 201), ("creator", handle, s, r)
    return r

def boot():
    env = dict(os.environ, PORT=str(PORT), SIGNL_LOCAL="1", SIGNL_LOCAL_DB=DB,
               ADMIN_EMAIL=ADMIN_EMAIL, ADMIN_PASSWORD=ADMIN_PW,
               SIGNL_TEST_ALLOW_BUSINESS="1", SIGNL_SWEEP_TOKEN=SWEEP)
    srv = subprocess.Popen(["node", "scripts/dev-server.mjs"], cwd=REPO, env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(75):
        try:
            with urllib.request.urlopen(BASE + "/api/health", timeout=2) as res:
                if res.status > 0:
                    break
        except Exception:
            time.sleep(0.4)
    return srv

if os.path.exists(DB):
    os.unlink(DB)

server = boot()
try:
    # ---- bootstrap: the roster itself -----------------------
    s, boot_json, _ = api("GET", "/api/bootstrap")
    markets = boot_json.get("markets") or []
    check("bootstrap 200 with 151 markets", s == 200 and len(markets) == 151, (s, len(markets)))
    malta = next((m for m in markets if m.get("id") == "malta"), None)
    check("Malta entry present", bool(malta), [m.get("id") for m in markets][-6:])
    if malta:
        check("Malta country/currency exact", malta.get("country") == "Malta" and malta.get("currency") == "EUR"
              and malta.get("currencySymbol") == "€" and malta.get("paidFloor") == 45, malta)
        check("Malta cities exact", malta.get("cities") == ["Valletta", "Sliema", "St Julian's", "Birkirkara",
              "Mosta", "Qormi", "Żabbar", "Żejtun", "San Ġwann", "Attard"], malta.get("cities"))
        check("Malta NOT live", not malta.get("live"), malta.get("live"))

    # ---- a Malta signup files under Malta -------------------
    r = register_creator("vallettavibes", "Malta", "Valletta")
    check("Malta registration files under Malta", (r.get("user") or r).get("market") == "Malta", r)

    # ---- the repairs endpoint -------------------------------
    # Seed the "before" record under Virginia Beach (the
    # claim-default market): Casablanca is a campaign-side
    # string only — it is not, and never was, an app market —
    # so a wrong-filed record in the app stands under a real
    # roster market, and the repair moves it from there.
    r2 = register_creator("wrongfiled", "Virginia Beach", "Virginia Beach")
    uid2 = (r2.get("user") or r2).get("id")
    s, dry, _ = api("POST", "/api/admin/repairs/market",
                    {"handle": "wrongfiled", "market": "Malta", "dryRun": True}, token=SWEEP)
    check("repair dry-run 200, before Virginia Beach after Malta, nothing written", s == 200 and dry.get("ok") is True
          and (dry.get("before") or {}).get("market") == "Virginia Beach"
          and (dry.get("after") or {}).get("market") == "Malta"
          and (dry.get("readBack") or {}).get("market") == "Virginia Beach", (s, dry))
    s, real, _ = api("POST", "/api/admin/repairs/market",
                     {"handle": "wrongfiled", "market": "Malta"}, token=SWEEP)
    check("repair real run reads back Malta", s == 200 and real.get("ok") is True
          and (real.get("readBack") or {}).get("market") == "Malta", (s, real))
    s, again, _ = api("POST", "/api/admin/repairs/market",
                      {"userId": uid2, "market": "Malta", "dryRun": True}, token=SWEEP)
    check("repair is idempotent (before now Malta)", s == 200
          and (again.get("before") or {}).get("market") == "Malta", (s, again))
    s, miss, _ = api("POST", "/api/admin/repairs/market",
                     {"handle": "nosuchhandle497", "market": "Malta", "dryRun": True}, token=SWEEP)
    check("repair unknown handle 404s", s == 404, (s, miss))
    s, bad, _ = api("POST", "/api/admin/repairs/market",
                    {"handle": "wrongfiled", "market": "Atlantis", "dryRun": True}, token=SWEEP)
    check("repair non-roster market 400s", s == 400, (s, bad))
    s, noauth, _ = api("POST", "/api/admin/repairs/market",
                       {"handle": "wrongfiled", "market": "Malta", "dryRun": True})
    check("repair without token or session 403s", s == 403, (s, noauth))

    # ---- rendered walk --------------------------------------
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        def broken_imgs(page):
            return page.evaluate("""() => [...document.images]
              .filter(i => !(i.complete && i.naturalWidth > 0))
              .map(i => i.getAttribute('src'))""")

        def overflow(page):
            return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

        def walk(page, tag):
            page.goto(BASE + "/", wait_until="domcontentloaded")
            page.wait_for_timeout(2500)
            # The front door opens on the intro video; Skip is
            # the designed path through to the sign-in form.
            skip = page.query_selector("button:has-text('Skip')")
            if skip:
                skip.click()
                page.wait_for_timeout(2000)
            has_login = page.evaluate("() => !!document.querySelector('input[type=\"email\"], input[name=\"email\"]')")
            check(f"[{tag}] front door renders the sign-in form", has_login)
            check(f"[{tag}] front door images load", broken_imgs(page) == [], broken_imgs(page))
            page.screenshot(path=os.path.join(OUT, f"front-{tag}.png"), full_page=True)

            page.goto(BASE + "/claim?handle=vallettavibes&market=Malta", wait_until="domcontentloaded")
            page.wait_for_timeout(3000)
            body = page.evaluate("() => document.body.textContent.replace(/\\s+/g, ' ')")
            check(f"[{tag}] Malta claim page names Malta", "Malta" in body, body[:240])
            check(f"[{tag}] claim page images load", broken_imgs(page) == [], broken_imgs(page))
            check(f"[{tag}] no horizontal overflow", overflow(page) <= 1, overflow(page))
            page.screenshot(path=os.path.join(OUT, f"claim-malta-{tag}.png"), full_page=True)

        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        walk(page, "desktop")
        ctx.close()

        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        walk(page, "390")
        ctx.close()
        browser.close()
finally:
    server.terminate(); server.wait(timeout=10)

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} checks passed" + (f" — FAILURES: {fails}" if fails else ""))
sys.exit(1 if fails else 0)
