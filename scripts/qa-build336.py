import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8951"
OUT = "/home/hatch/workspace/signl-app-build336/docs/build-336-proof"
os.makedirs(OUT, exist_ok=True)
results = []

def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if not cond else ""), flush=True)

def hide_fixed(page):
    page.evaluate("""() => { document.querySelectorAll('body *').forEach((n) => { if (['fixed','sticky'].includes(getComputedStyle(n).position)) { n.dataset.qaHidden = '1'; n.style.display = 'none'; } }); }""")

def show_fixed(page):
    page.evaluate("""() => { document.querySelectorAll('[data-qa-hidden]').forEach((n) => { n.style.display = ''; delete n.dataset.qaHidden; }); }""")

def login(page, email, password):
    r = page.evaluate("""async ([email, password]) => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email, password})}); return {status:res.status} }""", [email, password])
    print("login", email, r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(2000)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")

    # ---------- (a) partner portal radar, 390px ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, "partner@proof.test", "RadarProof!336")
    page.evaluate("""() => { go('dashboard', 'Markets') }""")
    page.wait_for_timeout(2500)
    try:
        page.wait_for_selector("#pt-radar .radar336-card", timeout=12000)
    except Exception as e:
        print("partner radar cards never rendered", e, flush=True)
    host = page.locator("#pt-radar")
    txt = host.inner_text()
    cards = page.locator("#pt-radar .radar336-card").all_inner_texts()
    check("(a) partner radar: Nashville section heads 'Heating up in Nashville'", "Heating up in Nashville" in txt, txt[:400])
    check("(a) partner radar: exactly 3 cards, ranked Bee, Nova, Gal",
          len(cards) == 3 and "Bee Busy" in cards[0] and "Nova New" in cards[1] and "Gal Grow" in cards[2], str(cards)[:500])
    check("(a) Bee card: reason is the fixture truth, 3 campaigns in the last 30 days",
          len(cards) == 3 and "3 campaigns in the last 30 days" in cards[0], cards[0] if cards else "")
    check("(a) Bee card: big number is her real local audience, 10k",
          len(cards) == 3 and "10k" in cards[0] and "local followers" in cards[0], cards[0] if cards else "")
    check("(a) Nova card: new signup reason with 12.3K local followers, big number 12.3k",
          len(cards) == 3 and "New in the last 30 days" in cards[1] and "12.3k local followers" in cards[1] and "12.3k" in cards[1], cards[1] if len(cards) > 1 else "")
    check("(a) Gal card: growth reason matches the snapshot math, up 18% in 30 days, big number 11.8k",
          len(cards) == 3 and "Local audience up 18% in 30 days" in cards[2] and "11.8k" in cards[2], cards[2] if len(cards) > 2 else "")
    check("(a) partner radar: Virginia Beach shows the honest thin state",
          "Heating up in Virginia Beach" in txt and "Not enough activity yet" in txt, txt[-500:])
    check("(a) partner radar: Quinn Quiet appears nowhere (no padding)",
          "Quinn" not in txt and "quietquinn" not in txt, txt[:300])
    ov = page.evaluate("""() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1""")
    check("(a) partner Markets at 390px: no horizontal overflow", not ov, "")
    imgs = page.evaluate("""() => [...document.querySelectorAll('img')].filter(i=>!(i.complete&&i.naturalWidth>0)).length""")
    check("(a) partner Markets at 390px: no broken images", imgs == 0, str(imgs))
    host.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    hide_fixed(page)
    host.screenshot(path=f"{OUT}/partner-radar-390.png")
    show_fixed(page)
    print("shot (a) 390", flush=True)
    ctx.close()

    # ---------- (b) partner portal radar, desktop ----------
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    login(page, "partner@proof.test", "RadarProof!336")
    page.evaluate("""() => { go('dashboard', 'Markets') }""")
    page.wait_for_timeout(2500)
    page.wait_for_selector("#pt-radar .radar336-card", timeout=12000)
    host = page.locator("#pt-radar")
    host.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    host.screenshot(path=f"{OUT}/partner-radar-desktop.png")
    print("shot (b) desktop", flush=True)
    ctx.close()

    # ---------- (c) admin Biz Dev view radar, desktop + 390 ----------
    for label, vp, suffix in [("desktop", {"width": 1280, "height": 800}, "desktop"), ("390", {"width": 390, "height": 844}, "390")]:
        ctx = browser.new_context(viewport=vp, device_scale_factor=3 if label == "390" else 1)
        page = ctx.new_page()
        page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
        login(page, "jeff@joinsignl.com", "RadarAdmin!336")
        page.evaluate("""() => { go('dashboard', 'Biz Dev') }""")
        page.wait_for_timeout(3000)
        try:
            page.wait_for_selector("text=Rising local radar", timeout=12000)
        except Exception as e:
            print("admin radar panel never rendered", e, flush=True)
        panel = page.locator(".panel", has_text="Rising local radar").first
        ptxt = panel.inner_text()
        check(f"(c-{label}) admin radar: Nashville cards carry the same fixture reasons",
              "3 campaigns in the last 30 days" in ptxt and "Local audience up 18% in 30 days" in ptxt and "12.3k" in ptxt, ptxt[:600])
        check(f"(c-{label}) admin radar: Virginia Beach reads 'not enough activity yet'",
              "Virginia Beach" in ptxt and "not enough activity yet" in ptxt, ptxt[-400:])
        check(f"(c-{label}) admin radar: no Quinn, no padding", "Quinn" not in ptxt, ptxt[:300])
        panel.scroll_into_view_if_needed(); page.wait_for_timeout(600)
        hide_fixed(page)
        panel.screenshot(path=f"{OUT}/admin-bizdev-radar-{suffix}.png")
        show_fixed(page)
        print(f"shot (c) {label}", flush=True)
        ctx.close()

    browser.close()

fails = [r for r in results if not r["pass"]]
print(f"qa-build336: {len(results) - len(fails)} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
