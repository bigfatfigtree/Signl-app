# Build -488 detection walk: "Use my location" in the claim market picker.
# Three mocked-geolocation cases at 390px:
#   A) coords near Virginia Beach (Norfolk) -> picks Virginia Beach (Hampton Roads)
#   B) coords near Milan -> picks Milan
#   C) permission denied -> row goes quiet "Location unavailable", picker still works
# Usage: PYTHONPATH=~/workspace/xmedium-qa/pylibs python3 qa-488/walk488geo.py <outdir> <port>
import sys, os, json
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]
PORT = sys.argv[2] if len(sys.argv) > 2 else "8957"
BASE = f"http://localhost:{PORT}"
os.makedirs(OUT, exist_ok=True)
errors = []
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name))
    print("shot", name)

def open_browse(page):
    page.goto(BASE + "/?handle=londonfoodie&market=London", wait_until="load")
    page.wait_for_selector(".c85-wrap", timeout=20000)
    page.wait_for_timeout(1200)
    page.get_by_role("button", name="Claim my page").click()
    page.wait_for_selector("#c85-localpct", timeout=15000)
    page.wait_for_timeout(600)
    page.fill("#c85-market-search", "")
    page.click("#c85-market-search")
    page.wait_for_selector("#c85-market-results .c85-mgroup-head", timeout=8000)
    page.wait_for_timeout(400)

def pick_state(page):
    return page.evaluate("""() => ({ hidden: document.getElementById('c85-market').value,
      input: document.getElementById('c85-market-search').value,
      boxDisplay: document.getElementById('c85-market-results').style.display,
      localQ: (document.getElementById('c85-local-q') || {}).textContent || '' })""")

with sync_playwright() as pw:
    browser = pw.chromium.launch()

    def new_ctx(**kw):
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="en-US", user_agent=UA, is_mobile=True, has_touch=True, **kw)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        return ctx, page

    # --- A) Virginia Beach ---
    ctx, page = new_ctx(geolocation={"latitude": 36.85, "longitude": -76.29}, permissions=["geolocation"])
    open_browse(page)
    row = page.evaluate("""() => { const box = document.getElementById('c85-market-results');
      const geo = box.querySelector('.c85-mgeo');
      return { firstChildIsGeo: box.firstElementChild === geo, text: geo ? geo.textContent.trim() : null,
               disabled: geo ? geo.disabled : null }; }""")
    print("A GEO ROW:", json.dumps(row))
    page.evaluate("document.getElementById('c85-market-results').scrollIntoView({block: 'start'})")
    page.wait_for_timeout(300)
    shot(page, "17-geo-browse-row.png")
    page.click(".c85-mgeo")
    page.wait_for_function("document.getElementById('c85-market').value !== ''", timeout=8000)
    page.wait_for_timeout(300)
    print("A PICKED:", json.dumps(pick_state(page)))
    page.evaluate("document.getElementById('c85-market-search').scrollIntoView({block: 'center'})")
    page.wait_for_timeout(300)
    shot(page, "18-geo-pick-virginia-beach.png")
    ctx.close()

    # --- B) Milan ---
    ctx, page = new_ctx(geolocation={"latitude": 45.48, "longitude": 9.15}, permissions=["geolocation"])
    open_browse(page)
    page.click(".c85-mgeo")
    page.wait_for_function("document.getElementById('c85-market').value !== ''", timeout=8000)
    page.wait_for_timeout(300)
    print("B PICKED:", json.dumps(pick_state(page)))
    page.evaluate("document.getElementById('c85-market-search').scrollIntoView({block: 'center'})")
    page.wait_for_timeout(300)
    shot(page, "19-geo-pick-milan.png")
    ctx.close()

    # --- C) Permission denied ---
    ctx, page = new_ctx()
    page.add_init_script("""Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition: (ok, err) => err && err({ code: 1, message: 'denied' }),
      watchPosition: () => 0, clearWatch: () => {} }, configurable: true });""")
    open_browse(page)
    page.click(".c85-mgeo")
    page.wait_for_timeout(800)
    denied = page.evaluate("""() => { const geo = document.querySelector('#c85-market-results .c85-mgeo');
      return { text: geo ? geo.textContent.trim() : null, disabled: geo ? geo.disabled : null,
               hidden: document.getElementById('c85-market').value }; }""")
    print("C DENIED STATE:", json.dumps(denied))
    page.evaluate("document.getElementById('c85-market-results').scrollIntoView({block: 'start'})")
    page.wait_for_timeout(300)
    shot(page, "20-geo-denied.png")
    page.fill("#c85-market-search", "")
    page.type("#c85-market-search", "Norfolk", delay=60)
    page.wait_for_timeout(400)
    typed = page.evaluate("""() => [...document.querySelectorAll('#c85-market-results .c85-mresult')].map(r => r.getAttribute('data-market'))""")
    print("C TYPING AFTER DENIAL ('Norfolk'):", json.dumps(typed))
    imgs = page.evaluate("""() => [...document.querySelectorAll('img')].map(i => ({ src: (i.getAttribute('src') || '').slice(0, 80), ok: i.complete && i.naturalWidth > 0 }))""")
    broken = [i for i in imgs if not i["ok"]]
    print(f"C IMAGES: {len(imgs)} total, {len(broken)} broken", json.dumps(broken) if broken else "")
    ctx.close()
    browser.close()

print("CONSOLE/PAGE ERRORS:", json.dumps(errors, indent=1) if errors else "none")
