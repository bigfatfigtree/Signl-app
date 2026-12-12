#!/usr/bin/env python3
# Rendered QA for Build -352 (business signup, premium pass).
# Drives the real public signup flow in Chromium against the
# local dev server: the local one-market path and the National
# path, at desktop and 390px, with content assertions (no black
# header, no pill clusters, selected states light), a broken
# image sweep on every shot (house rule), overflow checks, and
# two REAL signups (one per path) landing on the post-signup
# page, which is captured too.
# Screenshots land in ~/workspace/build-signup-premium-2026-12-12/qa/.
# The server must already be running on BASE with a writable DB.
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8954"
OUT = os.path.expanduser("~/workspace/build-signup-premium-2026-12-12/qa")
os.makedirs(OUT, exist_ok=True)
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

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name + ".png"), full_page=True)
    bad = broken_imgs(page)
    check(name + ": no broken images", len(bad) == 0, bad)

def bg_of(page, sel):
    return page.evaluate(f"""() => {{ const el = document.querySelector('{sel}');
      if (!el) return null; const cs = getComputedStyle(el);
      return {{ bg: cs.backgroundColor, color: cs.color, radius: cs.borderRadius }}; }}""")

def open_signup(page):
    page.goto(BASE + "/?join=business", wait_until="domcontentloaded")
    page.wait_for_selector(".jb352", timeout=20000)
    page.wait_for_timeout(900)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")

    # ---------- desktop: local path, default state ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    open_signup(page)
    txt = page.inner_text(".jb352")
    check("head: headline present, light opening", "For Businesses: create your account" in txt)
    check("head: no black slab (jb-head background is transparent/light)", (bg_of(page, ".jb-head") or {}).get("bg") in ("rgba(0, 0, 0, 0)", "transparent"), bg_of(page, ".jb-head"))
    check("head: highlight cards carry Free / $0 / 2 min", all(x in txt for x in ["Free", "$0", "2 min"]))
    check("head: first campaign free with the clarifier", "Your first campaign is free." in txt and "You still pay or comp your creator as normal, we just take nothing." in txt)
    low = txt.lower()
    check("steps: three stepped sections read in order", low.index("step 1") < low.index("step 2") < low.index("step 3"))
    scope_on = bg_of(page, ".jb-card.on")
    check("scope: One market card selected and NOT black", scope_on and scope_on["bg"] != "rgb(0, 0, 0)" and "11, 13, 12" not in scope_on["bg"], scope_on)
    cat_on = bg_of(page, '[data-chipfor="jb-category"] .rchip.on')
    check("category: selected card is not a black pill", cat_on and "11, 13, 12" not in cat_on["bg"] and cat_on["radius"] != "999px", cat_on)
    plan_on = bg_of(page, ".plan-card.selected")
    check("plan: selected plan card is not black", plan_on and "11, 13, 12" not in plan_on["bg"], plan_on)
    check("maggie fast-setup block present with both choices", "Draft my setup" in txt and "Start blank instead" in txt)
    check("copy trim: the old walls of helper text are gone", "National means multi-market: it is for brands whose products ship" not in txt and "How this works: one short form" not in txt)
    shot(page, "signup-local-desktop")

    # pick a different category + register system, then a plan
    page.click('[data-chipfor="jb-category"] .rchip[data-val="Fitness Studio"]')
    page.click('[data-chipfor="jb-pos"] .rchip[data-val="square"]')
    page.evaluate("document.querySelectorAll('.plan-card')[1].click()")
    page.wait_for_timeout(400)
    check("category pick lands in the hidden field", page.eval_on_selector("#jb-category", "el => el.value") == "Fitness Studio")
    check("register pick lands in the hidden field", page.eval_on_selector("#jb-pos", "el => el.value") == "square")
    check("plan pick lands in the hidden field", page.eval_on_selector("#jb-plan", "el => el.value") != "")
    shot(page, "signup-local-selected-desktop")

    # ---------- desktop: National path ----------
    page.click('.jb-card[data-val="national"]')
    page.wait_for_timeout(500)
    txt = page.inner_text(".jb352")
    check("national: headline swaps to the founding list", "join the founding list" in txt)
    check("national: brand + website fields show, plans + market hide",
          page.is_visible("#jb-national-fields") and not page.is_visible("#jb-plans") and not page.is_visible("#jb-market-field"))
    check("national: custom Enterprise pricing, nothing charged, no checkout",
          "custom Enterprise pricing, set with the Magpie team" in txt and "Nothing is charged at signup" in txt and "no checkout" in txt)
    check("national: submit reads Join founding list", page.inner_text("#jb-submit") == "Join founding list")
    shot(page, "signup-national-desktop")
    page.click('.jb-card[data-val="market"]')
    page.wait_for_timeout(400)
    check("back to local: plans and market return", page.is_visible("#jb-plans") and page.is_visible("#jb-market-field"))
    ctx.close()

    # ---------- 390px: both paths ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    open_signup(page)
    shot(page, "signup-local-390")
    check("390 local: no horizontal overflow", overflow(page) <= 1, overflow(page))
    page.click('.jb-card[data-val="national"]')
    page.wait_for_timeout(500)
    shot(page, "signup-national-390")
    check("390 national: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- a real local signup lands on the post-signup page ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    open_signup(page)
    page.fill("#jb-name", "QA Local Owner")
    page.fill("#jb-business", "QA Fixture Cafe")
    page.fill("#jb-email", "qalocal352@fixtures.dev")
    page.fill("#jb-password", "QaLocalPass!352")
    page.check("#jb-terms")
    page.click("#jb-submit")
    page.wait_for_selector("text=Hi, QA Fixture Cafe", timeout=20000)
    page.wait_for_timeout(800)
    txt = page.inner_text("body")
    check("post-signup (local): lands straight on the active business home, no black header slab", "Hi, QA Fixture Cafe" in txt and "Let's get your first campaign live" in txt and page.query_selector(".form-head") is None)
    shot(page, "post-signup-local-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(400)
    shot(page, "post-signup-local-390")
    check("post-signup 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- a real national signup lands on its post-signup page ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    open_signup(page)
    page.click('.jb-card[data-val="national"]')
    page.wait_for_timeout(400)
    page.fill("#jb-brand", "QA Nat Fixture")
    page.fill("#jb-website", "https://qanat.example.com")
    page.fill("#jb-name", "QA Nat Owner")
    page.fill("#jb-business", "QA Nat Fixture LLC")
    page.fill("#jb-email", "qanat352@fixtures.dev")
    page.fill("#jb-password", "QaNatPass!352")
    page.check("#jb-terms")
    page.click("#jb-submit")
    page.wait_for_selector("#pending-home", timeout=20000)
    page.wait_for_timeout(800)
    txt = page.inner_text("body")
    check("post-signup (national): welcome page lands with national framing", "Welcome to Magpie" in txt and "National account" in txt)
    shot(page, "post-signup-national-desktop")
    ctx.close()

    browser.close()

fails = [n for n, ok in results if not ok]
print(f"\nqa-build352: {len(results) - len(fails)} passed, {len(fails)} failed")
if fails:
    print("FAILURES:\n - " + "\n - ".join(fails))
    sys.exit(1)
