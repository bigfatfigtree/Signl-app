#!/usr/bin/env python3
# Rendered QA for Build -434 (admin geo stats row + pinned top
# header on every shell).
# Drives the real app in Chromium against the local dev server
# seeded by scripts/qa-build434-seed.mjs:
#   - Admin home at 390px: the new Total cities / Total
#     countries row under the stat grid reads 5 / 3 from the
#     fixture population, the four existing cards are unchanged
#     (Creators signed up 7 on the same population), no broken
#     images, no horizontal overflow.
#   - EVERY role (admin, creator approved, creator pending,
#     business, manager, partner): scroll well down at phone
#     width and READ the header: the role's header element
#     (#toprow for admin, #topbar2 for the v3 shells) must sit
#     at the very top of the viewport, fully rendered, with the
#     bottom bar still present; the hamburger must still open
#     its menu while scrolled (admin + creator exercised).
#   - Admin again at desktop width, scrolled.
# Screenshots land in docs/qa-434/.
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:9245"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs", "qa-434")
os.makedirs(OUT, exist_ok=True)
PW = "GeoProof!434"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:240]) if (extra and not cond) else ""))

def broken_imgs(page):
    return page.evaluate("""() => [...document.images]
      .filter(i => !(i.complete && i.naturalWidth > 0))
      .map(i => i.getAttribute('src'))""")

def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

def dismiss_popups(page):
    for label in ["Got it", "Close", "Skip", "Not now", "Dismiss"]:
        try:
            btn = page.get_by_role("button", name=label).first
            if btn.is_visible(timeout=400):
                btn.click()
                page.wait_for_timeout(300)
        except Exception:
            pass

def login(page, email):
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    r = page.evaluate("""async (email) => {
      const res = await fetch('/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'GeoProof!434' }) });
      return { status: res.status };
    }""", email)
    assert r["status"] == 200, f"login failed for {email}: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2200)
    dismiss_popups(page)

def header_probe(page, selector):
    return page.evaluate("""(sel) => {
      const el = document.querySelector(sel);
      if (!el) return { found: false };
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { found: true, top: r.top, bottom: r.bottom, height: r.height,
               position: cs.position, display: cs.display,
               text: (el.innerText || '').slice(0, 80),
               imgs: [...el.querySelectorAll('img')].map(i => i.getAttribute('src')) };
    }""", selector)

def scroll_down(page, px=1600):
    page.evaluate("(px) => window.scrollTo(0, px)", px)
    page.wait_for_timeout(500)
    return page.evaluate("() => window.scrollY")

ROLES = [
    ("admin",    "admin@b434.dev",   "#toprow"),
    ("creator",  "nash@b434.dev",    "#topbar2"),
    ("creator-pending", "pend@b434.dev", "#topbar2"),
    ("business", "biz@b434.dev",     "#topbar2"),
    ("manager",  "mgr@b434.dev",     "#topbar2"),
    ("partner",  "partner@b434.dev", "#topbar2"),
]

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = ctx.new_page()

    for role, email, sel in ROLES:
        login(page, email)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(400)
        rest = header_probe(page, sel)
        check(f"{role}: header present at rest", rest.get("found") and rest.get("display") != "none", rest)
        y = scroll_down(page)
        shot = os.path.join(OUT, f"header-{role}-scrolled.png")
        page.screenshot(path=shot)
        sc = header_probe(page, sel)
        check(f"{role}: header pinned after scroll (scrollY={int(y)})",
              sc.get("found") and abs(sc.get("top", 999)) <= 1.5 and sc.get("bottom", 0) > 10,
              {"scrollY": y, **sc})
        if role == "admin":
            # The geo row + the unchanged grid, from the summary.
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(600)
            geo = page.evaluate("""() => {
              const g = (k) => { const e = document.querySelector(`[data-ah434="${k}"]`); return e ? e.textContent.trim() : null; };
              const su = document.querySelector('[data-ah288="signedUp"]');
              return { cities: g('totalCities'), countries: g('totalCountries'),
                       signedUp: su ? su.textContent.trim() : null };
            }""")
            check("admin: geo row cities = 5", geo["cities"] == "5", geo)
            check("admin: geo row countries = 3", geo["countries"] == "3", geo)
            check("admin: creators card unchanged (7)", geo["signedUp"] == "7", geo)
            page.screenshot(path=os.path.join(OUT, "admin-home-geo-row.png"))
            # Hamburger while scrolled: click via evaluate (a
            # Playwright click would scroll the header back into
            # view first, defeating the test); any of the three
            # menu surfaces counts as open.
            scroll_down(page)
            page.evaluate("() => document.querySelector('.tr-ev125').click()")
            page.wait_for_timeout(700)
            opened = page.evaluate("""() => ['everything-panel125', 'hamburger137', 'bd-drawer168']
              .some((id) => { const e = document.getElementById(id);
                if (!e) return false; const r = e.getBoundingClientRect();
                return r.width > 0 && r.height > 0; })""")
            check("admin: hamburger opens menu while scrolled", opened)
            page.screenshot(path=os.path.join(OUT, "admin-scrolled-menu-open.png"))
            page.keyboard.press("Escape")
        if role == "creator":
            scroll_down(page)
            page.evaluate("() => document.querySelector('.tb2-burger137').click()")
            page.wait_for_timeout(700)
            opened = page.evaluate("""() => ['everything-panel125', 'hamburger137', 'bd-drawer168']
              .some((id) => { const e = document.getElementById(id);
                if (!e) return false; const r = e.getBoundingClientRect();
                return r.width > 0 && r.height > 0; })""")
            check("creator: hamburger opens menu while scrolled", opened)
            page.screenshot(path=os.path.join(OUT, "creator-scrolled-menu-open.png"))
            page.keyboard.press("Escape")
        bi = broken_imgs(page)
        check(f"{role}: no broken images", bi == [], bi)
        ov = overflow(page)
        check(f"{role}: no horizontal overflow", ov <= 0, ov)

    # Admin Stats Map tab, BOTH modes (Build -434 req 4). Its
    # own context: Leaflet + Esri tiles load through the local
    # relay (the only working egress chain for Chromium here),
    # localhost bypasses it.
    ctxm = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True,
                               proxy={"server": "http://127.0.0.1:8899", "bypass": "127.0.0.1,localhost"},
                               ignore_https_errors=True)
    mpage = ctxm.new_page()
    login(mpage, "admin@b434.dev")
    mpage.evaluate("() => go('dashboard', 'Stats')")
    mpage.wait_for_timeout(2500)
    mpage.evaluate("""() => { const b = [...document.querySelectorAll('#tab-body button')]
      .find((x) => x.textContent.trim() === 'Map'); if (b) b.click(); }""")
    try:
        mpage.wait_for_selector("#ast-map table", timeout=30000)
    except Exception:
        pass
    try:
        mpage.wait_for_selector(".cm364-pin", timeout=30000)
    except Exception:
        pass
    mpage.wait_for_timeout(1500)
    first_city = mpage.evaluate("""() => { const c = document.querySelector('#ast-map table tr:nth-child(2) td:nth-child(2)');
      return c ? c.textContent.trim() : null; }""")
    check("map creators mode: Nashville ranks first (2 creators)", first_city == "Nashville", first_city)
    mpage.screenshot(path=os.path.join(OUT, "map-creators-mode.png"))
    mpage.evaluate("""() => { const b = [...document.querySelectorAll('.cm434-segbtn')]
      .find((x) => x.textContent.trim() === 'Total followers'); if (b) b.click(); }""")
    mpage.wait_for_timeout(1800)
    fol = mpage.evaluate("""() => {
      const c = document.querySelector('#ast-map table tr:nth-child(2) td:nth-child(2)');
      const band = document.querySelector('#ast-map .stat-band');
      const h = [...document.querySelectorAll('#ast-map h3')].map((x) => x.textContent.trim());
      return { first: c ? c.textContent.trim() : null,
               bandText: band ? band.textContent : '',
               heads: h };
    }""")
    check("map followers mode: London ranks first (9,000 followers, 1 creator)", fol["first"] == "London", fol)
    check("map followers mode: headline band leads with Total followers", "Total followers" in fol["bandText"], fol["bandText"][:120])
    check("map followers mode: list head switches", any("ranked by followers" in h for h in fol["heads"]), fol["heads"])
    mpage.screenshot(path=os.path.join(OUT, "map-followers-mode.png"))
    mbi = broken_imgs(mpage)
    check("map: no broken images", mbi == [], mbi)
    ctxm.close()

    # Desktop admin, scrolled.
    ctx2 = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=2)
    dpage = ctx2.new_page()
    login(dpage, "admin@b434.dev")
    dpage.evaluate("window.scrollTo(0, 0)")
    dpage.wait_for_timeout(400)
    y = scroll_down(dpage, 1200)
    dsc = header_probe(dpage, "#toprow")
    check(f"admin-desktop: header pinned after scroll (scrollY={int(y)})",
          dsc.get("found") and abs(dsc.get("top", 999)) <= 1.5 and dsc.get("bottom", 0) > 10,
          {"scrollY": y, **dsc})
    dpage.screenshot(path=os.path.join(OUT, "admin-desktop-scrolled.png"))
    ctx2.close()
    ctx.close()
    browser.close()

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
if failed:
    print("FAILED:", "; ".join(failed))
    sys.exit(1)
