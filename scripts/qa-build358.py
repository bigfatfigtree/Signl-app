#!/usr/bin/env python3
# Rendered QA for Build -358 (business signup sections).
# BEFORE renders come from a pristine origin/main worktree
# (/tmp/pristine358, stamp -357) and AFTER renders from this
# tree, both against local dev servers the script boots itself.
# Walks, at desktop and 390px, for BOTH scopes:
#   step 1 and step 2 section renders (element shots + full page)
#   category exercise: nothing selected at first, two selected
#     (incl. Restaurant), Restaurant deselected and proven plain
#     again (computed style identical to a never-touched chip)
#   website field: not type=url, a real national signup typing
#     the bare domain tropicaloasis.com, and the stored record
#     read back through /api/auth/me as https://tropicaloasis.com
#   national pricing band: visible, ink gradient, exact words
# Every shot gets a broken-image sweep (house rule); 390px walks
# get overflow checks. Screenshots land in
# ~/workspace/build-signup-sections-2026-12-13/qa/.
import sys, os, subprocess, time, json, urllib.request
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

OUT = os.path.expanduser("~/workspace/build-signup-sections-2026-12-13/qa")
os.makedirs(OUT, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRISTINE = "/tmp/pristine358"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:240]) if (extra and not cond) else ""))

def boot(cwd, port, tag):
    db = f"/tmp/qa358-{tag}.json"
    if os.path.exists(db): os.remove(db)
    env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": db, "SIGNL_MAIL_STUB": "1",
           "APP_URL": f"http://127.0.0.1:{port}", "ADMIN_EMAIL": "admin@b358.dev", "ADMIN_PASSWORD": "qa-admin-pass-358"}
    for k in ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "RESEND_API_KEY", "STRIPE_SECRET_KEY"]:
        env.pop(k, None)
    proc = subprocess.Popen(["node", "scripts/dev-server.mjs", str(port)], cwd=cwd, env=env,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/bootstrap", timeout=2) as r:
                if r.status == 200: return proc
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"server on {port} never came up")

def broken_imgs(page):
    return page.evaluate("""() => [...document.images]
      .filter(i => !(i.complete && i.naturalWidth > 0))
      .map(i => i.getAttribute('src'))""")

def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

def shot(page, name, mobile=False):
    page.screenshot(path=os.path.join(OUT, name + ".png"), full_page=True)
    bad = broken_imgs(page)
    check(name + ": no broken images", len(bad) == 0, bad)
    if mobile:
        ov = overflow(page)
        check(name + ": no 390px horizontal overflow", ov <= 0, ov)

def open_signup(page, base):
    page.goto(base + "/?join=business", wait_until="domcontentloaded")
    page.wait_for_selector(".jb352", timeout=20000)
    page.wait_for_timeout(900)

def section_shot(page, name, idx):
    el = page.evaluate_handle(f"""() => document.querySelectorAll('.jb352 .fgroup')[{idx}]""")
    el.as_element().scroll_into_view_if_needed()
    page.wait_for_timeout(350)
    el.as_element().screenshot(path=os.path.join(OUT, name + ".png"))
    bad = broken_imgs(page)
    check(name + ": no broken images", len(bad) == 0, bad)

def set_scope(page, national):
    if national:
        page.click('[data-chipfor="jb-scope"] [data-val="national"]')
        page.wait_for_timeout(500)

servers = []
try:
    servers.append(boot(PRISTINE, 8957, "before"))
    servers.append(boot(ROOT, 8958, "after"))
    BEFORE = "http://127.0.0.1:8957"
    AFTER = "http://127.0.0.1:8958"

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")

        for tag, base in [("before", BEFORE), ("after", AFTER)]:
            for vname, vp, mobile in [("desktop", {"width": 1440, "height": 1000}, False),
                                      ("390", {"width": 390, "height": 844}, True)]:
                for scope, national in [("local", False), ("national", True)]:
                    ctx = browser.new_context(viewport=vp)
                    page = ctx.new_page()
                    open_signup(page, base)
                    set_scope(page, national)
                    section_shot(page, f"{tag}-{scope}-step1-{vname}", 0)
                    section_shot(page, f"{tag}-{scope}-step2-{vname}", 1)
                    shot(page, f"{tag}-{scope}-full-{vname}", mobile)
                    if tag == "after" and national:
                        band = page.evaluate("""() => {
                          const b = document.querySelector('.jb-pricing-band');
                          if (!b) return null;
                          const cs = getComputedStyle(b);
                          return { text: b.innerText, bg: cs.backgroundImage, color: cs.color, visible: b.offsetParent !== null };
                        }""")
                        check(f"after national {vname}: pricing band visible with ink gradient and exact words",
                              band and band["visible"] and "1E4A41" not in band["bg"] and "linear-gradient" in band["bg"]
                              and "National pricing is custom Enterprise pricing, set with the Magpie team. Nothing is charged at signup, and there is no checkout." in band["text"],
                              band)
                    ctx.close()

        # ---------- category exercise (after, desktop, local) ----------
        ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
        page = ctx.new_page()
        open_signup(page, AFTER)
        on0 = page.evaluate("""() => [...document.querySelectorAll('[data-chipfor="jb-category"] .rchip.on')].map(b => b.getAttribute('data-val'))""")
        check("category: NOTHING selected on first render", on0 == [], on0)
        page.evaluate("""() => document.querySelector('[data-chipfor="jb-category"]').scrollIntoView({block:'center'})""")
        page.wait_for_timeout(400)
        shot(page, "after-category-none-selected-desktop")
        page.click('[data-chipfor="jb-category"] [data-val="Restaurant"]')
        page.click('[data-chipfor="jb-category"] [data-val="Retail"]')
        page.wait_for_timeout(300)
        on2 = page.evaluate("""() => [...document.querySelectorAll('[data-chipfor="jb-category"] .rchip.on')].map(b => b.getAttribute('data-val'))""")
        check("category: two selected incl. Restaurant", on2 == ["Restaurant", "Retail"], on2)
        hidden = page.evaluate("""() => document.getElementById('jb-category').value""")
        check("category: hidden field carries both picks", json.loads(hidden) == ["Restaurant", "Retail"], hidden)
        shot(page, "after-category-two-selected-desktop")
        page.click('[data-chipfor="jb-category"] [data-val="Restaurant"]')
        page.wait_for_timeout(300)
        plain = page.evaluate("""() => {
          const pick = (v) => { const b = document.querySelector(`[data-chipfor="jb-category"] [data-val="${v}"]`);
            const cs = getComputedStyle(b); return { on: b.classList.contains('on'), bg: cs.backgroundImage + '|' + cs.backgroundColor, border: cs.borderColor, shadow: cs.boxShadow }; };
          return { rest: pick('Restaurant'), fresh: pick('Bar') };
        }""")
        check("category: deselected Restaurant is back to the identical plain state as a never-touched chip",
              not plain["rest"]["on"] and plain["rest"]["bg"] == plain["fresh"]["bg"] and plain["rest"]["border"] == plain["fresh"]["border"] and plain["rest"]["shadow"] == plain["fresh"]["shadow"],
              plain)
        shot(page, "after-category-restaurant-deselected-desktop")
        ctx.close()

        # ---------- website field + real national signup (after, 390) ----------
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        open_signup(page, AFTER)
        set_scope(page, True)
        wtype = page.get_attribute("#jb-website", "type")
        check("website: input is not type=url", wtype != "url", wtype)
        page.fill("#jb-brand", "Tropical Oasis")
        page.fill("#jb-website", "tropicaloasis.com")
        page.fill("#jb-name", "QA Owner")
        page.fill("#jb-business", "Tropical Oasis QA")
        page.fill("#jb-email", "qa358@fixtures.dev")
        page.fill("#jb-password", "QaPass!358x")
        page.check("#jb-terms")
        page.evaluate("""() => document.getElementById('jb-website').scrollIntoView({block:'center'})""")
        page.wait_for_timeout(400)
        shot(page, "after-national-website-filled-390", mobile=True)
        page.click("#jb-submit")
        page.wait_for_timeout(3500)
        me = page.evaluate("""async () => { const r = await fetch('/api/auth/me'); const j = await r.json(); return (j.user && j.user.business) || {}; }""")
        check("website: stored record reads back https://tropicaloasis.com", me.get("website") == "https://tropicaloasis.com", me.get("website"))
        check("website: the national signup landed (scope national)", me.get("scope") == "national", me.get("scope"))
        shot(page, "after-national-signup-landed-390", mobile=True)
        ctx.close()
        browser.close()
finally:
    for s in servers: s.terminate()

passed = sum(1 for _, ok in results if ok)
print(f"\nqa-build358: {passed} passed, {len(results) - passed} failed")
if passed != len(results):
    print("FAILURES:\n - " + "\n - ".join(n for n, ok in results if not ok))
    sys.exit(1)
