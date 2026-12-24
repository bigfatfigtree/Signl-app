# Item 6 (Build -488) UI walk: business Discover at 390px.
# Usage: PYTHONPATH=~/workspace/xmedium-qa/pylibs python3 /tmp/walk488scope.py <outdir> <port>
import sys, os, json
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]
PORT = sys.argv[2] if len(sys.argv) > 2 else "8953"
BASE = f"http://localhost:{PORT}"
os.makedirs(OUT, exist_ok=True)
errors = []

def shot(page, name):
    # Clear any first-run overlay scrim so the shot shows the surface itself.
    try:
        page.evaluate("""() => {
          if (document.getElementById('ob342-welcome') && typeof ob342WelcomeClose === 'function') ob342WelcomeClose(false);
          if (document.getElementById('ms453-overlay') && typeof ms453OverlayClose === 'function') ms453OverlayClose();
        }""")
        page.wait_for_timeout(350)
    except Exception:
        pass
    page.screenshot(path=os.path.join(OUT, name), full_page=True)
    print("shot", name)

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
                              is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

    page.goto(BASE + "/", wait_until="load")
    page.wait_for_timeout(1000)
    page.evaluate("""async () => { const r = await fetch('/api/auth/login', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({email:'scopebiz@walkmail.dev', password:'scopepassword1'})}); if (!r.ok) throw new Error('login ' + r.status); }""")
    page.reload(wait_until="load")
    page.wait_for_timeout(1200)
    page.evaluate("go('dashboard','Discover')")
    page.wait_for_selector("#find-mode464", timeout=25000)
    page.wait_for_timeout(2500)

    # Default: In person mode, business's own market, NO scope selector.
    scope_inperson = page.query_selector("#f-scope488")
    print("scope selector in In person mode:", "PRESENT (bad)" if scope_inperson else "absent (good)")
    mode_on = page.evaluate("() => { const el = document.querySelector('.fm464-seg.on .fm464-t'); return el ? el.textContent : ''; }")
    print("default mode:", mode_on)
    shot(page, "09-discover-default-inperson.png")

    # Dismiss the founding-market modal scrim if it is up.
    page.evaluate("""() => { if (document.getElementById('ms453-overlay') && typeof ms453OverlayClose === 'function') ms453OverlayClose(); }""")
    page.wait_for_timeout(400)
    # Switch to By audience: scope selector appears, default = market.
    page.evaluate("setFindMode464('audience')")
    page.wait_for_selector("#f-scope488", timeout=15000)
    page.wait_for_timeout(2000)
    val = page.evaluate("() => document.getElementById('f-scope488').value")
    print("scope default in By audience:", val)
    shot(page, "10-discover-audience-market-scope.png")

    # Country scope: Italy -> Milan flag-ON creator only.
    page.select_option("#f-scope488", "country:Italy")
    page.wait_for_selector("#discover-results >> text=Based in Milan", timeout=20000)
    page.wait_for_timeout(800)
    body = page.inner_text("#discover-results")
    n_it = page.evaluate("() => document.querySelectorAll('#discover-results article').length")
    print("Italy scope: cards =", n_it, "| remote-offers line:", "Open to national and international offers" in body, "| based in Milan:", "Based in Milan" in body)
    shot(page, "11-discover-scope-italy.png")

    # Anywhere scope: London + Milan flag-ON; flag-OFF names absent.
    page.select_option("#f-scope488", "anywhere")
    page.wait_for_selector("#discover-results >> text=Based in London", timeout=20000)
    page.wait_for_timeout(800)
    body = page.inner_text("#discover-results")
    n_any = page.evaluate("() => document.querySelectorAll('#discover-results article').length")
    print("Anywhere scope: cards =", n_any, "| based in London:", "Based in London" in body, "| based in Milan:", "Based in Milan" in body)
    shot(page, "12-discover-scope-anywhere.png")

    # QA image rule: every <img> on the page must have loaded.
    imgs = page.evaluate("""() => Array.from(document.querySelectorAll('img')).map(i => ({src: (i.getAttribute('src')||'').slice(0,80), ok: i.complete && i.naturalWidth > 0}))""")
    bad = [i for i in imgs if not i["ok"]]
    print(f"IMG CHECK: {len(imgs)} imgs, {len(bad)} broken", json.dumps(bad)[:300] if bad else "")

    browser.close()

print("CONSOLE/PAGE ERRORS:", json.dumps(errors, indent=1) if errors else "none")
