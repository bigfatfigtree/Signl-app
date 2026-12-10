import sys, json, time
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8940"
OUT = "/home/hatch/workspace/signl-app-build308/docs/build-308-proof"
GROUPS = ["Joining", "Account", "Visits and posts", "Deals and licenses", "Trouble"]
results = {"masters": [], "joining_cards": [], "layout": {}, "snapshots": {}}

def login(page):
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1200)
    r = page.evaluate("""async () => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email:'jeff@magpielocal.com',password:'Build308!'})}); return {status:res.status} }""")
    print("login", r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(1500)

def goto_auto(page):
    page.wait_for_timeout(600)
    r = page.evaluate("""() => { const b=[...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||'')==='Automations'); if(b){b.click(); return 'rail-click'} return 'not-found' }""")
    page.wait_for_timeout(2000); return r

def ensure_auto(page):
    try:
        page.wait_for_selector(".a307-card", timeout=10000); page.wait_for_selector(".a308-master-sw", timeout=5000); return True
    except Exception as e:
        print("no cards/masters", e, flush=True); return False

def reload_and_return(page):
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(1200)
    goto_auto(page); return ensure_auto(page)

def snapshot(page):
    return page.evaluate("""async () => { const res = await fetch('/api/admin/automations'); const j = await res.json(); const out = {}; for (const g of j.groups||[]) for (const e of g.entries) out[e.id]=e.state; return out }""")

def master_info(page):
    return page.evaluate("""() => [...document.querySelectorAll('.a307-group')].map(s => {
      const name = s.querySelector('.a307-group-h').innerText.trim();
      const sw = s.querySelector('.a308-master-sw');
      const label = s.querySelector('.a308-master-label');
      const r = sw ? sw.getBoundingClientRect() : null;
      const cards = [...s.querySelectorAll('.a307-card')];
      const switchable = cards.filter(c=>c.querySelector('input.sw'));
      return { name, hasMaster: !!sw, checked: sw?sw.checked:null, indeterminate: sw?sw.indeterminate:null,
        state: sw?sw.dataset.masterState:null, label: label?label.innerText.trim():null,
        size: r?[r.width,r.height]:null,
        switchable: switchable.length, onCount: switchable.filter(c=>c.querySelector('input.sw').checked).length,
        noSwitch: cards.filter(c=>!c.querySelector('input.sw')).map(c=>c.getAttribute('data-auto-id')) };
    })""")

def layout(page, label):
    data = page.evaluate("""() => {
      const imgs=[...document.querySelectorAll('img')];
      const conn=document.querySelector('.a307-connections');
      const connHead=conn?conn.querySelector('h3').innerText.trim():null;
      const connMaster=conn?!!conn.querySelector('.a308-master-sw'):null;
      return { overflow: document.documentElement.scrollWidth>document.documentElement.clientWidth,
        scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
        imgsTotal: imgs.length, imgsBroken: imgs.filter(i=>!(i.complete&&i.naturalWidth>0)).length,
        connHead, connMaster, masters: document.querySelectorAll('.a308-master-sw').length,
        cards: document.querySelectorAll('.a307-card').length };
    }""")
    data["sections"] = master_info(page)
    print(label, json.dumps(data), flush=True); return data

def wait_master(page, name, want_label, timeout=60):
    t0 = time.time()
    while time.time() - t0 < timeout:
        for s in master_info(page):
            if s["name"] == name and s["label"] == want_label:
                return s
        page.wait_for_timeout(700)
    return None

def click_master(page, name):
    page.evaluate(f"""() => {{ const secs=[...document.querySelectorAll('.a307-group')]; const s=secs.find(x=>x.querySelector('.a307-group-h').innerText.trim()==={json.dumps(name)}); s.querySelector('.a308-master-sw').click(); }}""")

def master_cycle(page, name, vp):
    before = [s for s in master_info(page) if s["name"] == name][0]
    rec = {"group": name, "viewport": vp, "before": before}
    click_master(page, name)  # -> off
    settled = wait_master(page, name, "Off")
    rec["afterOffClick"] = settled
    ok_reload = reload_and_return(page)
    after_off = [s for s in master_info(page) if s["name"] == name][0]
    rec["afterOffReload"] = after_off; rec["reloadOk"] = ok_reload
    rec["offPersisted"] = bool(after_off["label"] == "Off" and after_off["onCount"] == 0 and not after_off["checked"])
    click_master(page, name)  # -> back on
    settled2 = wait_master(page, name, "On")
    rec["afterOnClick"] = settled2
    reload_and_return(page)
    after_on = [s for s in master_info(page) if s["name"] == name][0]
    rec["afterOnReload"] = after_on
    rec["onRestored"] = bool(after_on["label"] == "On" and after_on["onCount"] == after_on["switchable"] and after_on["checked"])
    rec["pass"] = rec["offPersisted"] and rec["onRestored"]
    print(f"MASTER {vp} {name}: pass={rec['pass']} off={rec['offPersisted']} on={rec['onRestored']}", flush=True)
    results["masters"].append(rec)

def get_checked(page, eid):
    return page.evaluate(f"""() => {{ const c=document.querySelector('[data-auto-id="{eid}"] input.sw'); return c?c.checked:null }}""")

def card_cycle(page, eid, vp):
    orig = get_checked(page, eid)
    if orig is None:
        results["joining_cards"].append({"id": eid, "viewport": vp, "error": "no switch"}); return
    page.locator(f'[data-auto-id="{eid}"] input.sw').click(); page.wait_for_timeout(1800)
    reload_and_return(page); after = get_checked(page, eid); persisted = (after == (not orig))
    minfo = [s for s in master_info(page) if s["name"] == "Joining"][0]
    page.locator(f'[data-auto-id="{eid}"] input.sw').click(); page.wait_for_timeout(1800)
    reload_and_return(page); rv = get_checked(page, eid); restored = (rv == orig)
    rec = {"id": eid, "viewport": vp, "orig": orig, "afterFlip": after, "persisted": persisted,
           "masterAfterFlip": {"label": minfo["label"], "state": minfo["state"], "indeterminate": minfo["indeterminate"]},
           "restoredVal": rv, "restored": restored, "pass": persisted and restored}
    print(f"CARD {vp} {eid}: pass={rec['pass']} masterAfterFlip={minfo['label']}/{minfo['state']}", flush=True)
    results["joining_cards"].append(rec)

JOINING = ["signup_confirmation","signup_confirmation_claim","rejection","recruiter_kit","welcome_followup_creator","welcome_followup_business","profile_completion_reminder","campaign_creator","campaign_crossover","campaign_business_wave","business_application_notice"]

def run_viewport(p, width, height, vp):
    ctx = p.chromium.launch(channel="chromium").new_context(viewport={"width": width, "height": height}) if False else None
    return ctx

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")
    for width, height, vp in [(390, 844, "phone390"), (1280, 900, "desktop")]:
        ctx = browser.new_context(viewport={"width": width, "height": height})
        page = ctx.new_page()
        login(page); print(vp, "goto", goto_auto(page), "cards ok", ensure_auto(page), flush=True)
        if vp == "phone390":
            results["snapshots"]["initial"] = snapshot(page)
        results["layout"][vp] = layout(page, vp.upper())
        page.screenshot(path=f"{OUT}/{vp}-landing.png")
        # Mixed state: turn ONE Joining card off, reload, master must read "Some on" + indeterminate
        eid = "signup_confirmation"
        page.locator(f'[data-auto-id="{eid}"] input.sw').click(); page.wait_for_timeout(1800)
        reload_and_return(page)
        minfo = [s for s in master_info(page) if s["name"] == "Joining"][0]
        results[f"mixed_{vp}"] = minfo
        print(f"MIXED {vp}: {json.dumps(minfo)}", flush=True)
        page.evaluate("""() => { const s=[...document.querySelectorAll('.a307-group')][0]; s.scrollIntoView(); window.scrollBy(0,-70); }""")
        page.wait_for_timeout(500)
        page.screenshot(path=f"{OUT}/{vp}-mixed.png")
        # restore the card
        page.locator(f'[data-auto-id="{eid}"] input.sw').click(); page.wait_for_timeout(1800)
        reload_and_return(page)
        # every card in Joining, individually
        for eid2 in JOINING:
            card_cycle(page, eid2, vp)
        # every section master: off -> reload -> verify -> on -> reload -> verify
        for gname in GROUPS:
            master_cycle(page, gname, vp)
        page.screenshot(path=f"{OUT}/{vp}-fullpage.png", full_page=True)
        results["layout"][vp + "_final"] = layout(page, vp.upper() + "-FINAL")
        if vp == "desktop":
            results["snapshots"]["final"] = snapshot(page)
        ctx.close()
    browser.close()

snap_i, snap_f = results["snapshots"].get("initial", {}), results["snapshots"].get("final", {})
results["snapshots"]["identical"] = (snap_i == snap_f)
results["snapshots"]["diff"] = {k: (snap_i.get(k), snap_f.get(k)) for k in set(snap_i) | set(snap_f) if snap_i.get(k) != snap_f.get(k)}
open(f"{OUT}/results.json", "w").write(json.dumps(results, indent=2))
print("SNAPSHOTS IDENTICAL:", results["snapshots"]["identical"], "diff:", results["snapshots"]["diff"], flush=True)
print("MASTERS PASS:", sum(1 for m in results["masters"] if m["pass"]), "/", len(results["masters"]), flush=True)
print("JOINING CARDS PASS:", sum(1 for c in results["joining_cards"] if c.get("pass")), "/", len(results["joining_cards"]), flush=True)
print("DONE", flush=True)
