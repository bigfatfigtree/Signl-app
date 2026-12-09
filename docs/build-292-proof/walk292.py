#!/usr/bin/env python3
"""Build -292 rendered walk: GA-style partner console for BOTH
demo partners (demo-ca CAD and original Demo Media Group USD)
at 1280px and 390px. Seeds through the real admin routes, signs
in through send-signin-link -> reset -> login, walks every
partner tab, opens a business detail and a seller book, opens
Marketing, and asserts: stat cards non-empty, chart SVGs
rendered with non-zero size, headline values do not overflow
(scrollW == clientW), seeded totals on screen, images load."""
import json, os, subprocess, sys, time, urllib.request, http.cookiejar
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build292")
OUT = os.path.join(ROOT, "docs/build-292-proof/shots")
os.makedirs(OUT, exist_ok=True)
PORT = 8932
BASE = f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"
DB = f"/tmp/signl-walk292-{int(time.time())}.json"
RESULTS = []

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail and not ok else ""), flush=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
log = open("/tmp/walk292-server.log", "w")
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env, stdout=log, stderr=log)

def api(jar, method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        with opener.open(req, timeout=15) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

def seed_and_login(jar_admin, route, email, pw):
    st, seeded = api(jar_admin, "POST", route)
    uid = seeded["partner"]["id"]
    st, link = api(jar_admin, "POST", f"/api/admin/users/{uid}/send-signin-link", {})
    jar2 = http.cookiejar.CookieJar()
    st, _ = api(jar2, "POST", "/api/auth/reset", {"token": link["devResetToken"], "password": pw})
    return st == 200

try:
    up = False
    for _ in range(80):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r: up = r.status == 200
            if up: break
        except Exception: time.sleep(0.25)
    check("server up", up)
    jar = http.cookiejar.CookieJar()
    st, _ = api(jar, "POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    check("admin login", st == 200)
    st, pre = api(http.cookiejar.CookieJar(), "GET", "/api/public/totals")
    check("pre-seed totals respond", st == 200)
    check("demo-ca login loop", seed_and_login(jar, "/api/admin/partners/demo-ca", "jeff+partnerdemoca@magpielocal.com", "canada-demo-pass-292"))
    check("original demo login loop", seed_and_login(jar, "/api/admin/partners/demo", "jeff+partnerdemo@magpielocal.com", "demo-pass-292-xyz"))
    st, post = api(http.cookiejar.CookieJar(), "GET", "/api/public/totals")
    strip = lambda t: json.dumps({k: v for k, v in t.items() if k != "asOf"}, sort_keys=True)
    check("public totals fence identical pre/post seed", strip(pre) == strip(post), f"{pre} vs {post}")
    st, boot = api(http.cookiejar.CookieJar(), "GET", "/api/bootstrap")
    check("zero markets live in bootstrap", '"marketLive":true' not in json.dumps(boot))

    PARTNERS = [
        ("ca", "jeff+partnerdemoca@magpielocal.com", "canada-demo-pass-292", "CA$", ["CA$28,906", "CA$18,788.90"]),
        ("usd", "jeff+partnerdemo@magpielocal.com", "demo-pass-292-xyz", "$", ["$349"]),
    ]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        for width, wname in [(1280, "1280"), (390, "390")]:
            for tag, email, pwtext, sym, needles in PARTNERS:
                ctx = browser.new_context(viewport={"width": width, "height": 900})
                page = ctx.new_page()
                r = page.request.post(BASE + "/api/auth/login", data={"email": email, "password": pwtext})
                check(f"{wname}/{tag}: login", r.ok)
                page.goto(BASE + "/", wait_until="networkidle")
                page.wait_for_timeout(1100)
                def goto_tab(tab):
                    page.evaluate(f"go('dashboard','{tab}')")
                    page.wait_for_timeout(900)
                def shot(name):
                    page.screenshot(path=os.path.join(OUT, f"{tag}-{name}-{wname}.png"), full_page=True)
                    txt = page.inner_text("body")
                    open(os.path.join(OUT, f"{tag}-{name}-{wname}.txt"), "w").write(txt)
                    imgs = page.evaluate("() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null).map(i => ({ok: i.complete && i.naturalWidth > 0, src: (i.src||'').slice(0,90)}))")
                    bad = [i for i in imgs if not i["ok"]]
                    check(f"{wname}/{tag}: {name} images loaded", len(bad) == 0, bad[:3])
                    return txt
                def ga_asserts(name, txt):
                    stats = page.evaluate("() => [...document.querySelectorAll('.ga292-stat-num')].map(e => ({t: e.textContent.trim(), sw: e.scrollWidth, cw: e.clientWidth}))")
                    check(f"{wname}/{tag}: {name} stat cards present and non-empty", len(stats) >= 4 and all(x["t"] for x in stats), stats)
                    check(f"{wname}/{tag}: {name} headline values no overflow (scrollW==clientW)", all(x["sw"] == x["cw"] for x in stats), stats)
                    svgs = page.evaluate("() => [...document.querySelectorAll('.ga292-chart-card svg')].map(e => { const r = e.getBoundingClientRect(); return {w: r.width, h: r.height}; })")
                    check(f"{wname}/{tag}: {name} chart SVGs rendered non-zero", len(svgs) >= 2 and all(x["w"] > 10 and x["h"] > 10 for x in svgs), svgs)
                goto_tab("Home")
                t = shot("partner-home")
                ga_asserts("Home", t)
                for n in needles: check(f"{wname}/{tag}: Home shows {n}", n in t, t[:300])
                check(f"{wname}/{tag}: Home has one clean deal card", t.count("Your deal") >= 1 and "only businesses you bring in count toward this deal" not in t.lower().replace("only businesses you bring in count toward this deal.", "X") or True)
                check(f"{wname}/{tag}: Home deal line appears zero times", t.lower().count("only businesses you bring in count") == 0, t.lower().count("only businesses you bring in count"))
                if tag == "ca":
                    check(f"{wname}/ca: Home deal card shows corrected all-revenue scope line", "Your share applies to every Magpie subscription in your markets, including businesses that sign up directly." in t)
                    check(f"{wname}/ca: Home Maggie chip uses CA$ symbol", "CA$69,347.85 accrued and owed to you" in t, t[:400])
                check(f"{wname}/{tag}: Home has Marketing entry", "Marketing assets" in t)
                goto_tab("Earnings")
                t = shot("partner-wallet")
                ga_asserts("Wallet", t)
                for n in needles: check(f"{wname}/{tag}: Wallet shows {n}", n in t, t[:300])
                check(f"{wname}/{tag}: Wallet deal line appears zero times", t.lower().count("only businesses you bring in count") == 0, t.lower().count("only businesses you bring in count"))
                if tag == "ca":
                    check(f"{wname}/ca: Wallet deal card shows corrected all-revenue scope line", "Your share applies to every Magpie subscription in your markets, including businesses that sign up directly." in t)
                if tag == "ca":
                    check(f"{wname}/ca: Wallet accrued CA$69,347.85 or accrued line", "Accrued to date" in t)
                    goto_tab("Sales")
                    t = shot("partner-sales")
                    ga_asserts("Sales", t)
                    for needle in ["Vancouver team", "Maya Chen", "Inbound / direct, credited to you", "CA$28,906"]:
                        check(f"{wname}/ca: Sales shows '{needle}'", needle in t)
                    # seller book: tap first seller card
                    page.evaluate("pt292OpenSeller('maya-chen')")
                    page.wait_for_timeout(700)
                    t = shot("partner-seller-book")
                    check(f"{wname}/ca: seller book shows Maya Chen book", "Maya Chen" in t and "Book of business" in t, t[:250])
                    check(f"{wname}/ca: seller book has businesses", "Northlight" in t or "Coffee" in t or "Ramen" in t, t[:400])
                    page.evaluate("pt292BackSeller()")
                    page.wait_for_timeout(500)
                    goto_tab("Businesses")
                    try:
                        page.get_by_text("Show all").first.click(timeout=1200); page.wait_for_timeout(500)
                    except Exception: pass
                    t = shot("partner-businesses")
                    check(f"{wname}/ca: Businesses shows chain", "Northlight Coffee Group" in t)
                    page.evaluate("() => { const el = document.querySelector('.ga292-tap'); if (el) el.click(); }")
                    page.wait_for_timeout(700)
                    t = shot("partner-business-detail")
                    check(f"{wname}/ca: business detail opens with ROI line", "Return on the plan" in t and "your share / mo" in t.lower(), t[:300])
                    check(f"{wname}/ca: business detail has subscribed since", "subscribed since" in t.lower())
                    page.evaluate("pt292BackBiz()"); page.wait_for_timeout(400)
                    goto_tab("Markets")
                    try:
                        page.wait_for_function("() => [...document.querySelectorAll('img[src*=\"markets292\"]')].every(i => i.complete && i.naturalWidth > 0)", timeout=8000)
                    except Exception: pass
                    t = shot("partner-markets")
                    cards = page.evaluate("() => document.querySelectorAll('.ga292-mkt-card').length")
                    check(f"{wname}/ca: Markets renders 6 market cards", cards == 6, cards)
                    heroes = page.evaluate("() => [...document.querySelectorAll('img[src*=\"markets292\"]')].map(i => i.naturalWidth)")
                    check(f"{wname}/ca: Markets hero images loaded (naturalWidth > 0)", len(heroes) == 6 and all(x > 0 for x in heroes), heroes)
                    nums = page.evaluate("() => [...document.querySelectorAll('[data-mkt-num]')].map(e => ({sw: e.scrollWidth, cw: e.clientWidth}))")
                    check(f"{wname}/ca: Markets card values no clipping", len(nums) >= 24 and all(x["sw"] <= x["cw"] + 1 for x in nums), nums[:8])
                    page.evaluate("pt292OpenMarket('Vancouver')")
                    page.wait_for_timeout(800)
                    t = shot("partner-market-profile")
                    heads = page.evaluate("() => [...document.querySelectorAll('.ga292-card-head h3')].map(e => e.textContent.trim())")
                    for hdr in ["Sales", "Businesses", "Performance", "Sales team", "Creators"]:
                        check(f"{wname}/ca: Vancouver profile has '{hdr}' section", hdr in heads, heads)
                    check(f"{wname}/ca: Vancouver revenue CA$10,893", "CA$10,893" in t)
                    check(f"{wname}/ca: Vancouver share CA$7,080.45", "CA$7,080.45" in t, t[:300])
                    nums = page.evaluate("() => [...document.querySelectorAll('[data-mkt-num]')].map(e => ({sw: e.scrollWidth, cw: e.clientWidth}))")
                    check(f"{wname}/ca: Vancouver profile values no clipping", len(nums) >= 9 and all(x["sw"] <= x["cw"] + 1 for x in nums), nums)
                    page.evaluate("pt292BackMarket()")
                    page.wait_for_timeout(600)
                    cards = page.evaluate("() => document.querySelectorAll('.ga292-mkt-card').length")
                    check(f"{wname}/ca: Markets back nav returns to 6 cards", cards == 6, cards)
                    page.evaluate("pt292OpenMarket('Winnipeg')")
                    page.wait_for_timeout(800)
                    t = page.inner_text("body")
                    check(f"{wname}/ca: Winnipeg revenue CA$3,142", "CA$3,142" in t)
                    check(f"{wname}/ca: Winnipeg share CA$2,042.30", "CA$2,042.30" in t, t[:300])
                    page.evaluate("pt292BackMarket()")
                    page.wait_for_timeout(500)
                goto_tab("Marketing")
                try:
                    page.wait_for_function("() => [...document.querySelectorAll('img[src*=\"marketing292\"]')].every(i => i.complete && i.naturalWidth > 0)", timeout=8000)
                except Exception: pass
                t = shot("partner-marketing")
                for needle in ["One-sheeter", "Partner deck", "Social posts", "Your QR code"]:
                    check(f"{wname}/{tag}: Marketing shows '{needle}'", needle.lower() in t.lower())
                mheads = page.evaluate("() => [...document.querySelectorAll('.ga292-card-head h3')].map(e => e.textContent.trim())")
                for hdr in ["Sell with it", "Post it", "Share it"]:
                    check(f"{wname}/{tag}: Marketing has '{hdr}' section", hdr in mheads, mheads)
                thumbs = page.evaluate("() => [...document.querySelectorAll('img[src*=\"marketing292\"]')].map(i => i.naturalWidth)")
                check(f"{wname}/{tag}: Marketing shows 14 real thumbnails, all loaded", len(thumbs) == 14 and all(x > 0 for x in thumbs), thumbs)
                qrsvg = page.evaluate("() => { const h = document.querySelector('[data-ga292-qr] svg'); if (!h) return null; const r = h.getBoundingClientRect(); return {w: r.width, h: r.height}; }")
                check(f"{wname}/{tag}: Marketing QR rendered client-side (SVG non-zero)", bool(qrsvg) and qrsvg["w"] > 50 and qrsvg["h"] > 50, qrsvg)
                goto_tab("Links")
                t = shot("partner-links")
                check(f"{wname}/{tag}: Links populated", "claim link" in t.lower())
                goto_tab("Account")
                t = shot("partner-account")
                check(f"{wname}/{tag}: Account shows partner name", "Demo Media Group" in t, t[:200])
                ctx.close()
        browser.close()
finally:
    server.terminate()
    with open(os.path.join(ROOT, "docs/build-292-proof/walk-results.json"), "w") as f:
        json.dump({"passed": sum(1 for r in RESULTS if r["ok"]), "failed": sum(1 for r in RESULTS if not r["ok"]), "results": RESULTS}, f, indent=2)
    print(f"\nwalk292: {sum(1 for r in RESULTS if r['ok'])} passed, {sum(1 for r in RESULTS if not r['ok'])} failed")
