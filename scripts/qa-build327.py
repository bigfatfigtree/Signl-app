import sys, json, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8951"
OUT = "/home/hatch/workspace/signl-app-build326/docs/build-327-proof"
os.makedirs(OUT, exist_ok=True)
results = []

def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:300]) if not cond else ""), flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    r = page.evaluate("""async () => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email:'maya@proof.test',password:'AudProof!327'})}); return {status:res.status} }""")
    print("login", r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(2000)
    page.evaluate("""() => { go('dashboard', 'Profile') }""")
    page.wait_for_timeout(2000)
    try:
        page.wait_for_selector("text=We read your audience screenshot", timeout=12000)
    except Exception as e:
        print("confirm card never rendered", e, flush=True)
    panel = page.locator(".aud-shot-panel").first
    txt = panel.inner_text()
    check("confirm card: read cities prefilled (Virginia Beach 41.2, Nashville 6.8)",
          page.input_value("#aud-city-0") == "Virginia Beach" and page.input_value("#aud-pct-0") == "41.2"
          and page.input_value("#aud-city-3") == "Nashville" and page.input_value("#aud-pct-3") == "6.8",
          txt[:400])
    check("confirm card: follower count from the screenshot rides along",
          page.input_value("#aud-followers") == "12480", "")
    ov = page.evaluate("""() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1""")
    check("profile at 390px: no horizontal overflow", not ov, "")
    panel.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    page.evaluate("""() => { document.querySelectorAll('body *').forEach((n) => { if (['fixed','sticky'].includes(getComputedStyle(n).position)) { n.dataset.qaHidden = '1'; n.style.display = 'none'; } }); }""")
    panel.screenshot(path=f"{OUT}/creator-confirm-card.png")
    page.evaluate("""() => { document.querySelectorAll('[data-qa-hidden]').forEach((n) => { n.style.display = ''; delete n.dataset.qaHidden; }); }""")
    print("shot creator-confirm-card", flush=True)

    # Correct Norfolk 22.6 -> 20.0 and confirm through the real UI.
    page.fill("#aud-pct-1", "20")
    page.click("text=These numbers count")
    page.wait_for_timeout(2500)
    panel = page.locator(".aud-shot-panel").first
    txt = panel.inner_text()
    check("after confirm: big local number is the corrected 75.6%",
          "75.6%" in txt, txt[:400])
    check("after confirm: source badge reads Instagram screenshot",
          "Instagram screenshot" in txt, txt[:400])
    check("after confirm: market lines landed (Nashville 6.8%, everywhere else 14.5%)",
          "Nashville" in txt and "6.8%" in txt and "14.5%" in txt, txt[:500])
    panel.scroll_into_view_if_needed(); page.wait_for_timeout(600)
    page.evaluate("""() => { document.querySelectorAll('body *').forEach((n) => { if (['fixed','sticky'].includes(getComputedStyle(n).position)) { n.dataset.qaHidden = '1'; n.style.display = 'none'; } }); }""")
    panel.screenshot(path=f"{OUT}/creator-breakdown-landed.png")
    page.evaluate("""() => { document.querySelectorAll('[data-qa-hidden]').forEach((n) => { n.style.display = ''; delete n.dataset.qaHidden; }); }""")
    print("shot creator-breakdown-landed", flush=True)

    # The business-facing public profile, anonymous (no session):
    # the server-rendered page a business actually lands on.
    ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx2.new_page()
    page.goto(BASE + "/c/mayabites757", wait_until="domcontentloaded"); page.wait_for_timeout(1500)
    body = page.inner_text("body")
    check("public profile: 75.6% local is the number businesses see",
          "75.6%" in body, body[:600])
    check("public profile: breakdown sentence names the Instagram audience screenshot",
          "From the creator's Instagram audience screenshot, confirmed by the creator." in body,
          body[:1200])
    check("public profile: hero source line names the screenshot",
          "Instagram screenshot" in body, body[:800])
    ov = page.evaluate("""() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1""")
    check("public profile at 390px: no horizontal overflow", not ov, "")
    imgs = page.evaluate("""() => [...document.querySelectorAll('img')].filter(i=>!(i.complete&&i.naturalWidth>0)).length""")
    check("public profile: no broken images", imgs == 0, str(imgs))
    page.screenshot(path=f"{OUT}/business-public-profile.png", full_page=True)
    print("shot business-public-profile", flush=True)
    browser.close()

fails = [r for r in results if not r["pass"]]
print(f"qa-build327: {len(results) - len(fails)} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
