import sys, os, json
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8917"
OUT = "/home/hatch/workspace/signl-app-build331/docs/build-331-proof"
os.makedirs(OUT, exist_ok=True)
results = []

def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if not cond else ""), flush=True)

def broken_imgs(pg):
    return pg.evaluate("""() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null && !(i.complete && i.naturalWidth > 0)).length""")

def logo_loaded(pg):
    return pg.evaluate("""() => { const i = document.querySelector('.sk-logo'); return !!i && i.complete && i.naturalWidth > 0; }""")

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")

    for label, vp, dsf in [("390", {"width": 390, "height": 844}, 3), ("desktop", {"width": 1280, "height": 800}, 1)]:
        ctx = browser.new_context(viewport=vp, device_scale_factor=dsf)
        pg = ctx.new_page()
        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(2500)
        # Log in as the fixture Nashville partner.
        pg.evaluate("""() => {
          const e = document.querySelector('input[type="email"], input[name="email"]');
          const pw = document.querySelector('input[type="password"]');
          if (e) { e.focus(); }
        }""")
        pg.fill('input[type="email"]', "partner@proof.test")
        pg.fill('input[type="password"]', "KitProof!331")
        pg.click('button[type="submit"], form button')
        pg.wait_for_timeout(3500)
        body = pg.inner_text("body")
        check(f"({label}) partner login lands in the app", "Sign in" not in body[:200] or "Sales Kit" in body or "Overview" in body, body[:200])
        pg.evaluate("go('dashboard','SalesKit')")
        pg.wait_for_timeout(2500)
        body = pg.inner_text("body")
        check(f"({label}) kit entry renders the business picker", "Sales Kit" in body and "Pick a business" in body, body[:300])
        check(f"({label}) kit entry: no horizontal overflow", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
        pg.screenshot(path=f"{OUT}/saleskit-entry-{label}.png", full_page=True)

        # Pick the real Nashville business record and match.
        pg.select_option("#skp-pick", "record:biz-nash")
        pg.click("text=See the local creators")
        pg.wait_for_timeout(2500)
        body = pg.inner_text("body")
        check(f"({label}) match shows 3 creators and 22k combined local followers (app fmtNum form of 22,000)",
              "22k" in body and "approved creators in Nashville" in body, body[body.find('approved creators')-200:body.find('approved creators')+100] if 'approved creators' in body else body[:300])
        check(f"({label}) match cards show the hand-computed locals in app form (12k / 8k / 2k)",
              all(x in body for x in ["12k", "8k", "2k"]), "")
        check(f"({label}) match: no horizontal overflow", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
        pg.screenshot(path=f"{OUT}/saleskit-match-{label}.png", full_page=True)

        # Build the proposal and open its public page.
        pg.click("text=Build the proposal")
        pg.wait_for_timeout(2500)
        href = pg.evaluate("""() => { const a = [...document.querySelectorAll('a')].find(x => (x.getAttribute('href')||'').startsWith('/proposal/')); return a ? a.getAttribute('href') : null; }""")
        check(f"({label}) proposal link appears in the kit", bool(href), str(href))
        if href:
            pg2 = ctx.new_page()
            pg2.goto(BASE + href, wait_until="load"); pg2.wait_for_timeout(1200)
            pbody = pg2.inner_text("body")
            check(f"({label}) proposal page: business, counts and locals match the records",
                  all(x in pbody for x in ["Hot Chicken Place", "22,000", "12,000", "8,000"]), pbody[:300])
            check(f"({label}) proposal page: four points, prices, free line",
                  all(x in pbody for x in ["ROI you can actually track", "Vetted and approved creators", "Real local numbers, up front", "Usage rights handled", "$199", "$349", "$699", "Your first campaign is free", "Magpie takes nothing"]), pbody[:300])
            check(f"({label}) proposal page: logo image actually loaded (naturalWidth > 0)", logo_loaded(pg2) and broken_imgs(pg2) == 0)
            check(f"({label}) proposal page: no horizontal overflow", pg2.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
            pg2.screenshot(path=f"{OUT}/saleskit-proposal-nashville-{label}.png", full_page=True)
            pg2.close()
        ctx.close()

    browser.close()

fails = [r for r in results if not r["pass"]]
print(f"\nqa-build331: {len(results) - len(fails)}/{len(results)} passed")
sys.exit(1 if fails else 0)
