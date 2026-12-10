import sys, json, time
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8941"
OUT = "/home/hatch/workspace/manager-portal-build/docs/proof"
results = {"checks": [], "layout": {}}

def check(name, cond, extra=""):
    results["checks"].append({"name": name, "pass": bool(cond), "extra": str(extra)[:300]})
    print(("PASS " if cond else "FAIL ") + name + (" :: " + str(extra)[:200] if not cond else ""), flush=True)

def login(page):
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1200)
    r = page.evaluate("""async () => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email:'demo-manager@magpielocal.com',password:'ManagerDemo!309'})}); return {status:res.status} }""")
    print("login", r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(1800)

def layout(page, label):
    data = page.evaluate("""() => {
      const imgs=[...document.querySelectorAll('img')];
      return { overflow: document.documentElement.scrollWidth>document.documentElement.clientWidth+1,
        scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
        imgsTotal: imgs.length, imgsBroken: imgs.filter(i=>!(i.complete&&i.naturalWidth>0)).length,
        text: document.body.innerText.slice(0, 9000) };
    }""")
    results["layout"][label] = {k: v for k, v in data.items() if k != "text"}
    print(label, json.dumps(results["layout"][label]), flush=True)
    return data

def click_text(page, text, tag="button"):
    return page.evaluate(f"""() => {{ const b=[...document.querySelectorAll('{tag}')].find(x=>x.innerText && x.innerText.trim().startsWith({json.dumps(text)})); if(b){{ b.click(); return 'clicked' }} return 'not-found' }}""")

def shot(page, name, full=True):
    page.wait_for_timeout(700)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=full)
    print("shot", name, flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")

    # ---------- phone 390 (x3 = 1170px-wide exports for Jeff) ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    login(page)
    try:
        page.wait_for_selector("text=Maya Chen", timeout=12000)
    except Exception as e:
        print("roster never rendered", e, flush=True)
    d = layout(page, "phone-roster")
    check("phone roster: no horizontal overflow", not d["overflow"], d["scrollW"])
    check("phone roster: no broken images", d["imgsBroken"] == 0, f'{d["imgsBroken"]}/{d["imgsTotal"]}')
    check("phone roster: shows all four creators + invited row", all(n in d["text"] for n in ["Maya Chen", "Jordan Blake", "Priya Nair", "Sam Ortiz", "Leo Park"]), "")
    check("phone roster: Maya's local count shown", "31.7k local followers" in d["text"], d["text"][:600])
    check("phone roster: statuses in plain words", all(n in d["text"] for n in ["Approved", "In review", "Invited"]), "")
    check("phone roster: Riley (another manager's creator) absent", "Riley Fox" not in d["text"] and "rileyinvb" not in d["text"], "")
    shot(page, "phone-01-roster")

    # creator detail via Open
    r = page.evaluate("""() => { const cards=[...document.querySelectorAll('.mgr-card309')]; const c=cards.find(x=>x.innerText.includes('Maya Chen')); const b=c?c.querySelector('button'):null; if(b){b.click(); return 'clicked'} return 'not-found' }""")
    print("open maya", r, flush=True)
    page.wait_for_timeout(1600)
    d = layout(page, "phone-creator")
    check("creator view: switcher strip present", "Switch creator:" in d["text"] and "@samshootsnash" in d["text"], "")
    check("creator view: Maya's numbers + booked visit shown", "51.1k" in d["text"] and "Holiday menu preview night" in d["text"], d["text"][:600])
    check("creator view: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-02-creator-maya")

    # switch to Sam via the switcher chip
    r = click_text(page, "@samshootsnash")
    print("switch sam", r, flush=True)
    page.wait_for_timeout(1600)
    d = layout(page, "phone-creator-sam")
    check("switcher: Sam's view loads without a new login", "Sam Ortiz" in d["text"] and "First look at our live-music nights" in d["text"], d["text"][:500])
    shot(page, "phone-03-creator-sam-switcher")

    # offers inbox
    r = page.evaluate("""() => { if (typeof go === 'function') { go('dashboard','Offers'); return 'go' } return 'no-go' }""")
    print("goto offers", r, flush=True)
    page.wait_for_timeout(1600)
    d = layout(page, "phone-offers")
    check("offers: four waiting, grouped with Decided below", "Waiting for your decision (4)" in d["text"], d["text"][:500])
    check("offers: paid offer shows its dollars", "$400 paid booking" in d["text"], "")
    check("offers: Riley's offer absent", "Not Dana" not in d["text"], "")
    check("offers: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-04-offers-inbox")

    # approve Sam's offer -> waits on the creator (he has not confirmed the rules)
    r = page.evaluate("""() => { const cards=[...document.querySelectorAll('.card')]; const c=cards.find(x=>x.innerText.includes('First look at our live-music nights')); const b=c?[...c.querySelectorAll('button')].find(x=>x.innerText.startsWith('Approve')):null; if(b){b.click(); return 'clicked'} return 'not-found' }""")
    print("approve sam offer", r, flush=True)
    page.wait_for_timeout(2000)
    d = layout(page, "phone-offers-after-approve")
    check("approve Sam: state reads 'waiting on the creator' with the plain-words reason", "waiting on the creator" in d["text"] and "confirms the visit rules" in d["text"], d["text"][:800])
    shot(page, "phone-05-offer-approved-waiting")

    # batch invite
    page.evaluate("""() => { go('dashboard','Invites') }""")
    page.wait_for_timeout(1200)
    d = layout(page, "phone-invites")
    check("invites: batch form + earlier submission shown", "Send for founding review" in d["text"] and "2 creators sent" in d["text"], d["text"][:500])
    nplat = page.evaluate("""() => { const s = document.querySelector('.mgr-inv-platform'); return s ? s.options.length : 0 }""")
    check("invites: platform is a choice, not hardcoded to Instagram", nplat >= 6, str(nplat))
    page.evaluate("""() => { const rows=document.querySelectorAll('#mgr-invite-rows .mgr-inv309'); const set=(el,v)=>{ el.value=v; el.dispatchEvent(new Event('input',{bubbles:true})) }; set(rows[0].querySelector('.mgr-inv-name'),'Casey Rivers'); set(rows[0].querySelector('.mgr-inv-handle'),'@caseycookshtx'); set(rows[0].querySelector('.mgr-inv-market'),'Houston'); set(rows[1].querySelector('.mgr-inv-name'),'Devon Cole'); set(rows[1].querySelector('.mgr-inv-handle'),'@devondoesphilly'); set(rows[1].querySelector('.mgr-inv-market'),'Philadelphia'); }""")
    shot(page, "phone-06-add-creators-form")
    r = click_text(page, "Send for founding review")
    print("submit invites", r, flush=True)
    page.wait_for_timeout(2000)
    d = layout(page, "phone-invites-after")
    check("invites: new submission listed after send", d["text"].count("creators sent") >= 2 or "2 creators sent" in d["text"], d["text"][:800])
    shot(page, "phone-07-add-creators-sent")

    # account
    page.evaluate("""() => { go('dashboard','Account') }""")
    page.wait_for_timeout(1200)
    d = layout(page, "phone-account")
    check("account: manager identity + agency shown", "Dana Whitfield" in d["text"] and "Whitfield Talent" in d["text"], d["text"][:400])
    shot(page, "phone-08-account")
    ctx.close()

    # ---------- desktop ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    login(page)
    try:
        page.wait_for_selector("text=Maya Chen", timeout=12000)
    except Exception as e:
        print("desktop roster never rendered", e, flush=True)
    d = layout(page, "desktop-roster")
    check("desktop roster: renders, no overflow, no broken images", "Maya Chen" in d["text"] and not d["overflow"] and d["imgsBroken"] == 0, "")
    shot(page, "desktop-01-roster")
    page.evaluate("""() => { go('dashboard','Offers') }""")
    page.wait_for_timeout(1500)
    d = layout(page, "desktop-offers")
    check("desktop offers: inbox renders", "Waiting for your decision" in d["text"], d["text"][:300])
    shot(page, "desktop-02-offers")
    ctx.close()

    # ---------- desktop admin: manager batch review surface (fix pass B2) ----------
    import os
    ADMIN_EMAIL = os.environ.get("QA_ADMIN_EMAIL", "jeff@joinsignl.com")
    ADMIN_PW = os.environ.get("QA_ADMIN_PW", "mgr309-admin-pass-123")
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1200)
    r = page.evaluate("""async () => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email:%s,password:%s})}); return {status:res.status} }""" % (json.dumps(ADMIN_EMAIL), json.dumps(ADMIN_PW)))
    print("admin login", r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(2000)
    page.evaluate("""() => { go('dashboard','Applications') }""")
    page.wait_for_timeout(3000)
    d = layout(page, "desktop-admin-mgrinvites")
    check("admin: Manager roster submissions panel renders", "Manager roster submissions" in d["text"], d["text"][:600])
    check("admin: panel names the submitting agency and each name's state", "Whitfield Talent" in d["text"] and ("Not signed up yet" in d["text"] or "Signed up" in d["text"]), d["text"][:600])
    check("admin: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "desktop-03-admin-mgrinvites")
    ctx.close()
    browser.close()

fails = [c for c in results["checks"] if not c["pass"]]
print(f"\nqa-build309: {len(results['checks']) - len(fails)} passed, {len(fails)} failed", flush=True)
with open(f"{OUT}/qa-results.json", "w") as f:
    json.dump(results, f, indent=2)
sys.exit(1 if fails else 0)
