#!/usr/bin/env python3
"""Build -293 rendered walk: the Pattison Media all-Canada demo
partner (code demo-pattison) at 1280px and 390px. Seeds through
the real admin route, signs in through send-signin-link -> reset
-> login as Paul Kaye (pk@pattisonmedia.com), walks Home, Wallet,
Sales, Markets, the Toronto market profile, a Toronto business
detail with a completed campaign, and Marketing. Asserts: the
seeded totals on screen, the deal card all-revenue sentence, stat
cards non-empty with no overflow, the Platform wide line ABSENT
while the platform creator count is 0, and (phase 2, after one
real creator is injected into the fixture store) the line
PRESENT with its real value. Screenshots are read by the builder
before they are filed as proof."""
import json, os, subprocess, sys, time, urllib.request, urllib.error, http.cookiejar
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build293")
OUT = os.path.join(ROOT, "docs/build-293-proof/shots")
os.makedirs(OUT, exist_ok=True)
PORT = 8933
BASE = f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"
DB = f"/tmp/signl-walk293-{int(time.time())}.json"
RESULTS = []

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail and not ok else ""), flush=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
log = open("/tmp/walk293-server.log", "w")
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env, stdout=log, stderr=log)

def api(jar, method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        with opener.open(req, timeout=15) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

def wait_up():
    for _ in range(80):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r:
                if r.status == 200: return True
        except Exception: time.sleep(0.25)
    return False

try:
    check("server up", wait_up())
    jar = http.cookiejar.CookieJar()
    st, _ = api(jar, "POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    check("admin login", st == 200)
    st, pre = api(http.cookiejar.CookieJar(), "GET", "/api/public/totals")
    check("pre-seed totals respond", st == 200)
    st, seeded = api(jar, "POST", "/api/admin/partners/demo-pattison")
    check("pattison seed created", st == 200 and seeded.get("created") is True, seeded)
    uid = seeded["partner"]["id"]
    st, link = api(jar, "POST", f"/api/admin/users/{uid}/send-signin-link", {})
    check("signin link issued to pk@pattisonmedia.com", st == 200 and link.get("email") == "pk@pattisonmedia.com", link)
    jar2 = http.cookiejar.CookieJar()
    st, _ = api(jar2, "POST", "/api/auth/reset", {"token": link["devResetToken"], "password": "pattison-walk-pass-293"})
    check("reset sets Paul's password", st == 200)
    st, post = api(http.cookiejar.CookieJar(), "GET", "/api/public/totals")
    strip = lambda t: json.dumps({k: v for k, v in t.items() if k != "asOf"}, sort_keys=True)
    check("public totals fence identical pre/post seed", strip(pre) == strip(post), f"{pre} vs {post}")
    st, boot = api(http.cookiejar.CookieJar(), "GET", "/api/bootstrap")
    check("zero markets live in bootstrap", '"marketLive":true' not in json.dumps(boot))

    DEAL_LINE = "Your share applies to every Magpie subscription in your markets, including businesses that sign up directly."
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        for width, wname in [(1280, "1280"), (390, "390")]:
            ctx = browser.new_context(viewport={"width": width, "height": 900})
            page = ctx.new_page()
            r = page.request.post(BASE + "/api/auth/login", data={"email": "pk@pattisonmedia.com", "password": "pattison-walk-pass-293"})
            check(f"{wname}: Paul login", r.ok)
            page.goto(BASE + "/", wait_until="networkidle")
            page.wait_for_timeout(1100)
            def goto_tab(tab):
                page.evaluate(f"go('dashboard','{tab}')")
                page.wait_for_timeout(900)
            def shot(name):
                page.screenshot(path=os.path.join(OUT, f"pattison-{name}-{wname}.png"), full_page=True)
                txt = page.inner_text("body")
                open(os.path.join(OUT, f"pattison-{name}-{wname}.txt"), "w").write(txt)
                imgs = page.evaluate("() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null).map(i => ({ok: i.complete && i.naturalWidth > 0, src: (i.src||'').slice(0,90)}))")
                bad = [i for i in imgs if not i["ok"]]
                check(f"{wname}: {name} images loaded", len(bad) == 0, bad[:3])
                return txt
            def ga_asserts(name):
                stats = page.evaluate("() => [...document.querySelectorAll('.ga292-stat-num')].map(e => ({t: e.textContent.trim(), sw: e.scrollWidth, cw: e.clientWidth}))")
                check(f"{wname}: {name} stat cards present and non-empty", len(stats) >= 4 and all(x["t"] for x in stats), stats)
                check(f"{wname}: {name} headline values no overflow (scrollW==clientW)", all(x["sw"] == x["cw"] for x in stats), stats)
            goto_tab("Home")
            t = shot("home")
            ga_asserts("Home")
            for n in ["CA$55,095", "CA$35,811.75", "Pattison Media"]:
                check(f"{wname}: Home shows {n}", n in t, t[:300])
            check(f"{wname}: Home deal card prints the all-revenue sentence", DEAL_LINE in t)
            check(f"{wname}: Home hides the Platform wide line while the count is 0", "Platform wide," not in t, [ln for ln in t.splitlines() if "Platform wide" in ln])
            check(f"{wname}: Home has Marketing entry", "Marketing assets" in t)
            goto_tab("Earnings")
            t = shot("wallet")
            ga_asserts("Wallet")
            for n in ["CA$55,095", "CA$35,811.75"]:
                check(f"{wname}: Wallet shows {n}", n in t, t[:300])
            check(f"{wname}: Wallet deal card prints the all-revenue sentence", DEAL_LINE in t)
            check(f"{wname}: Wallet hides the Platform wide line while the count is 0", "Platform wide," not in t)
            goto_tab("Sales")
            t = shot("sales")
            ga_asserts("Sales")
            for needle in ["Toronto team", "Sarah Whitfield", "Montreal team", "Camille Roy", "Inbound / direct, credited to you", "CA$55,095"]:
                check(f"{wname}: Sales shows '{needle}'", needle in t, t[:300])
            if wname == "1280":
                page.evaluate("pt292OpenSeller('sarah-whitfield')")
                page.wait_for_timeout(700)
                t = shot("seller-book")
                check("1280: Sarah Whitfield book of business opens", "Sarah Whitfield" in t and "Book of business" in t, t[:250])
                page.evaluate("pt292BackSeller()")
                page.wait_for_timeout(500)
            goto_tab("Businesses")
            try:
                page.get_by_text("Show all").first.click(timeout=1200); page.wait_for_timeout(500)
            except Exception: pass
            t = shot("businesses")
            check(f"{wname}: Businesses shows the True North chain", "True North Coffee Group" in t)
            check(f"{wname}: Businesses shows a Toronto upgrade trail", "Started on Self-Service" in t, t[:300])
            if wname == "1280":
                # Toronto's first business (True North Coffee, Queen West) carries campaign #1.
                page.evaluate("() => { const els = [...document.querySelectorAll('.ga292-tap')]; const el = els.find(e => e.textContent.includes('True North Coffee, Queen West')) || els[0]; if (el) el.click(); }")
                page.wait_for_timeout(800)
                t = shot("business-detail")
                check("1280: business detail opens with ROI line populated", "Return on the plan" in t and "counted reach" in t.lower(), t[:400])
                check("1280: business detail shows the completed campaign", "True North Coffee, Queen West" in t, t[:300])
                page.evaluate("pt292BackBiz()"); page.wait_for_timeout(400)
            goto_tab("Markets")
            try:
                page.wait_for_function("() => [...document.querySelectorAll('img[src*=\\\"markets292\\\"]')].every(i => i.complete && i.naturalWidth > 0)", timeout=8000)
            except Exception: pass
            t = shot("markets")
            cards = page.evaluate("() => document.querySelectorAll('.ga292-mkt-card').length")
            check(f"{wname}: Markets renders 8 market cards", cards == 8, cards)
            nums = page.evaluate("() => [...document.querySelectorAll('[data-mkt-num]')].map(e => ({sw: e.scrollWidth, cw: e.clientWidth}))")
            check(f"{wname}: Markets card values no clipping", len(nums) >= 32 and all(x["sw"] <= x["cw"] + 1 for x in nums), nums[:8])
            if wname == "1280":
                page.evaluate("pt292OpenMarket('Toronto')")
                page.wait_for_timeout(800)
                t = shot("toronto-profile")
                heads = page.evaluate("() => [...document.querySelectorAll('.ga292-card-head h3')].map(e => e.textContent.trim())")
                for hdr in ["Sales", "Businesses", "Performance", "Sales team", "Creators"]:
                    check(f"1280: Toronto profile has '{hdr}' section", hdr in heads, heads)
                check("1280: Toronto revenue CA$14,944", "CA$14,944" in t, t[:300])
                check("1280: Toronto share CA$9,713.60", "CA$9,713.60" in t, t[:300])
                check("1280: Toronto profile shows 36 paying businesses", "36" in t)
                nums = page.evaluate("() => [...document.querySelectorAll('[data-mkt-num]')].map(e => ({sw: e.scrollWidth, cw: e.clientWidth}))")
                check("1280: Toronto profile values no clipping", len(nums) >= 9 and all(x["sw"] <= x["cw"] + 1 for x in nums), nums)
                page.evaluate("pt292BackMarket()")
                page.wait_for_timeout(600)
                page.evaluate("pt292OpenMarket('Montreal')")
                page.wait_for_timeout(800)
                t = page.inner_text("body")
                check("1280: Montreal revenue CA$11,245", "CA$11,245" in t, t[:300])
                check("1280: Montreal share CA$7,309.25", "CA$7,309.25" in t, t[:300])
                page.evaluate("pt292BackMarket()")
                page.wait_for_timeout(500)
                goto_tab("Marketing")
                try:
                    page.wait_for_function("() => [...document.querySelectorAll('img[src*=\\\"marketing292\\\"]')].every(i => i.complete && i.naturalWidth > 0)", timeout=8000)
                except Exception: pass
                t = shot("marketing")
                for needle in ["One-sheeter", "Partner deck", "Social posts", "Your QR code"]:
                    check(f"1280: Marketing shows '{needle}'", needle.lower() in t.lower())
                qrsvg = page.evaluate("() => { const h = document.querySelector('[data-ga292-qr] svg'); if (!h) return null; const r = h.getBoundingClientRect(); return {w: r.width, h: r.height}; }")
                check("1280: Marketing QR rendered client-side (SVG non-zero)", bool(qrsvg) and qrsvg["w"] > 50 and qrsvg["h"] > 50, qrsvg)
            ctx.close()
        browser.close()

    # Phase 2: one REAL creator in the store -> the Platform wide
    # line must come back with its real value (the -293 fix hides
    # it only when the value is 0).
    server.terminate(); server.wait(timeout=10)
    db = json.load(open(DB))
    db["user:creator-real-walk293"] = {"id": "creator-real-walk293", "role": "creator", "email": "realwalk@fixtures.dev", "name": "Real Walk Creator", "status": "approved", "tester": False, "market": "Toronto", "createdAt": "2026-08-01T12:00:00.000Z", "updatedAt": "2026-08-01T12:00:00.000Z", "reviewedAt": "2026-08-01T12:00:00.000Z", "termsVersion": "2026-10-19", "termsAcceptedAt": "2026-08-01T12:00:00.000Z", "creator": {"handle": "realwalkcreator", "totalAudience": 3000, "audienceStack": {"instagram": 3000}, "tierBand": "Locals", "localAudiencePct": 50, "profileComplete": True}, "business": None, "partner": None, "passwordSalt": "x", "passwordHash": "x"}
    db["email:realwalk@fixtures.dev"] = {"userId": "creator-real-walk293"}
    json.dump(db, open(DB, "w"))
    log2 = open("/tmp/walk293-server2.log", "w")
    server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env, stdout=log2, stderr=log2)
    check("phase 2 server up", wait_up())
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        r = page.request.post(BASE + "/api/auth/login", data={"email": "pk@pattisonmedia.com", "password": "pattison-walk-pass-293"})
        check("phase 2: Paul login after restart", r.ok)
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_timeout(1100)
        page.evaluate("go('dashboard','Home')")
        page.wait_for_timeout(900)
        t = page.inner_text("body")
        check("phase 2: Platform wide line returns with its real value (1)", "Platform wide, 1 creators have signed up with Magpie." in t, [ln for ln in t.splitlines() if "Platform wide" in ln])
        page.screenshot(path=os.path.join(OUT, "pattison-home-platformline-1280.png"), full_page=True)
        ctx.close()
        browser.close()
finally:
    try: server.terminate()
    except Exception: pass
    with open(os.path.join(ROOT, "docs/build-293-proof/walk-results.json"), "w") as f:
        json.dump({"passed": sum(1 for r in RESULTS if r["ok"]), "failed": sum(1 for r in RESULTS if not r["ok"]), "results": RESULTS}, f, indent=2)
    print(f"\nwalk293: {sum(1 for r in RESULTS if r['ok'])} passed, {sum(1 for r in RESULTS if not r['ok'])} failed")
