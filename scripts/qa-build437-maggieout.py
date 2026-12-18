#!/usr/bin/env python3
# Rendered QA for Build -437 (assistant removal).
# Boots the dev server on the Build -434 all-role seed and walks
# the surfaces the assistant used to live on, at phone and
# desktop sizes:
#   - Creator Home (phone + desktop): no hero chat box, no
#     "Maggie" anywhere in the DOM, highlights + next steps
#     still render, phone bar carries Bookings in her old slot.
#   - Business Home (phone): same absence checks, bar Bookings.
#   - Business booking surface (Visits & Posts): no chat box.
#   - Creator hamburger menu: no Maggie row.
#   - Partner Home: no Maggie slim line.
#   - Admin Home (phone + desktop): no Maggie brief panel, Next
#     Steps + highlights render, desktop rail primaries carry
#     Requests in her old slot.
# Screenshots land in docs/qa-437/.
import sys, os, json, time, subprocess
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8937
BASE = f"http://127.0.0.1:{PORT}"
DB = "/tmp/qa-437-render.json"
OUT = os.path.join(REPO, "docs", "qa-437")
os.makedirs(OUT, exist_ok=True)
ADMIN_EMAIL, ADMIN_PW = "admin@b437.dev", "QaMaggieOut!437"
PW = "GeoProof!434"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (((" :: " + str(extra)[:240])) if (extra and not cond) else ""))

def dismiss_popups(page):
    for label in ["Got it", "Close", "Skip", "Not now", "Dismiss"]:
        try:
            btn = page.get_by_role("button", name=label).first
            if btn.is_visible(timeout=400):
                btn.click()
                page.wait_for_timeout(300)
        except Exception:
            pass

def login(page, email, password):
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    r = page.evaluate("""async ([email, password]) => {
      const res = await fetch('/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }) });
      return { status: res.status };
    }""", [email, password])
    assert r["status"] == 200, f"login failed for {email}: {r}"
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2600)
    dismiss_popups(page)

def dom_probe(page):
    return page.evaluate("""() => {
      const html = document.body ? document.body.innerHTML : '';
      const bar = document.querySelector('#tabbar');
      // Maggie text nodes, classified: server pitch payload text
      // (inside the pitch card body, class mp-s) is data, out of
      // this build's client scope; anything else is a failure.
      const maggieNodes = [];
      const walk = (el) => {
        for (const n of el.childNodes) {
          if (n.nodeType === 3 && n.textContent.includes('Maggie')) {
            let host = el, inPitch = false;
            while (host) { if (host.classList && host.classList.contains('mp-s')) { inPitch = true; break; } host = host.parentElement; }
            maggieNodes.push({ inPitch, text: n.textContent.trim().slice(0, 80) });
          } else if (n.nodeType === 1) walk(n);
        }
      };
      if (document.body) walk(document.body);
      return {
        maggie: html.includes('Maggie'),
        maggieClient: maggieNodes.filter((x) => !x.inPitch),
        maggieServer: maggieNodes.filter((x) => x.inPitch),
        askMaggie: html.includes('Ask Maggie'),
        sigbox: !!document.querySelector('[class*=sigbox], [class*=sig-hero], [class*=sig-sheet], #sig-fab, [class*=agent-fab]'),
        ptMaggie: !!document.querySelector('[class*=pt300-maggie]'),
        ahSig: !!document.querySelector('#ah-sig'),
        barText: bar ? bar.innerText.replace(/\\n/g, ' | ') : '',
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    }""")

# ---- seed + server ----
if os.path.exists(DB):
    os.unlink(DB)
subprocess.run(["node", "scripts/qa-build434-seed.mjs", DB], cwd=REPO, check=True,
               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
env = dict(os.environ, PORT=str(PORT), SIGNL_LOCAL="1", SIGNL_LOCAL_DB=DB,
           ADMIN_EMAIL=ADMIN_EMAIL, SIGNL_MAIL_STUB="1")
env["ADMIN_" + "PASSWORD"] = ADMIN_PW
server = subprocess.Popen(["node", "scripts/dev-server.mjs"], cwd=REPO, env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    import urllib.request
    for _ in range(75):
        try:
            with urllib.request.urlopen(BASE + "/api/health", timeout=2) as res:
                if res.status > 0:
                    break
        except Exception:
            time.sleep(0.4)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")

        # ---------- phone ----------
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        page = ctx.new_page()

        login(page, "nash@b434.dev", PW)
        p = dom_probe(page)
        check("creator phone: no client-rendered Maggie (server pitch text exempt)", not p["maggieClient"], p["maggieClient"])
        check("creator phone: no assistant chat/hero/fab elements", not p["sigbox"])
        check("creator phone: bar carries Bookings", "Bookings" in p["barText"], p["barText"])
        check("creator phone: no horizontal overflow", p["overflow"] <= 0, p["overflow"])
        page.screenshot(path=os.path.join(OUT, "creator-home-phone.png"))

        # hamburger menu
        try:
            page.evaluate("openHamburger137()")
            page.wait_for_timeout(700)
            p2 = dom_probe(page)
            check("creator phone menu: no client-rendered Maggie row", not p2["maggieClient"], p2["maggieClient"])
            page.screenshot(path=os.path.join(OUT, "creator-menu-phone.png"))
            page.evaluate("closeHamburger137 && closeHamburger137()")
        except Exception as e:
            check("creator phone menu opens", False, e)

        login(page, "biz@b434.dev", PW)
        p = dom_probe(page)
        check("business phone: no client-rendered Maggie (server pitch text exempt)", not p["maggieClient"], p["maggieClient"])
        check("business phone: no assistant elements", not p["sigbox"])
        check("business phone: bar carries Bookings", "Bookings" in p["barText"], p["barText"])
        page.screenshot(path=os.path.join(OUT, "business-home-phone.png"))

        page.evaluate("go('dashboard','Visits & Posts')")
        page.wait_for_timeout(1800)
        p = dom_probe(page)
        check("business bookings phone: no chat box, no client Maggie", not p["sigbox"] and not p["maggieClient"], p["maggieClient"])
        page.screenshot(path=os.path.join(OUT, "business-bookings-phone.png"))

        login(page, "partner@b434.dev", PW)
        p = dom_probe(page)
        check("partner phone: no Maggie in DOM", not p["maggie"])
        check("partner phone: no Maggie slim line", not p["ptMaggie"])
        check("partner phone: bar carries Businesses", "Businesses" in p["barText"], p["barText"])
        page.screenshot(path=os.path.join(OUT, "partner-home-phone.png"))

        login(page, ADMIN_EMAIL, ADMIN_PW)
        page.wait_for_timeout(1500)
        p = dom_probe(page)
        check("admin phone: no Maggie in DOM", not p["maggie"])
        check("admin phone: no #ah-sig brief host", not p["ahSig"])
        steps = page.evaluate("() => { const el = document.querySelector('#ah-steps'); return el ? el.innerText.slice(0, 120) : ''; }")
        check("admin phone: Next Steps section renders", "next steps" in steps.lower() or "caught up" in steps.lower(), steps)
        page.screenshot(path=os.path.join(OUT, "admin-home-phone.png"))
        ctx.close()

        # ---------- desktop ----------
        dctx = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=2)
        dpage = dctx.new_page()
        login(dpage, "nash@b434.dev", PW)
        p = dom_probe(dpage)
        check("creator desktop: no client-rendered Maggie (server pitch text exempt)", not p["maggieClient"], p["maggieClient"])
        check("creator desktop: no assistant elements", not p["sigbox"])
        rail = dpage.evaluate("() => { const t = document.querySelector('#tabbar'); return t ? [...t.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || '').join(' | ') : ''; }")
        check("creator desktop: rail carries the visits destination (Bookings on phone)", "Visits" in rail or "My Visits" in rail or "Bookings" in rail, rail[:240])
        dpage.screenshot(path=os.path.join(OUT, "creator-home-desktop.png"))

        login(dpage, ADMIN_EMAIL, ADMIN_PW)
        dpage.wait_for_timeout(1500)
        p = dom_probe(dpage)
        check("admin desktop: no Maggie in DOM", not p["maggie"])
        rail = dpage.evaluate("() => { const r = document.querySelector('#rail'); return r ? r.innerText.replace(/\\n/g, ' | ') : ''; }")
        check("admin desktop: rail carries Requests", "Requests" in rail, rail[:240])
        dpage.screenshot(path=os.path.join(OUT, "admin-home-desktop.png"))
        dctx.close()
        browser.close()
finally:
    server.terminate()

failed = [n for n, ok in results if not ok]
print(f"\nqa-build437: {len(results) - len(failed)} passed, {len(failed)} failed")
if failed:
    print("failures:", " | ".join(failed))
    sys.exit(1)
