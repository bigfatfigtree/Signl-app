import sys, os, json, datetime
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = os.environ.get("QA_BASE", "http://localhost:8951")
OUT = "/home/hatch/workspace/signl-app-build332/docs/build-332-proof"
os.makedirs(OUT, exist_ok=True)
results = []

def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if not cond else ""), flush=True)

def login(page, email):
    r = page.evaluate("""async (email) => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email, password:'BundleProof!332'})}); return {status:res.status} }""", email)
    print("login", email, r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(2500)

FUTURE = (datetime.date.today() + datetime.timedelta(days=7)).isoformat()

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")

    # ---------- (a) seller builds + activates a bundle, 390px ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, "seller@proof.test")
    try:
        page.wait_for_selector("#sb332-seller", timeout=15000)
        page.wait_for_selector("#sb332-creator", timeout=15000)
    except Exception as e:
        print("seller card never rendered", e, flush=True)
    card = page.locator("#sb332-seller").first
    txt = card.inner_text()
    check("(a) seller card: builder heading + creator with $300 rate", "Build a tour day" in txt and "Maya Reyes" in txt and "$300" in txt, txt[:400])
    check("(a) seller card: all three fixture businesses listed as stops", all(n in txt for n in ["Bella Notte", "Coastal Tacos", "Harbor Bakery"]), txt[:500])
    for bid in ["biz1-332", "biz2-332", "biz3-332"]:
        page.check(f'.sb332-biz-check[value="{bid}"]')
    page.fill("#sb332-date", FUTURE)
    page.wait_for_timeout(400)
    prev = page.inner_text("#sb332-preview")
    check("(a) preview: equal split adds up to the $300 rate", "$300" in prev and "Equal split" in prev, prev)
    page.click("text=Create bundle draft")
    page.wait_for_timeout(2500)
    txt = card.inner_text()
    check("(a) draft created with three $100 shares", txt.count("$100") >= 3 and "draft" in txt, txt[:600])
    shares = page.locator(".sb332-edit-share")
    check("(a) draft exposes one share input per stop", shares.count() == 3, str(shares.count()))
    shares.nth(0).fill("150"); shares.nth(1).fill("90"); shares.nth(2).fill("60")
    page.click("text=Save shares")
    page.wait_for_timeout(2500)
    txt = card.inner_text()
    check("(a) shares adjusted to 150/90/60", all(s in txt for s in ["$150", "$90", "$60"]), txt[:700])
    card.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    card.screenshot(path=f"{OUT}/seller-bundle-draft-390.png")
    page.click("text=Activate bundle")
    page.wait_for_timeout(3500)
    txt = card.inner_text()
    check("(a) after activation: status active", "active" in txt.lower(), txt[:700])
    check("(a) after activation: businesses pay $309, creator keeps $291, rate $300",
          "$309" in txt and "$291" in txt and "$300" in txt, txt[:700])
    ov = page.evaluate("() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
    check("(a) partner home at 390px: no horizontal overflow", not ov, "")
    card.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    card.screenshot(path=f"{OUT}/seller-bundle-active-390.png")
    print("shot (a) seller 390", flush=True)
    ctx.close()

    # ---------- (a-desktop) seller bundle at desktop ----------
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, "seller@proof.test")
    page.wait_for_selector("#sb332-seller", timeout=15000)
    page.wait_for_timeout(2000)
    card = page.locator("#sb332-seller").first
    txt = card.inner_text()
    check("(a-desktop) activated bundle listed with $309 / $291", "$309" in txt and "$291" in txt, txt[:500])
    card.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    card.screenshot(path=f"{OUT}/seller-bundle-active-desktop.png")
    print("shot (a) seller desktop", flush=True)
    ctx.close()

    # ---------- (b) the ONE business card, 390px + desktop ----------
    for label, vp, dsf in [("390", {"width": 390, "height": 844}, 3), ("desktop", {"width": 1280, "height": 800}, 1)]:
        ctx = browser.new_context(viewport=vp, device_scale_factor=dsf)
        page = ctx.new_page()
        page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
        login(page, "biz1-332@proof.test")
        try:
            page.wait_for_selector(".sb332-card", timeout=15000)
        except Exception as e:
            print("business card never rendered", e, flush=True)
        cards = page.locator(".sb332-card")
        check(f"(b-{label}) exactly ONE street bundle card on the business home", cards.count() == 1, str(cards.count()))
        txt = cards.first.inner_text()
        check(f"(b-{label}) card: big number is their total $154.50", "$154.50" in txt, txt[:400])
        check(f"(b-{label}) card: their share $150 named, creator + tour date named", "$150.00" in txt and "Maya Reyes" in txt and "street bundle" in txt.lower(), txt[:400])
        check(f"(b-{label}) card: no other business and no other share leaks", "Coastal Tacos" not in txt and "Harbor Bakery" not in txt and "$90" not in txt and "$60" not in txt, txt[:400])
        check(f"(b-{label}) card: report link placeholder line (post not live yet)", "report link lands here" in txt, txt[:400])
        ov = page.evaluate("() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
        check(f"(b-{label}) business home: no horizontal overflow", not ov, "")
        cards.first.scroll_into_view_if_needed(); page.wait_for_timeout(600)
        cards.first.screenshot(path=f"{OUT}/business-card-{label}.png")
        print(f"shot (b) business {label}", flush=True)
        ctx.close()

    # ---------- (c) the ONE creator itinerary card, 390px + desktop ----------
    for label, vp, dsf in [("390", {"width": 390, "height": 844}, 3), ("desktop", {"width": 1280, "height": 800}, 1)]:
        ctx = browser.new_context(viewport=vp, device_scale_factor=dsf)
        page = ctx.new_page()
        page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
        login(page, "maya@proof.test")
        page.evaluate("() => { go('dashboard', 'My Visits') }")
        page.wait_for_timeout(2500)
        try:
            page.wait_for_selector(".sb332-card", timeout=15000)
        except Exception as e:
            print("itinerary card never rendered", e, flush=True)
        cards = page.locator(".sb332-card")
        check(f"(c-{label}) exactly ONE itinerary card", cards.count() == 1, str(cards.count()))
        txt = cards.first.inner_text()
        check(f"(c-{label}) itinerary: big number is her $291 day pay (97% of $300)", "$291" in txt and "$300" in txt, txt[:500])
        order = [txt.find(n) for n in ["Bella Notte", "Coastal Tacos", "Harbor Bakery"]]
        check(f"(c-{label}) itinerary: three stops in tour order", all(i >= 0 for i in order) and order == sorted(order), txt[:600])
        check(f"(c-{label}) itinerary: per-stop shares 150/90/60 shown", all(s in txt for s in ["$150", "$90", "$60"]), txt[:600])
        cards.first.scroll_into_view_if_needed(); page.wait_for_timeout(600)
        cards.first.screenshot(path=f"{OUT}/creator-itinerary-{label}.png")
        print(f"shot (c) creator {label}", flush=True)
        ctx.close()

    browser.close()

fails = [r for r in results if not r["pass"]]
print(f"qa-build332: {len(results) - len(fails)} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
