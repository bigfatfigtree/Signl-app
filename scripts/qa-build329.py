import sys, os, json
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8951"
OUT = "/home/hatch/workspace/signl-app-land326/docs/build-329-proof"
os.makedirs(OUT, exist_ok=True)
results = []

def check(name, cond, extra=""):
    results.append({"name": name, "pass": bool(cond)})
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if not cond else ""), flush=True)

PROBE = """() => {
  const q = (s) => document.querySelector(s);
  const r = (el) => el ? (() => { const b = el.getBoundingClientRect(); return {x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right)}; })() : null;
  const mono = q('.bookme-mono'), name = q('.bookme-name'), handle = q('.bookme-handle'), cover = q('.bookme-cover');
  return {
    scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
    mono: r(mono), name: r(name), nameText: name ? name.textContent.trim() : null,
    handle: r(handle), handleText: handle ? handle.textContent.trim() : null,
    cover: r(cover),
    statsText: q('.bookme-stats') ? q('.bookme-stats').textContent.trim() : null,
    bannerLoaded: (() => { const i = q('.bookme-banner'); return i ? (i.complete && i.naturalWidth > 0) : null; })(),
    brokenImgs: [...document.querySelectorAll('img')].filter(i => !(i.complete && i.naturalWidth > 0)).length,
  };
}"""

def hero_checks(tag, d, expect_mono=True):
    check(f"({tag}) no horizontal overflow (scrollWidth <= innerWidth)", d["scrollW"] <= d["innerW"], json.dumps(d))
    if expect_mono:
        m = d["mono"]
        check(f"({tag}) avatar is a true circle (square bbox)", m and abs(m["w"] - m["h"]) <= 2 and m["w"] >= 60, json.dumps(d))
    check(f"({tag}) name has real width and stays inside the hero", d["name"] and d["name"]["w"] > 40 and d["name"]["right"] <= d["cover"]["right"] + 1, json.dumps(d))
    check(f"({tag}) handle visible inside the hero", d["handle"] and d["handle"]["w"] > 40 and d["handle"]["right"] <= d["cover"]["right"] + 1, json.dumps(d))
    check(f"({tag}) local audience headline visible in hero stats", d["statsText"] and "%" in d["statsText"] and "local" in d["statsText"], json.dumps(d))
    check(f"({tag}) no broken images", d["brokenImgs"] == 0, json.dumps(d))

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")

    # (a) initials fallback, SERVER-RENDERED path (JS disabled), 390 + desktop
    for label, vp, dsf in [("390", {"width": 390, "height": 844}, 3), ("desktop", {"width": 1280, "height": 800}, 1)]:
        ctx = browser.new_context(viewport=vp, device_scale_factor=dsf, java_script_enabled=False)
        pg = ctx.new_page()
        pg.goto(BASE + "/c/mayabites757", wait_until="load"); pg.wait_for_timeout(800)
        d = pg.evaluate(PROBE)
        check(f"(a-server-{label}) page is the server-rendered body", pg.query_selector('.public-profile[data-server-rendered="1"]') is not None, "")
        hero_checks(f"a-server-{label}", d)
        cover = pg.locator(".bookme-cover").first
        cover.screenshot(path=f"{OUT}/after-initials-server-{label}.png")
        if label == "390":
            pg.screenshot(path=f"{OUT}/after-initials-server-390-full.png", full_page=True)
        ctx.close()

    # (b) initials fallback, HYDRATED in-app path, 390 + desktop
    for label, vp, dsf in [("390", {"width": 390, "height": 844}, 3), ("desktop", {"width": 1280, "height": 800}, 1)]:
        ctx = browser.new_context(viewport=vp, device_scale_factor=dsf)
        pg = ctx.new_page()
        pg.goto(BASE + "/c/mayabites757", wait_until="domcontentloaded"); pg.wait_for_timeout(2500)
        d = pg.evaluate(PROBE)
        hero_checks(f"b-hydrated-{label}", d)
        pg.locator(".bookme-cover").first.screenshot(path=f"{OUT}/after-initials-hydrated-{label}.png")
        if label == "390":
            pg.screenshot(path=f"{OUT}/after-initials-hydrated-390-full.png", full_page=True)
        ctx.close()

    # (c) photo creator, hydrated, 390 + desktop
    for label, vp, dsf in [("390", {"width": 390, "height": 844}, 3), ("desktop", {"width": 1280, "height": 800}, 1)]:
        ctx = browser.new_context(viewport=vp, device_scale_factor=dsf)
        pg = ctx.new_page()
        pg.goto(BASE + "/c/priyaplates757", wait_until="domcontentloaded"); pg.wait_for_timeout(2500)
        d = pg.evaluate(PROBE)
        hero_checks(f"c-photo-{label}", d, expect_mono=False)
        check(f"(c-photo-{label}) photo banner actually loaded", d["bannerLoaded"] is True, json.dumps(d))
        check(f"(c-photo-{label}) name is Priya", d["nameText"] == "Priya", json.dumps(d))
        pg.locator(".bookme-cover").first.screenshot(path=f"{OUT}/after-photo-{label}.png")
        ctx.close()

    # (d) long name / long handle, initials fallback, hydrated, 390 + desktop
    for label, vp, dsf in [("390", {"width": 390, "height": 844}, 3), ("desktop", {"width": 1280, "height": 800}, 1)]:
        ctx = browser.new_context(viewport=vp, device_scale_factor=dsf)
        pg = ctx.new_page()
        pg.goto(BASE + "/c/alexandria.eats.and.travels.vb", wait_until="domcontentloaded"); pg.wait_for_timeout(2500)
        d = pg.evaluate(PROBE)
        hero_checks(f"d-long-{label}", d)
        check(f"(d-long-{label}) full long handle text present", d["handleText"] and "alexandria.eats.and.travels.vb" in d["handleText"], json.dumps(d))
        pg.locator(".bookme-cover").first.screenshot(path=f"{OUT}/after-longname-{label}.png")
        if label == "390":
            pg.screenshot(path=f"{OUT}/after-longname-390-full.png", full_page=True)
        ctx.close()

    browser.close()

fails = [r for r in results if not r["pass"]]
print(f"qa-build329: {len(results) - len(fails)} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
