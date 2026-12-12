import sys, os, json
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8951"
OUT = "/home/hatch/workspace/signl-app-datamoat330/docs/build-330-proof"
os.makedirs(OUT, exist_ok=True)
results = []
def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:300]) if not cond else ""), flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")
    # Admin Outcomes
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    ctx.add_init_script("sessionStorage.setItem('magpie_intro_seen','1')")
    pg = ctx.new_page()
    pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(1500)
    pg.evaluate("""async () => { await fetch('/api/auth/login', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({email:'jeff@joinsignl.com', password:'<MASKED_SECRET_001>!330'})}); }""")
    pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(2500)
    pg.evaluate("go('dashboard','Outcomes')"); pg.wait_for_timeout(2500)
    txt = pg.inner_text("body")
    check("admin Outcomes renders heading + totals", "Outcomes" in txt and "COMPLETED CAMPAIGNS" in txt.upper() or "Completed campaigns" in txt, txt[:300])
    check("admin Outcomes shows the real outcome (50k views / $3.00 per 1,000 / Worth it)", ("50k" in txt or "50,000" in txt) and "$3.00" in txt and "Worth it" in txt, txt[:600])
    check("admin Outcomes shows Price Index internal + gate language", "Price Index (internal)" in txt and "volume gate" in txt, txt[:600])
    check("admin Outcomes: no horizontal overflow", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
    pg.screenshot(path=f"{OUT}/admin-outcomes-390.png", full_page=True)
    ctx.close()
    # Business: Discover best matches + visit outcome card
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    ctx.add_init_script("sessionStorage.setItem('magpie_intro_seen','1')")
    pg = ctx.new_page()
    pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(1500)
    import json as _json; _tok = _json.load(open("/var/tmp/qa330-tokens.json"))["business"]; ctx.add_cookies([{"name": "signl_session", "value": _tok, "url": BASE}])
    pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(2500)
    pg.evaluate("go('dashboard','Discover')"); pg.wait_for_timeout(3500)
    txt = pg.inner_text("body")
    check("business Discover shows Best matches strip with reasons", "Best matches for you" in txt, txt[:500])
    pg.screenshot(path=f"{OUT}/business-best-matches-390.png", full_page=True)
    pg.evaluate("go('dashboard','Visits & Posts')"); pg.wait_for_timeout(3000)
    txt = pg.inner_text("body")
    check("business visit card shows the outcome tap", "What did this visit produce?" in txt and "Worth it" in txt, txt[:500])
    pg.screenshot(path=f"{OUT}/business-outcome-card-390.png", full_page=True)
    ctx.close()
    # Creator: Offers best matches
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    ctx.add_init_script("sessionStorage.setItem('magpie_intro_seen','1')")
    pg = ctx.new_page()
    pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(1500)
    import json as _json; _tok = _json.load(open("/var/tmp/qa330-tokens.json"))["creator"]; ctx.add_cookies([{"name": "signl_session", "value": _tok, "url": BASE}])
    pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(2500)
    pg.evaluate("go('dashboard','Offers')"); pg.wait_for_timeout(3500)
    txt = pg.inner_text("body")
    check("creator Offers shows Best matches strip", "Best matches for you" in txt, txt[:500])
    pg.screenshot(path=f"{OUT}/creator-best-matches-390.png", full_page=True)
    ctx.close()
    browser.close()
fails = [r for r in results if not r["pass"]]
print(f"qa-build330: {len(results)-len(fails)} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
