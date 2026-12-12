import sys, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8952"
OUT = "/home/hatch/workspace/signl-app-build333/docs/build-333-proof"
os.makedirs(OUT, exist_ok=True)
results = []

def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if not cond else ""), flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")
    for label, token, expect_badge in [
        ("verified", "token-333qa-verified", True),
        ("unverified", "token-333qa-unverified", False),
    ]:
        for width, suffix in [(390, "390"), (1280, "desktop")]:
            ctx = browser.new_context(viewport={"width": width, "height": 844 if width == 390 else 900},
                                      device_scale_factor=3 if width == 390 else 1)
            # The report page builds its logo URL from the
            # request host with https (correct in production);
            # the local dev server is plain http, so serve the
            # real logo file (public/assets/logo.png, verified
            # on disk) for that one URL inside the QA harness.
            ctx.route("**/assets/logo.png", lambda route: route.fulfill(
                path="/home/hatch/workspace/signl-app-build333/public/assets/logo.png",
                content_type="image/png"))
            page = ctx.new_page()
            # The dev server serves the report at its function
            # path; production rewrites /report/<token> to it
            # (netlify.toml, Build -326).
            page.goto(BASE + f"/api/reportpage/{token}", wait_until="domcontentloaded")
            page.wait_for_timeout(1800)
            txt = page.inner_text("body")
            check(f"({label}/{suffix}) report renders with business + creator numbers",
                  "Bella Notte" in txt and "42,000" in txt, txt[:300])
            if expect_badge:
                check(f"({label}/{suffix}) Verified visit badge present with business name + time",
                      "Verified visit" in txt and "checked in at Bella Notte" in txt, txt[:400])
            else:
                check(f"({label}/{suffix}) NO Verified visit badge; plain checked-in line present",
                      "Verified visit" not in txt and "checked in" in txt, txt[:400])
            imgs = page.evaluate("""() => Array.from(document.images).map(i => ({complete: i.complete, nw: i.naturalWidth, src: i.src.slice(-40)}))""")
            check(f"({label}/{suffix}) every img loaded", all(i["complete"] and i["nw"] > 0 for i in imgs), str(imgs))
            ov = page.evaluate("""() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1""")
            check(f"({label}/{suffix}) no horizontal overflow", not ov, "")
            page.screenshot(path=f"{OUT}/report-{label}-{suffix}.png", full_page=(width == 390))
            ctx.close()
    browser.close()

fails = [r for r in results if not r["pass"]]
print(f"qa-build333: {len(results) - len(fails)}/{len(results)} passed")
sys.exit(1 if fails else 0)
