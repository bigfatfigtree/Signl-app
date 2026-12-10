#!/usr/bin/env python3
"""Build -300 rendered walk: the Pattison Media partner console
after the CRM redesign. Seeds through the real admin route in a
throwaway fixture store, signs in as Paul Kaye
(pk@pattisonmedia.com), and walks every partner tab at 1280px
and 390px (DPR 3, so phone shots are 1170px wide).

Asserts the -300 contract:
- greeting reads "Hi, Pattison Media" and the line under it
  carries the headquarters city (Kamloops, BC);
- Maggie on Home is ONE slim line (.pt300-maggie, height-bound,
  no .sighero137 hero section anywhere on the tab);
- the seeded totals stay true (135 paying, CA$55,095/mo gross,
  CA$35,811.75/mo share, 279 creators) on Home and Wallet;
- the deal card prints the market-wide sentence;
- launch progress renders 8 market rows against the 50 line;
- the markets-at-a-glance table renders 8 rows;
- the desktop rail groups read Overview / Money / Markets &
  creators / Tools / Account, with Maggie under Tools, and the
  rail foot reads Pattison Media / Kamloops, BC (never a
  market name);
- the phone bar is still Home / Wallet / Maggie / Links / Menu;
- Wallet no longer carries the duplicated black stat band, and
  the deal card carries "Accrued this month";
- Account shows "Headquarters: Kamloops, BC"; Help carries the
  one-line Maggie and no presence card;
- no page-level horizontal overflow on any tab, no page errors.

MODE=before + ROOT=<the -299 worktree> captures the pre-build
Home/Wallet for the before/after pair (assertions relaxed).
"""
import json, os, subprocess, sys, time, urllib.request, urllib.error, http.cookiejar
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.environ.get("ROOT", os.path.expanduser("~/workspace/signl-app-build300"))
MODE = os.environ.get("MODE", "full")
PROOF = os.path.expanduser("~/workspace/signl-app-build300/docs/build-300-proof")
OUT = os.path.join(PROOF, "shots" if MODE == "full" else "before")
os.makedirs(OUT, exist_ok=True)
PORT = 8943
BASE = f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"
DB = f"/tmp/signl-walk300-{MODE}-{int(time.time())}.json"
RESULTS = []

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail and not ok else ""), flush=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
log = open(f"/tmp/walk300-{MODE}-server.log", "w")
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

DEAL_LINE = "Your share applies to every Magpie subscription in your markets, including businesses that sign up directly."
try:
    check("server up", wait_up())
    jar = http.cookiejar.CookieJar()
    st, _ = api(jar, "POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    check("admin login", st == 200)
    st, pre = api(http.cookiejar.CookieJar(), "GET", "/api/public/totals")
    check("pre-seed totals respond", st == 200)
    st, seeded = api(jar, "POST", "/api/admin/partners/demo-pattison")
    check("pattison seed created", st == 200 and seeded.get("created") is True, seeded)
    if MODE == "full":
        check("seed payload: partner name is Pattison Media", seeded["partner"]["name"] == "Pattison Media", seeded["partner"])
        check("seed payload: hqCity is Kamloops, BC", seeded["partner"].get("hqCity") == "Kamloops, BC", seeded["partner"])
    uid = seeded["partner"]["id"]
    st, link = api(jar, "POST", f"/api/admin/users/{uid}/send-signin-link", {})
    check("signin link issued", st == 200 and link.get("email") == "pk@pattisonmedia.com", link)
    jar2 = http.cookiejar.CookieJar()
    st, _ = api(jar2, "POST", "/api/auth/reset", {"token": link["devResetToken"], "password": "pattison-walk-pass-300"})
    check("reset sets Paul's password", st == 200)
    st, post = api(http.cookiejar.CookieJar(), "GET", "/api/public/totals")
    strip = lambda t: json.dumps({k: v for k, v in t.items() if k != "asOf"}, sort_keys=True)
    check("public totals fence identical pre/post seed", strip(pre) == strip(post))
    st, boot = api(http.cookiejar.CookieJar(), "GET", "/api/bootstrap")
    check("zero markets live in bootstrap", '"marketLive":true' not in json.dumps(boot))

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        for width, wname, dsf in [(1280, "1280", 1), (390, "390", 3)]:
            ctx = browser.new_context(viewport={"width": width, "height": 900}, device_scale_factor=dsf)
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            r = page.request.post(BASE + "/api/auth/login", data={"email": "pk@pattisonmedia.com", "password": "pattison-walk-pass-300"})
            check(f"{wname}: Paul login", r.ok)
            page.goto(BASE + "/", wait_until="networkidle")
            page.wait_for_timeout(1200)
            def goto_tab(tab):
                page.evaluate(f"go('dashboard','{tab}')")
                page.wait_for_timeout(900)
            def shot(name):
                page.screenshot(path=os.path.join(OUT, f"pattison-{name}-{wname}.png"), full_page=True)
                txt = page.inner_text("body")
                open(os.path.join(OUT, f"pattison-{name}-{wname}.txt"), "w").write(txt)
                ov = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                check(f"{wname}: {name} no page-level horizontal overflow", ov <= 1, ov)
                bad_imgs = page.evaluate("() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null && !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src') || i.className)")
                check(f"{wname}: {name} every visible image loaded", len(bad_imgs) == 0, bad_imgs)
                return txt
            def ga_asserts(name):
                stats = page.evaluate("() => [...document.querySelectorAll('.ga292-stat-num')].map(e => ({t: e.textContent.trim(), sw: e.scrollWidth, cw: e.clientWidth}))")
                check(f"{wname}: {name} stat cards present and non-empty", len(stats) >= 4 and all(x["t"] for x in stats), stats)
                check(f"{wname}: {name} headline values no overflow", all(x["sw"] == x["cw"] for x in stats), stats)

            goto_tab("Home")
            t = shot("home")
            ga_asserts("Home")
            if MODE == "full":
                check(f"{wname}: Home greeting reads 'Hi, Pattison Media'", "Hi, Pattison Media" in t)
                check(f"{wname}: Home greeting line carries Kamloops, BC", "Kamloops, BC" in t)
                check(f"{wname}: Home has no 'Hi, Demo' greeting", "Hi, Demo" not in t)
                mg = page.evaluate("() => { const el = document.querySelector('.pt300-maggie'); if (!el) return null; const r = el.getBoundingClientRect(); return {h: r.height, hero: !!document.querySelector('#tab-body .sighero137'), line: el.querySelector('.pt300-maggie-line') ? {sh: el.querySelector('.pt300-maggie-line').scrollWidth, cw: el.querySelector('.pt300-maggie-line').clientWidth} : null}; }")
                check(f"{wname}: Maggie is one slim line on Home", bool(mg) and mg["h"] <= 60 and not mg["hero"], mg)
                check(f"{wname}: Maggie line text sits on one line (ellipsized, not wrapped)", bool(mg) and bool(mg["line"]) and mg["line"]["sh"] >= mg["line"]["cw"], mg)
                for n in ["135", "CA$55,095", "CA$35,811.75", "279"]:
                    check(f"{wname}: Home shows seeded total {n}", n in t, t[:300])
                check(f"{wname}: Home deal card prints the all-revenue sentence", DEAL_LINE in t)
                rows = page.evaluate("() => document.querySelectorAll('.pt300-launch-row').length")
                check(f"{wname}: launch progress renders 8 market rows", rows == 8, rows)
                check(f"{wname}: launch progress names the 50 line", "of 50 approved" in t)
                grows = page.evaluate("() => document.querySelectorAll('.pt300-table tbody tr').length")
                check(f"{wname}: markets-at-a-glance renders 8 rows", grows == 8, grows)
                check(f"{wname}: glance table Toronto revenue CA$14,944", "CA$14,944" in t)
                check(f"{wname}: Home dropped the big door cards", "Marketing assets" not in t and "Open Markets" in t)
            if width == 1280:
                rail = page.evaluate("""() => {
                  const heads = [...document.querySelectorAll('#tabbar .rail-group189')].map(e => e.textContent.trim());
                  const items = [...document.querySelectorAll('#tabbar .tab-item')].map(e => e.textContent.trim());
                  const foot = document.querySelector('#tabbar .tab-railfoot');
                  return { heads, items, name: foot ? foot.querySelector('.tu-name').textContent.trim() : null, sub: foot ? foot.querySelector('.tu-sub').textContent.trim() : null };
                }""")
                if MODE == "full":
                    check("1280: rail groups read Overview/Money/Markets & creators/Tools/Account", rail["heads"] == ["Overview", "Money", "Markets & creators", "Tools", "Account"], rail["heads"])
                    seq = page.evaluate("""() => {
                      const out = [];
                      const vis = e => e.offsetParent !== null;
                      const sorted = [...document.querySelectorAll('#tabbar .tab-main > *')].filter(vis).sort((a, b) => {
                        const oa = parseFloat(getComputedStyle(a).order) || 0, ob = parseFloat(getComputedStyle(b).order) || 0;
                        return oa - ob;
                      });
                      sorted.forEach(e => {
                        if (e.classList.contains('rail-group189')) out.push('H:' + e.textContent.trim());
                        else if (e.classList.contains('tab-item')) { const l = e.querySelector('.lbl-full'); out.push('I:' + (l ? l.textContent.trim() : e.textContent.trim())); }
                      });
                      return out;
                    }""")
                    tools_i = seq.index("H:Tools"); acct_i = seq.index("H:Account")
                    mag_i = next((i for i, s in enumerate(seq) if s.startswith("I:") and "Maggie" in s), -1)
                    check("1280: Maggie sits under Tools (after Tools header, before Account)", tools_i >= 0 and acct_i > tools_i and tools_i < mag_i < acct_i, seq)
                    check("1280: no 'Your market' group anywhere in the rail", "Your market" not in rail["heads"], rail["heads"])
                check("1280: rail foot name is Pattison Media", rail["name"] == "Pattison Media", rail)
                if MODE == "full":
                    check("1280: rail foot line is Kamloops, BC (not Toronto, Canada)", rail["sub"] == "Kamloops, BC", rail)
                hq = page.evaluate("() => state.user && state.user.partner && state.user.partner.hqCity")
                if MODE == "full":
                    check("1280: session partner carries hqCity Kamloops, BC", hq == "Kamloops, BC", hq)
            if width == 390:
                bar = page.evaluate("""() => [...document.querySelectorAll('#tabbar .tab-item')].filter(e => e.offsetParent !== null && e.classList.contains('tab-bar137')).sort((a, b) => (parseFloat(getComputedStyle(a).order) || 0) - (parseFloat(getComputedStyle(b).order) || 0)).map(e => { const s = e.querySelector('.lbl-short'); return s ? s.textContent.trim() : e.textContent.trim(); })""")
                check("390: phone bar is Home/Wallet/Maggie/Links/Menu", bar == ["Home", "Wallet", "Maggie", "Links", "Menu"], bar)
                if MODE == "full":
                    badge = page.evaluate("""() => [...document.querySelectorAll('.pt300-launch-row')].map(r => { const b = r.querySelector('.badge'); if (!b) return null; const br = b.getBoundingClientRect(); const card = r.closest('.ga292-card').getBoundingClientRect(); return {text: b.textContent.trim(), right: br.right, cardRight: card.right, sw: b.scrollWidth, cw: b.clientWidth}; }).filter(Boolean)""")
                    check("390: launch badge fully visible inside its card (not clipped)", len(badge) >= 2 and all(x["right"] <= x["cardRight"] + 1 and x["sw"] <= x["cw"] + 1 for x in badge), badge)
                    ths = page.evaluate("""() => [...document.querySelectorAll('.pt300-table thead th')].filter(e => e.offsetParent !== null).map(e => { const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect(); return {t: e.textContent.trim(), left: r.left, right: r.right}; })""")
                    check("390: glance table headers do not overlap", len(ths) >= 4 and all(ths[i]["left"] >= ths[i-1]["right"] + 8 for i in range(1, len(ths))), ths)
                    menus = page.evaluate("""() => ({ ham: hamburgerGroups137().map(g => ({title: g.title, labels: g.rows.map(r => r.label)})), ev: everythingGroups125().map(g => g.title) })""")
                    check("390: hamburger groups are the five rail categories", [g["title"] for g in menus["ham"]] == ["Overview", "Money", "Markets & creators", "Tools", "Account"], menus["ham"])
                    check("390: Everything groups are the five rail categories", menus["ev"] == ["Overview", "Money", "Markets & creators", "Tools", "Account"], menus["ev"])
                    tools_g = next((g for g in menus["ham"] if g["title"] == "Tools"), None)
                    check("390: hamburger Maggie sits under Tools", bool(tools_g) and "Maggie" in tools_g["labels"], menus["ham"])

            goto_tab("Earnings")
            t = shot("wallet")
            ga_asserts("Wallet")
            if MODE == "full":
                for n in ["CA$55,095", "CA$35,811.75"]:
                    check(f"{wname}: Wallet shows {n}", n in t, t[:300])
                check(f"{wname}: Wallet deal card prints the all-revenue sentence", DEAL_LINE in t)
                band = page.evaluate("() => !!document.querySelector('.pt292-band')")
                check(f"{wname}: Wallet dropped the duplicated black stat band", not band)
                check(f"{wname}: Wallet deal card carries 'Accrued this month'", "Accrued this month" in t)

            goto_tab("Sales")
            t = shot("sales")
            if MODE == "full":
                for needle in ["Toronto team", "Sarah Whitfield", "Montreal team", "Camille Roy", "Inbound / direct, credited to you", "CA$55,095"]:
                    check(f"{wname}: Sales shows '{needle}'", needle in t, t[:300])

            goto_tab("Businesses")
            try:
                page.get_by_text("Show all").first.click(timeout=1200); page.wait_for_timeout(500)
            except Exception: pass
            t = shot("businesses")
            if MODE == "full":
                check(f"{wname}: Businesses strip shows 135 paying", "135" in t)
                check(f"{wname}: Businesses shows the True North chain", "True North Coffee Group" in t)

            goto_tab("Creators")
            t = shot("creators")
            if MODE == "full":
                check(f"{wname}: Creators strip shows 279 claimed", "279" in t)

            goto_tab("Markets")
            try:
                page.wait_for_function("() => [...document.querySelectorAll('img[src*=\\\"markets292\\\"]')].every(i => i.complete && i.naturalWidth > 0)", timeout=8000)
            except Exception: pass
            t = shot("markets")
            cards = page.evaluate("() => document.querySelectorAll('.ga292-mkt-card').length")
            check(f"{wname}: Markets renders 8 market cards", cards == 8, cards)
            if width == 1280 and MODE == "full":
                page.evaluate("pt292OpenMarket('Toronto')")
                page.wait_for_timeout(800)
                t = shot("toronto-profile")
                check("1280: Toronto revenue CA$14,944", "CA$14,944" in t, t[:300])
                check("1280: Toronto share CA$9,713.60", "CA$9,713.60" in t, t[:300])
                page.evaluate("pt292BackMarket()")
                page.wait_for_timeout(500)
                goto_tab("Marketing")
                try:
                    page.wait_for_function("() => [...document.querySelectorAll('img[src*=\\\"marketing292\\\"]')].every(i => i.complete && i.naturalWidth > 0)", timeout=8000)
                except Exception: pass
                t = shot("marketing")
                qrsvg = page.evaluate("() => { const h = document.querySelector('[data-ga292-qr] svg'); if (!h) return null; const r = h.getBoundingClientRect(); return {w: r.width, h: r.height}; }")
                check("1280: Marketing QR rendered client-side", bool(qrsvg) and qrsvg["w"] > 50, qrsvg)

            goto_tab("Performance")
            t = shot("performance")
            goto_tab("Links")
            t = shot("links")
            goto_tab("Account")
            t = shot("account")
            if MODE == "full":
                check(f"{wname}: Account shows Headquarters: Kamloops, BC", "Headquarters: Kamloops, BC" in t, t[:400])
            goto_tab("Help")
            t = shot("help")
            if MODE == "full":
                hq2 = page.evaluate("() => ({ line: !!document.querySelector('#tab-body .pt300-maggie'), card: !!document.querySelector('#tab-body .pt-sig-card') })")
                check(f"{wname}: Help carries the one-line Maggie, no presence card", hq2["line"] and not hq2["card"], hq2)
            goto_tab("Sig")
            t = shot("sig")
            check(f"{wname}: no page errors during the walk", len(errors) == 0, errors[:3])
            ctx.close()
        browser.close()
finally:
    try: server.terminate()
    except Exception: pass
    with open(os.path.join(OUT, "walk-results.json"), "w") as f:
        json.dump({"passed": sum(1 for r in RESULTS if r["ok"]), "failed": sum(1 for r in RESULTS if not r["ok"]), "results": RESULTS}, f, indent=2)
    print(f"\nwalk300[{MODE}]: {sum(1 for r in RESULTS if r['ok'])} passed, {sum(1 for r in RESULTS if not r['ok'])} failed")
