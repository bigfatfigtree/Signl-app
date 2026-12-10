import sys, json
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8952"
OUT = "/home/hatch/workspace/signl-app-build310/docs/build-310-proof"
results = {"viewports": {}, "checks": {}}
C = results["checks"]

def imgs_ok(page):
    return page.evaluate("""() => { const imgs=[...document.querySelectorAll('img')];
      return { total: imgs.length, broken: imgs.filter(i=>!(i.complete&&i.naturalWidth>0)).map(i=>i.src) }; }""")

def login(page):
    r = page.evaluate("""async () => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email:'jeff@joinsignl.com',password:'<redacted>'})}); return res.status }""")
    return r

def goto_tab(page, tab):
    page.evaluate(f"() => go('dashboard','{tab}')")
    page.wait_for_timeout(1800)

def tab_text(page):
    return page.evaluate("""() => { const el=document.getElementById('tab-body'); return el ? el.innerText : ''; }""")

def run_viewport(p, w, h, vp):
    ctx = p.chromium.launch(channel="chromium").new_context(viewport={"width": w, "height": h}) if False else None
    return ctx

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")
    for w, h, vp in [(390, 844, "phone390"), (1280, 900, "desktop")]:
        ctx = browser.new_context(viewport={"width": w, "height": h})
        page = ctx.new_page()
        rec = {}
        page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1200)
        rec["login"] = login(page)
        page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(1500)

        # --- Review queue ---
        goto_tab(page, "Applications")
        for _ in range(30):
            t = tab_text(page)
            if "Creator applications" in t: break
            page.wait_for_timeout(500)
        t = tab_text(page)
        rec["toggle_creators_3_pending"] = "Creators · 3 pending" in t
        rec["toggle_businesses_0_pending"] = "Businesses · 0 pending" in t
        vis = page.evaluate("""() => { const c=document.getElementById('apps-sec-creator'), b=document.getElementById('apps-sec-business');
          return { creator: c ? c.style.display !== 'none' : null, business: b ? b.style.display !== 'none' : null }; }""")
        rec["opens_on_creators"] = vis["creator"] is True and vis["business"] is False
        rec["no_tremblay_in_card_view"] = "Tremblay" not in t
        rec["no_sample_email_in_card_view"] = "sample.signl.demo" not in t
        rec["no_bistro_in_card_view"] = "E2E QA Test Bistro" not in t
        # Card (deck) view is the default: newest (Priya Nair, Dec 10) on top.
        rec["deck_shows_newest_first"] = "Priya Nair" in t and "Maya Rivers" not in t
        rec["sort_toggle_present"] = page.locator('button:has-text("Oldest first")').count() >= 1 and page.locator('button:has-text("Newest first")').count() >= 1
        im = imgs_ok(page); rec["imgs"] = im; rec["imgs_ok"] = len(im["broken"]) == 0
        page.screenshot(path=f"{OUT}/{vp}-queue-newest-card.png")

        # Toggle to oldest first: deck must lead with Maya Rivers (Dec 8).
        page.locator('button:has-text("Oldest first")').first.click(); page.wait_for_timeout(1800)
        t2 = tab_text(page)
        rec["deck_oldest_first"] = "Maya Rivers" in t2 and "Priya Nair" not in t2
        if vp == "phone390":
            page.screenshot(path=f"{OUT}/{vp}-queue-oldest-card.png")
        # Back to newest, then List view: row order Dec 10, Dec 9, Dec 8.
        page.locator('button:has-text("Newest first")').first.click(); page.wait_for_timeout(1800)
        page.locator('#apps-sec-creator button:has-text("List")').first.click(); page.wait_for_timeout(1800)
        rows = page.evaluate("""() => { const sec=document.getElementById('apps-sec-creator');
          const heads=[...sec.querySelectorAll('h3')].map(h=>h.innerText);
          const listRows=[...sec.querySelectorAll('.apps-listrow243')].map(e=>e.innerText.replace(/\\s+/g,' ').slice(0,90));
          return { heads, listRows }; }""")
        rec["list_heads"] = rows["heads"]
        rec["list_rows"] = rows["listRows"]
        joined = " | ".join(rows["listRows"])
        order_ok = ("Priya Nair" in joined and "Jordan Lee" in joined and "Maya Rivers" in joined
                    and joined.index("Priya Nair") < joined.index("Jordan Lee") < joined.index("Maya Rivers"))
        rec["list_order_newest_first"] = order_ok
        rec["no_tremblay_in_pending_list"] = "Tremblay" not in joined and "sample.signl.demo" not in joined
        page.screenshot(path=f"{OUT}/{vp}-queue-list.png")
        # Table view: the FIRST table in the section is the pending table.
        page.locator('#apps-sec-creator button:has-text("Table")').first.click(); page.wait_for_timeout(1800)
        trows = page.evaluate("""() => { const sec=document.getElementById('apps-sec-creator');
          const tables=[...sec.querySelectorAll('table')];
          return tables.length ? [...tables[0].querySelectorAll('tr')].slice(1).map(tr=>tr.innerText.replace(/\\s+/g,' ').slice(0,90)) : []; }""")
        rec["table_rows"] = trows
        tjoined = " | ".join(trows)
        rec["table_order_newest_first"] = ("Priya Nair" in tjoined and "Jordan Lee" in tjoined and "Maya Rivers" in tjoined
                    and tjoined.index("Priya Nair") < tjoined.index("Jordan Lee") < tjoined.index("Maya Rivers"))
        rec["no_tremblay_in_pending_table"] = "Tremblay" not in tjoined and "sample.signl.demo" not in tjoined

        # --- Creators tab ---
        goto_tab(page, "Creators")
        for _ in range(30):
            tc = tab_text(page)
            if "waiting on review" in tc: break
            page.wait_for_timeout(500)
        tc = tab_text(page)
        rec["creators_waiting_3"] = "3 waiting on review" in tc
        rec["creators_no_tremblay_rows"] = "Tremblay" not in tc

        # --- Stats tab ---
        goto_tab(page, "Stats")
        for _ in range(40):
            ts = tab_text(page)
            if "Waiting in the review queue" in ts: break
            page.wait_for_timeout(500)
        ts = tab_text(page)
        cell = page.evaluate("""() => { const els=[...document.querySelectorAll('#tab-body *')];
          const lab=els.find(e=>e.children.length===0 && e.textContent.trim()==='Waiting in the review queue');
          return lab ? lab.parentElement.innerText.replace(/\\s+/g,' ') : null; }""")
        rec["stats_queue_cell"] = cell
        rec["stats_queue_is_3"] = bool(cell) and cell.strip().startswith("3")
        if vp == "phone390":
            page.screenshot(path=f"{OUT}/{vp}-stats.png")
        rec["pass"] = all(v for k, v in rec.items() if isinstance(v, bool))
        results["viewports"][vp] = rec
        print(vp, json.dumps(rec, indent=1), flush=True)
        ctx.close()
    browser.close()

results["overallPass"] = all(v["pass"] for v in results["viewports"].values())
open(f"{OUT}/results.json", "w").write(json.dumps(results, indent=2))
print("OVERALL", results["overallPass"], flush=True)
