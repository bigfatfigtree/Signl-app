# Build -488 browse-mode walk: creator claim market picker at 390px.
# Usage: PYTHONPATH=~/workspace/xmedium-qa/pylibs python3 qa-488/walk488browse.py <outdir> <port>
import sys, os, json
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]
PORT = sys.argv[2] if len(sys.argv) > 2 else "8955"
BASE = f"http://localhost:{PORT}"
os.makedirs(OUT, exist_ok=True)
errors = []

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name))
    print("shot", name)

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              locale="en-US",
                              user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
                              is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

    page.goto(BASE + "/?handle=londonfoodie&market=London", wait_until="load")
    page.wait_for_selector(".c85-wrap", timeout=20000)
    page.wait_for_timeout(1200)
    page.get_by_role("button", name="Claim my page").click()
    page.wait_for_selector("#c85-localpct", timeout=15000)
    page.wait_for_timeout(600)

    # --- Browse state: clear the field, tap it with nothing typed ---
    page.fill("#c85-market-search", "")
    page.click("#c85-market-search")
    page.wait_for_selector("#c85-market-results .c85-mgroup-head", timeout=8000)
    page.wait_for_timeout(400)

    state = page.evaluate("""() => {
      const box = document.getElementById('c85-market-results');
      const heads = [...box.querySelectorAll('.c85-mgroup-head')];
      const popularLabel = box.querySelector('.c85-mbrowse-label');
      const firstGroup = heads[0];
      const popularRows = [];
      let el = popularLabel ? popularLabel.nextElementSibling : null;
      while (el && el.classList.contains('c85-mresult')) { popularRows.push(el.getAttribute('data-market')); el = el.nextElementSibling; }
      return {
        browseClass: box.classList.contains('c85-mresults-browse'),
        popularCount: popularRows.length,
        popular: popularRows,
        groupCount: heads.length,
        firstGroup: firstGroup ? firstGroup.getAttribute('data-browse-country') : null,
        firstGroupExpanded: firstGroup ? firstGroup.getAttribute('aria-expanded') : null,
        expandedGroups: heads.filter(h => h.getAttribute('aria-expanded') === 'true').map(h => h.getAttribute('data-browse-country')),
        regionsInFirstGroup: firstGroup ? [...firstGroup.parentElement.querySelectorAll('.c85-mregion')].map(r => r.textContent).slice(0, 6) : [],
        rowsInFirstGroup: firstGroup ? firstGroup.parentElement.querySelectorAll('.c85-mresult').length : 0,
      };
    }""")
    print("BROWSE STATE:", json.dumps(state, indent=1))

    page.evaluate("document.getElementById('c85-market-results').scrollIntoView({block: 'start'})")
    page.wait_for_timeout(400)
    shot(page, "13-browse-top.png")

    # --- Sticky check: instant-scroll deep into the expanded US group ---
    page.evaluate("window.scrollTo({top: 2500, behavior: 'instant'})")
    page.wait_for_timeout(600)
    sticky = page.evaluate("""() => {
      const head = document.querySelector('.c85-mgroup-head[data-browse-country="United States"]');
      const r = head.getBoundingClientRect();
      return { headTop: Math.round(r.top), scrollY: window.scrollY, headText: head.textContent.trim().slice(0, 30) };
    }""")
    print("STICKY CHECK (headTop should be ~65, just under the 66px topbar):", json.dumps(sticky))
    shot(page, "14-browse-scrolled-sticky.png")

    # --- Expand a second group (United Kingdom) and pick from browse ---
    page.click(".c85-mgroup-head[data-browse-country='United Kingdom']")
    page.wait_for_timeout(400)
    uk = page.evaluate("""() => {
      const head = document.querySelector('.c85-mgroup-head[data-browse-country="United Kingdom"]');
      const body = head.parentElement.querySelector('.c85-mgroup-body');
      return { expanded: head.getAttribute('aria-expanded'), bodyVisible: body.style.display !== 'none',
               regions: [...body.querySelectorAll('.c85-mregion')].map(r => r.textContent),
               rows: body.querySelectorAll('.c85-mresult').length };
    }""")
    print("UK GROUP AFTER TAP:", json.dumps(uk))
    page.evaluate("document.querySelector('.c85-mgroup-head[data-browse-country=\"United Kingdom\"]').scrollIntoView({block: 'start'})")
    page.wait_for_timeout(400)
    shot(page, "15-browse-uk-expanded.png")

    page.click(".c85-mgroup .c85-mresult[data-market='Manchester']")
    page.wait_for_timeout(300)
    picked = page.evaluate("""() => ({ hidden: document.getElementById('c85-market').value,
      input: document.getElementById('c85-market-search').value,
      boxDisplay: document.getElementById('c85-market-results').style.display })""")
    print("PICKED FROM BROWSE:", json.dumps(picked))

    # --- Typing still filters flat, exactly as before ---
    page.fill("#c85-market-search", "")
    page.type("#c85-market-search", "Norfolk", delay=60)
    page.wait_for_timeout(400)
    typed = page.evaluate("""() => {
      const box = document.getElementById('c85-market-results');
      return { browseClass: box.classList.contains('c85-mresults-browse'),
               groupHeads: box.querySelectorAll('.c85-mgroup-head').length,
               rows: [...box.querySelectorAll('.c85-mresult')].map(r => r.getAttribute('data-market')) };
    }""")
    print("TYPING 'Norfolk':", json.dumps(typed))
    page.evaluate("document.getElementById('c85-market-results').scrollIntoView({block: 'start'})")
    page.wait_for_timeout(300)
    shot(page, "16-typing-filter-flat.png")

    # --- House rule: every <img> on the page actually loaded ---
    imgs = page.evaluate("""() => [...document.querySelectorAll('img')].map(i => ({ src: (i.getAttribute('src') || '').slice(0, 80), ok: i.complete && i.naturalWidth > 0 }))""")
    broken = [i for i in imgs if not i["ok"]]
    print(f"IMAGES: {len(imgs)} total, {len(broken)} broken", json.dumps(broken) if broken else "")

    browser.close()

print("CONSOLE/PAGE ERRORS:", json.dumps(errors, indent=1) if errors else "none")
