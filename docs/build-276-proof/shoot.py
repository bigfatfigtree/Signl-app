#!/usr/bin/env python3
"""Build -276 proof: render both affected emails at 390px and desktop,
assert every <img> loaded (complete && naturalWidth>0), screenshot."""
import json, os, sys
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
PAGES = ["creator-offer-new", "business-welcome"]
_proxy = {"server": "http://127.0.0.1:8899"}

assertions = {}
with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium", proxy=_proxy)
    for name in PAGES:
        for label, vp in [("390", {"width": 390, "height": 844}), ("desktop", {"width": 1280, "height": 900})]:
            ctx = b.new_context(viewport=vp, ignore_https_errors=True)
            pg = ctx.new_page()
            pg.goto("file://" + os.path.join(HERE, name + ".html"), wait_until="networkidle")
            pg.wait_for_timeout(800)
            imgs = pg.evaluate("""() => Array.from(document.images).map(i => ({
                src: i.src, alt: i.alt, complete: i.complete,
                naturalWidth: i.naturalWidth, naturalHeight: i.naturalHeight }))""")
            assertions[f"{name}-{label}"] = {"imgs": imgs}
            pg.screenshot(path=os.path.join(HERE, f"{name}-{label}.png"), full_page=True)
            ctx.close()
    b.close()

with open(os.path.join(HERE, "assertions.json"), "w") as f:
    json.dump(assertions, f, indent=2)

fail = 0
for k, v in assertions.items():
    for im in v["imgs"]:
        ok = im["complete"] and im["naturalWidth"] > 0
        if not ok:
            fail += 1
        print(("OK  " if ok else "FAIL"), k, im["src"], im["naturalWidth"], "x", im["naturalHeight"], "| alt:", im["alt"])
print("BROKEN IMAGES:", fail)
sys.exit(1 if fail else 0)
