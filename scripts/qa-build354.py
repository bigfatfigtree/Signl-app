#!/usr/bin/env python3
# Rendered QA for Build -354 (business signup flow changes).
# Drives the real app in Chromium against the local dev server
# seeded by qa-build354-seed.mjs (Nashville live + the gate
# account):
#   SIGNUP, both paths, desktop + 390px: no plan step anywhere,
#   no Instagram handle field and no draft block, category
#   multi-select (two cards on at once) with the Other free-text
#   field revealing, and the 5-second stranger copy (sign up
#   free, first campaign free, plan only after that).
#   REAL SIGNUPS land on the post-signup pages: local on the
#   active business home, national on the review page that says
#   plainly the profile was submitted to the Magpie team.
#   THE GATE MOMENT: the seeded planless business that already
#   used its free campaign tries another through the real API,
#   gets the plan-gate answer, and the plan picker sheet renders
#   with the founding ladder; picking Growth lands the plan and
#   the same creation then succeeds.
# Every shot gets a broken-image sweep (house rule) and the
# 390px walks get overflow checks. Screenshots land in
# ~/workspace/build-signup-flow-2026-12-12/qa/.
# The server must already be running on BASE with the seed DB.
import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8954"
OUT = os.path.expanduser("~/workspace/build-signup-flow-2026-12-12/qa")
os.makedirs(OUT, exist_ok=True)
results = []
dialogs = []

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

def open_signup(page):
    page.goto(BASE + "/?join=business", wait_until="domcontentloaded")
    page.wait_for_selector(".jb352", timeout=20000)
    page.wait_for_timeout(900)

def signup_dom_pins(page, label, national=False):
    dom = page.evaluate("""() => {
      const seg = document.querySelector('.jb352');
      const t = seg ? seg.innerText : '';
      return {
        text: t,
        planEls: document.querySelectorAll('#jb-plans, #jb-plan, .plan-card').length,
        igEls: document.querySelectorAll('#jb-ig-card, #jb-ig-handle, [id^="jb-ig-"]').length,
        catCards: document.querySelectorAll('[data-chipfor="jb-category"] .rchip').length,
      };
    }""")
    check(label + ": DOM has no plan picker", dom["planEls"] == 0, dom["planEls"])
    check(label + ": DOM has no Instagram handle field and no draft block", dom["igEls"] == 0 and "Draft my setup" not in dom["text"] and "Instagram handle" not in dom["text"], dom["igEls"])
    check(label + ": DOM has no Step 3", "Step 3" not in dom["text"])
    check(label + ": category grid carries the full 19-card set", dom["catCards"] == 19, dom["catCards"])
    if national:
        # Fix pass (review m1): the national path carries its own
        # stranger copy (custom Enterprise pricing, nothing
        # charged at signup, profile submitted for review), never
        # the local founding-plan story.
        check(label + ": stranger copy reads national: Enterprise pricing, nothing charged, submitted for review",
              "Custom Enterprise pricing" in dom["text"] and "nothing is charged at signup" in dom["text"] and "submitted to the Magpie team for review" in dom["text"] and "no plan to pick today" not in dom["text"], dom["text"][:200])
    else:
        check(label + ": stranger copy reads sign up free, first campaign free, plan only after",
              "Your first campaign is free." in dom["text"] and "no plan to pick today" in dom["text"], dom["text"][:200])
    return dom

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")

    # ---------- desktop: local path ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    open_signup(page)
    signup_dom_pins(page, "local desktop")
    # multi-select: two category cards on at once, then Other reveals its field
    page.click('[data-chipfor="jb-category"] .rchip[data-val="Fitness Studio"]')
    page.wait_for_timeout(300)
    on = page.evaluate("[...document.querySelectorAll('[data-chipfor=\"jb-category\"] .rchip.on')].map(b => b.getAttribute('data-val'))")
    check("local desktop: multi-select keeps two categories on at once", on == ["Restaurant", "Fitness Studio"], on)
    hidden = page.eval_on_selector("#jb-category", "el => el.value")
    check("local desktop: the hidden field carries the full list", hidden == '["Restaurant","Fitness Studio"]', hidden)
    check("local desktop: Other field hidden until Other is picked", not page.is_visible("#jb-category-other-wrap"))
    page.click('[data-chipfor="jb-category"] .rchip[data-val="Other"]')
    page.wait_for_timeout(300)
    check("local desktop: picking Other reveals the free-text field", page.is_visible("#jb-category-other-wrap"))
    page.fill("#jb-category-other", "Food truck")
    shot(page, "signup-local-desktop")

    # ---------- desktop: national path ----------
    page.click('.jb-card[data-val="national"]')
    page.wait_for_timeout(500)
    signup_dom_pins(page, "national desktop", national=True)
    check("national desktop: brand fields show and market hides",
          page.is_visible("#jb-national-fields") and not page.is_visible("#jb-market-field"))
    shot(page, "signup-national-desktop")
    ctx.close()

    # ---------- 390px: both paths ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    open_signup(page)
    signup_dom_pins(page, "local 390")
    shot(page, "signup-local-390")
    check("390 local: no horizontal overflow", overflow(page) <= 1, overflow(page))
    page.click('.jb-card[data-val="national"]')
    page.wait_for_timeout(500)
    shot(page, "signup-national-390")
    check("390 national: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- a real local signup (multi categories + Other) ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    open_signup(page)
    page.click('[data-chipfor="jb-category"] .rchip[data-val="Other"]')
    page.fill("#jb-category-other", "Food truck")
    page.fill("#jb-name", "QA Local Owner")
    page.fill("#jb-business", "QA Fixture Cafe")
    page.fill("#jb-email", "qalocal354@fixtures.dev")
    page.fill("#jb-password", "QaLocalPass!354")
    page.check("#jb-terms")
    page.click("#jb-submit")
    page.wait_for_selector("text=Hi, QA Fixture Cafe", timeout=20000)
    page.wait_for_timeout(800)
    txt = page.inner_text("body")
    check("post-signup (local): lands on the active business home", "Hi, QA Fixture Cafe" in txt)
    me = page.evaluate("async () => { const r = await fetch('/api/auth/me'); const d = await r.json(); return d.user.business; }")
    check("post-signup (local): account carries both categories, the Other text, no plan, entitlement available",
          me.get("categories") == ["Restaurant", "Other"] and me.get("categoryOther") == "Food truck"
          and me.get("plan") is None and (me.get("freeCampaignEntitlement") or {}).get("state") == "available", me)
    shot(page, "post-signup-local-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(400)
    shot(page, "post-signup-local-390")
    check("post-signup 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    ctx.close()

    # ---------- a real national signup ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    open_signup(page)
    page.click('.jb-card[data-val="national"]')
    page.wait_for_timeout(400)
    page.fill("#jb-brand", "QA Nat Fixture")
    page.fill("#jb-website", "https://qanat.example.com")
    page.fill("#jb-name", "QA Nat Owner")
    page.fill("#jb-business", "QA Nat Fixture LLC")
    page.fill("#jb-email", "qanat354@fixtures.dev")
    page.fill("#jb-password", "QaNatPass!354")
    page.check("#jb-terms")
    page.click("#jb-submit")
    page.wait_for_selector("#pending-home", timeout=20000)
    page.wait_for_timeout(800)
    txt = page.inner_text("body")
    check("post-signup (national): the landing states plainly the profile was submitted to the Magpie team",
          "Your profile was submitted to the Magpie team" in txt and "Application in review" in txt, txt[:300])
    shot(page, "post-signup-national-desktop")
    ctx.close()

    # ---------- the gate moment ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    r = page.evaluate("""async () => {
      const res = await fetch('/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'gate354@fixtures.dev', password: 'GatePass!354' }) });
      return { status: res.status };
    }""")
    assert r["status"] == 200, f"gate login failed: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2200)
    gated = page.evaluate("""async () => {
      const res = await fetch('/api/offers', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Gate second campaign', whatComped: 'Dinner for two', kind: 'comp', dollarCap: 85, covers: 2, spots: 1 }) });
      const d = await res.json().catch(() => ({}));
      return { status: res.status, code: d.code, plans: (d.plans || []).map(p => p.priceMonthly) };
    }""")
    check("gate moment: the second campaign meets the plan gate", gated["status"] == 403 and gated["code"] == "plan_choice_required", gated)
    check("gate moment: the gate answer carries the founding ladder", gated["plans"] == [199, 349, 699], gated)
    page.evaluate("openPlanChoice255()")
    page.wait_for_selector("#ffc-plan-sheet", timeout=8000)
    page.wait_for_timeout(400)
    sheet = page.inner_text("#ffc-plan-sheet")
    check("gate moment: the plan picker sheet renders with the founding ladder and terms",
          all(x in sheet for x in ["$199", "$349", "$699"]) and "founding pricing locks" in sheet.lower(), sheet[:300])
    shot(page, "gate-plan-picker-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(400)
    shot(page, "gate-plan-picker-390")
    check("gate 390: no horizontal overflow", overflow(page) <= 1, overflow(page))
    page.set_viewport_size({"width": 1440, "height": 1000})
    # pick Growth in the sheet, then the same creation succeeds
    page.evaluate("choosePlan255('growth')")
    page.wait_for_timeout(1500)
    after = page.evaluate("""async () => {
      const me = await (await fetch('/api/auth/me')).json();
      const res = await fetch('/api/offers', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Gate second campaign', whatComped: 'Dinner for two', kind: 'comp', dollarCap: 85, covers: 2, spots: 1 }) });
      return { plan: me.user.business.plan, price: me.user.business.planPriceMonthly, create: res.status };
    }""")
    check("gate moment: picking Growth lands the plan at $349 and creation then succeeds",
          after["plan"] == "growth" and after["price"] == 349 and after["create"] in (200, 201), after)
    ctx.close()

    browser.close()

fails = [n for n, ok in results if not ok]
print(f"\nqa-build354: {len(results) - len(fails)} passed, {len(fails)} failed")
if fails:
    print("FAILURES:\n - " + "\n - ".join(fails))
    sys.exit(1)
