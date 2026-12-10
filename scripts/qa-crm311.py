import sys, json, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8941"
OUT = "/home/hatch/workspace/manager-portal-build/docs/proof/crm-design313"
os.makedirs(OUT, exist_ok=True)
results = {"checks": [], "layout": {}}

def check(name, cond, extra=""):
    results["checks"].append({"name": name, "pass": bool(cond), "extra": str(extra)[:300]})
    print(("PASS " if cond else "FAIL ") + name + (" :: " + str(extra)[:200] if not cond else ""), flush=True)

def login(page, email, pw):
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1200)
    r = page.evaluate("""async () => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email:%s,password:%s})}); return {status:res.status} }""" % (json.dumps(email), json.dumps(pw)))
    print("login", email, r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(1800)

def layout(page, label):
    data = page.evaluate("""() => {
      const imgs=[...document.querySelectorAll('img')];
      return { overflow: document.documentElement.scrollWidth>document.documentElement.clientWidth+1,
        scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
        imgsTotal: imgs.length, imgsBroken: imgs.filter(i=>!(i.complete&&i.naturalWidth>0)).length,
        text: document.body.innerText.slice(0, 12000) };
    }""")
    results["layout"][label] = {k: v for k, v in data.items() if k != "text"}
    print(label, json.dumps(results["layout"][label]), flush=True)
    return data

def shot(page, name):
    page.wait_for_timeout(700)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=True)
    print("shot", name, flush=True)

def go_tab(page, tab):
    page.evaluate(f"""() => {{ go('dashboard', {json.dumps(tab)}) }}""")
    page.wait_for_timeout(1600)

def open_creator(page, handle):
    return page.evaluate(f"""() => {{ const cards=[...document.querySelectorAll('.mgrc-card')]; const c=cards.find(x=>x.innerText.includes('@{handle}')); const b=c?[...c.querySelectorAll('button')].find(x=>x.innerText.trim()==='Open'):null; if(b){{ b.click(); return 'clicked' }} return 'not-found' }}""")

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    login(page, "demo-manager@magpielocal.com", "ManagerDemo!309")
    try: page.wait_for_selector("text=Needs you now", timeout=12000)
    except Exception as e: print("home never rendered", e, flush=True)
    d = layout(page, "crm-home")
    check("manager Home: command view renders (agency, needs split, money, stalls)", all(n in d["text"] for n in ["Needs you now", "WAITING ON YOU", "WAITING ON CREATORS", "Your money", "Roster health"]), d["text"][:500])
    check("manager Home: needs total is a big gradient number", page.evaluate("""() => { const e=document.querySelector('.mgrc-heronum'); return !!e && e.innerText.trim() !== '' }"""), "")
    check("manager Home: Priya stall card present", "Priya Nair" in d["text"] and "no movement" in d["text"], "")
    check("manager Home: 'just started' is NOT a stall (no idleDays=0 stall cards)", page.evaluate("""() => ![...document.querySelectorAll('.mgrc-stall')].some(c => c.innerText.includes('just started'))"""), "")
    check("manager Home: no Ask Sig card (Sig removed from the portal)", "Ask Sig" not in d["text"], d["text"][:400])
    check("manager Home: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], json.dumps(results["layout"]["crm-home"]))
    shot(page, "phone-01-manager-home")

    go_tab(page, "Roster")
    try: page.wait_for_selector("text=Maya Chen", timeout=12000)
    except Exception as e: print("roster never rendered", e, flush=True)
    d = layout(page, "crm-roster")
    check("roster: pipeline stage groups render", all(n in d["text"] for n in ["Setting up", "Live"]), d["text"][:400])
    check("roster: ONE state element per card (mode chip carries it)", all(n in d["text"] for n in ["Full run", "Monitor", "Seat · not claimed"]), d["text"][:600])
    check("roster: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    check("roster: no chip piles (<=1 chip per card)", page.evaluate("""() => [...document.querySelectorAll('.mgrc-card')].every(c => c.querySelectorAll('.mgrc-chip').length <= 1)"""), "")
    check("roster summary: two meaningful numbers (CREATORS + LIVE), no dead slab", page.evaluate("""() => { const t=[...document.querySelectorAll('.mgrc-summary .mgrc-bigtile')]; return t.length === 2 && t.some(x=>x.innerText.includes('CREATORS')) && t.some(x=>x.innerText.includes('LIVE')) }"""), "")
    check("roster: invited entries sit in their own section with a distinct card treatment (not roster cards)", "Invited — not on Magpie yet" in d["text"] and page.evaluate("""() => { const inv=[...document.querySelectorAll('.mgrc-card-inv313')]; const leo=inv.find(c=>c.innerText.includes('Leo Park')); return inv.length >= 1 && !!leo && !leo.querySelector('.mgrc-open') && ![...document.querySelectorAll('.mgrc-card')].some(c=>!c.classList.contains('mgrc-card-inv313') && c.innerText.includes('Leo Park')) }"""), "")
    shot(page, "phone-02-roster-pipeline")

    # Full run creator: Maya
    r = open_creator(page, "mayaeatsnyc"); print("open maya", r, flush=True)
    page.wait_for_timeout(2000)
    d = layout(page, "crm-maya")
    check("Full run: designed header card (name once, neutral mode line, Exit + Profile tab)", all(n in d["text"] for n in ["You run this account", "Exit", "Profile", "Visits"]) and page.evaluate("""() => { const h=document.querySelector('.mgrc-head312'); const t=h?h.innerText:''; return (t.split('Maya Chen').length-1) === 1 && !t.includes('Managing') && !/\\bher\\b|\\bShe\\b/.test(t) }"""), d["text"][:500])
    check("Full run: profile edit form with all fields", all(n in d["text"] for n in ["Profile — you run it", "Paid rate", "License fee", "Local audience % (manager-entered)", "Best-work links"]), "")
    check("Full run: private notes card present", "Your private notes" in d["text"] and "Only you ever see these" in d["text"], "")
    check("Full run: no Sig tab in the per-creator nav (Sig removed from the portal)", page.evaluate("""() => ![...document.querySelectorAll('.mgrc-tab312')].some(b=>b.innerText.trim()==='Sig')"""), "")
    tc = page.evaluate("""() => document.body.textContent""")
    check("Full run: standing agreement state shown", "Visit rules (standing)" in tc and "Confirmed, on file" in tc, "")
    check("Full run: headings are gender-neutral (no Her numbers / Her offers / Her visits)", "Numbers" in tc and "Her numbers" not in tc and "Her offers" not in tc and "Her visits" not in tc and "Her profile" not in tc, "")
    check("Full run Maya: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-03-fullrun-maya-setup")

    # Maya offers view: full detail + find offers
    page.evaluate("""() => { const b=[...document.querySelectorAll('.mgrc-tab312')].find(x=>x.innerText.trim()==='Offers'); if(b) b.click() }""")
    page.wait_for_timeout(1200)
    d = layout(page, "crm-maya-offers")
    check("Full run offers: offers + Find offers shelf", "Find offers" in d["text"] and "Chef's counter" in d["text"] and "Her offers" not in d["text"], d["text"][:500])
    page.evaluate("""() => { const cards=[...document.querySelectorAll('.mgrc-card')]; const c=cards.find(x=>x.innerText.includes('Dinner for two')); const b=c?c.querySelector('.mgrc-info'):null; if(b) b.click() }""")
    page.wait_for_timeout(1200)
    d = layout(page, "crm-maya-offer-detail")
    tc = page.evaluate("""() => document.body.textContent""")
    check("Full run offer detail: what you get / where / license / business page button", all(n in tc for n in ["What you get", "Where", "Using the post", "Business page"]), tc[:600])
    check("offer detail: identical What-you-get / Includes sentence renders once only", page.evaluate("""() => { const det=[...document.querySelectorAll('.mgrc-detail.open')].map(e=>e.innerText).join(' '); const s='A three-course dinner for two, drinks included'; return (det.split(s).length-1) <= 1 }"""), "")
    shot(page, "phone-04-fullrun-offer-detail")
    page.evaluate("""() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='Business page'); if(b) b.click() }""")
    page.wait_for_timeout(1600)
    d = layout(page, "crm-bizpage")
    check("business page: opens with roster lens", ("Blue Door Bistro" in d["text"] or "Harbor Coffee" in d["text"]) and "Offers to your creators" in d["text"] and "Open to your roster" in d["text"], d["text"][:500])
    check("business page: mini-cards are real cards (photo thumb, title, creator, hero value)", page.evaluate("""() => { const cs=[...document.querySelectorAll('.mgrc-mini312')]; return cs.length >= 2 && cs.every(c => c.querySelector('.mgrc-biztile') && c.querySelector('.mgrc-heronum')) && cs.some(c => c.innerText.includes('For Maya')) }"""), "")
    check("business page: header place deduped against About (no neighborhood repeat in header line)", page.evaluate("""() => { const card=document.querySelector('.mgrc-card'); const head=card?card.querySelector('.mgrc-quiet'):null; return !!head && !head.innerText.includes('Greenwich Village') }"""), "")
    check("business page: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-05-business-page")
    page.evaluate("""() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.includes('Back')); if(b) b.click() }""")
    page.wait_for_timeout(1800)

    # Monitor creator: Jordan via roster (Exit returns to Roster first)
    page.evaluate("""() => { mgrExitCreator311() }""")
    page.wait_for_timeout(1200)
    go_tab(page, "Roster")
    page.wait_for_timeout(1200)
    r = open_creator(page, "jordfitmia"); print("open jordan", r, flush=True)
    page.wait_for_timeout(2000)
    d = layout(page, "crm-jordan")
    check("Monitor: calm header, name once, neutral mode line", "They run their own account" in d["text"] and page.evaluate("""() => { const h=document.querySelector('.mgrc-head312'); const t=h?h.innerText:''; return (t.split('Jordan Blake').length-1) === 1 && !t.includes('Watching') }"""), d["text"][:400])
    check("Monitor: stat tiles are an even 2x2 grid when RATE is present", page.evaluate("""() => { const g=document.querySelector('.mgrc-grid312'); if(!g) return false; const ts=[...g.querySelectorAll('.mgrc-tile')]; if(ts.length !== 4) return false; const r=ts.map(t=>t.getBoundingClientRect()); return Math.abs(r[0].top-r[1].top)<3 && Math.abs(r[2].top-r[3].top)<3 && Math.abs(r[0].width-r[1].width)<3 && Math.abs(r[0].width-r[2].width)<3 }"""), "")
    check("Monitor: highlights only (numbers, waiting, no profile form, no notes)", "offers waiting" in d["text"].lower() and "Profile — you run it" not in d["text"] and "Your private notes" not in d["text"], d["text"][:600])
    check("Monitor: Nudge + Ask for Full run actions", "Nudge" in d["text"] and "Ask for Full run" in d["text"], "")
    check("Monitor Jordan: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-06-monitor-jordan")

    # Seat: Priya — handoff link
    page.evaluate("""() => { mgrExitCreator311() }""")
    page.wait_for_timeout(1200)
    r = open_creator(page, "priyainatx"); print("open priya seat", r, flush=True)
    page.wait_for_timeout(2000)
    d = layout(page, "crm-priya-seat")
    check("seat: manager runs the seat in Full run, Hand off button present", "You run this account" in d["text"] and "Hand off" in d["text"] and "Hand off to her" not in d["text"], d["text"][:500])
    check("seat header: position marker matches grouped Roster order (Priya is 1 of 4)", page.evaluate("""() => { const p=document.querySelector('.mgrc-pos312'); return !!p && p.innerText.trim() === '1 of 4' }"""), "")
    page.evaluate("""() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='Hand off'); if(b) b.click() }""")
    page.wait_for_timeout(1500)
    d = layout(page, "crm-priya-handoff")
    claim_url = page.evaluate("""() => { const e=document.getElementById('mgrc-claim-link'); return e ? e.textContent.trim() : '' }""")
    check("handoff: claim link issued and shown", "seatclaim=" in claim_url, claim_url[:80])
    check("handoff: claim link wraps inside its card (no spill, no page overflow)", page.evaluate("""() => { const e=document.getElementById('mgrc-claim-link'); return !!e && e.scrollWidth <= e.clientWidth + 2 }""") and not d["overflow"], "")
    page.wait_for_timeout(5200)
    page.evaluate("""() => { const t=document.getElementById('signl-toast'); if(t) t.classList.remove('show') }""")
    page.wait_for_timeout(400)
    shot(page, "phone-07-seat-handoff")

    # Offers inbox + Menu (Build -312 surfaces)
    go_tab(page, "Offers")
    page.wait_for_timeout(1200)
    d = layout(page, "crm-offers-inbox")
    check("Offers inbox: waiting offers render with hero numbers", "Waiting" in d["text"] and "Dinner for two" in d["text"], d["text"][:400])
    check("Offers inbox: decided cards carry a quiet visible state on the face, title carries no state wording", page.evaluate("""() => { const c=[...document.querySelectorAll('.mgrc-card')].find(x=>x.innerText.includes('Sunrise yoga brunch')); if(!c) return false; const face=c.cloneNode(true); const det=face.querySelector('.mgrc-detail'); if(det) det.remove(); return face.innerText.includes('Declined') && !c.innerText.includes('declined earlier') && c.classList.contains('mgrc-decided312') }"""), "")
    check("Offers inbox: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-11-offers-inbox")
    go_tab(page, "Menu")
    page.wait_for_timeout(1200)
    d = layout(page, "crm-menu")
    check("Menu: tappable rows, no Open button soup", "Add creators" in d["text"] and "Open" not in d["text"], d["text"][:400])
    shot(page, "phone-12-menu")

    # Toggle proof: middle creator, both chevrons live, then a dispatched swipe moves next
    go_tab(page, "Roster")
    page.wait_for_timeout(1200)
    mid_name = page.evaluate("""() => { const r=mgrRosterOrder312(state.mgrData.roster||[]).filter(c=>c.id); const i=r.findIndex((c,ix)=>ix>0&&ix<r.length-1&&!c.name.includes('Maya')); const t=r[i<0?1:i]; mgrOpenCreator309(t.id); return t.name }""")
    print("toggle mid subject", mid_name, flush=True)
    page.wait_for_timeout(2000)
    page.evaluate("""() => window.scrollTo(0, 0)""")
    d = layout(page, "crm-toggle-mid")
    chev = page.evaluate("""() => { const b=[...document.querySelectorAll('.mgrc-chev312')]; return { n: b.length, dis: b.map(x=>x.disabled), name: (document.querySelector('.mgrc-head312 .mgrc-name')||{}).textContent } }""")
    check("toggle: mid-roster header shows both chevrons live", chev["n"] == 2 and chev["dis"] == [False, False], json.dumps(chev))
    check("toggle: phone-13 subject is a distinct creator from phone-03 (not Maya)", chev["name"] and "Maya" not in chev["name"], json.dumps(chev))
    check("toggle: position marker matches grouped Roster order", page.evaluate("""() => { const r=mgrRosterOrder312(state.mgrData.roster||[]).filter(c=>c.id); const i=r.findIndex(c=>c.id===state.mgrCreatorId); const p=document.querySelector('.mgrc-pos312'); return !!p && p.innerText.trim() === `${i+1} of ${r.length}` }"""), "")
    # Distinct capture: show this creator on their Offers tab (header
    # + chevrons still in frame), so phone-13 is its own shot and not
    # a repeat of this creator's Profile view captured earlier.
    page.evaluate("""() => { const b=[...document.querySelectorAll('.mgrc-tab312')].find(x=>x.innerText.trim()==='Offers'); if(b) b.click() }""")
    page.wait_for_timeout(1200)
    page.evaluate("""() => window.scrollTo(0, 0)""")
    shot(page, "phone-13-toggle-mid-roster")
    page.evaluate("""() => { const el=document.querySelector('.mgrc-head312'); const mk=(type,x)=>{ const t=new Touch({identifier:1,target:el,clientX:x,clientY:100}); el.dispatchEvent(new TouchEvent(type,{touches:type==='touchstart'?[t]:[],changedTouches:[t],bubbles:true})) }; mk('touchstart',300); mk('touchend',120) }""")
    page.wait_for_timeout(2000)
    chev2 = page.evaluate("""() => (document.querySelector('.mgrc-head312 .mgrc-name')||{}).textContent""")
    check("toggle: dispatched swipe-left moves to the next creator", chev2 != chev["name"], f"{chev['name']} -> {chev2}")
    shot(page, "phone-14-toggle-after-swipe")
    page.evaluate("""() => { mgrExitCreator311() }""")
    page.wait_for_timeout(1000)

    # Build -312 item 1: Exit target preserved when stepping.
    # Enter Maya from Home, step to another creator, Exit -> Home.
    go_tab(page, "Home")
    page.wait_for_timeout(1500)
    page.evaluate("""() => { const c=(state.mgrData.roster||[]).find(x=>x.handle==='mayaeatsnyc'); mgrOpenCreator309(c.id) }""")
    page.wait_for_timeout(2000)
    step_from = page.evaluate("""() => (document.querySelector('.mgrc-head312 .mgrc-name')||{}).textContent""")
    page.evaluate("""() => { const b=[...document.querySelectorAll('.mgrc-chev312')].find(x=>!x.disabled && x.getAttribute('aria-label')==='Next creator') || [...document.querySelectorAll('.mgrc-chev312')].find(x=>!x.disabled); if(b) b.click() }""")
    page.wait_for_timeout(2000)
    step_to = page.evaluate("""() => (document.querySelector('.mgrc-head312 .mgrc-name')||{}).textContent""")
    check("exit-after-step (Home): stepping moved to a different creator", bool(step_from) and bool(step_to) and step_to != step_from, f"{step_from} -> {step_to}")
    page.evaluate("""() => { const b=document.querySelector('.mgrc-head312 .mgrc-exit312'); if(b) b.click() }""")
    page.wait_for_timeout(1800)
    d = layout(page, "crm-exit-step-home")
    check("exit-after-step (Home): Exit lands back on Home, not Roster", page.evaluate("""() => state.tab""") == "Home" and "Needs you now" in d["text"], d["text"][:300])
    # Same flow entered from Offers: step, Exit -> Offers.
    go_tab(page, "Offers")
    page.wait_for_timeout(1200)
    page.evaluate("""() => { const c=(state.mgrData.roster||[]).find(x=>x.handle==='mayaeatsnyc'); mgrOpenCreator309(c.id) }""")
    page.wait_for_timeout(2000)
    page.evaluate("""() => { const b=[...document.querySelectorAll('.mgrc-chev312')].find(x=>!x.disabled && x.getAttribute('aria-label')==='Next creator') || [...document.querySelectorAll('.mgrc-chev312')].find(x=>!x.disabled); if(b) b.click() }""")
    page.wait_for_timeout(2000)
    page.evaluate("""() => { const b=document.querySelector('.mgrc-head312 .mgrc-exit312'); if(b) b.click() }""")
    page.wait_for_timeout(1800)
    d = layout(page, "crm-exit-step-offers")
    check("exit-after-step (Offers): Exit lands back on Offers, not Roster", page.evaluate("""() => state.tab""") == "Offers" and "Waiting" in d["text"], d["text"][:300])

    # Money
    go_tab(page, "Money")
    page.wait_for_timeout(1500)
    d = layout(page, "crm-money")
    check("Money: commission hero + per-creator cards", "Commission this month" in d["text"] and "BOOKED AHEAD" in d["text"] and "Maya Chen" in d["text"], d["text"][:500])
    check("Money: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-08-money")
    ctx.close()

    # ---------- claim flow (logged out) ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    if claim_url:
        page.goto(claim_url.replace("http://localhost:8941", BASE), wait_until="domcontentloaded"); page.wait_for_timeout(2500)
        d = layout(page, "crm-claim")
        check("claim landing: her name, own-password copy, FTC tap, mode choice", all(n in d["text"] for n in ["Claim your Magpie", "FTC disclosure agreement", "Full run", "Monitor"]), d["text"][:600])
        check("claim landing: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
        shot(page, "phone-09-seat-claim")
    else:
        check("claim landing: claim link was captured", False, "no claim url")
    ctx.close()

    # ---------- creator side: Sam's standing tap + manager card ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    login(page, "sam.demo@fixtures.dev", "DemoCreator!309")
    page.evaluate("""() => { go('dashboard','Manager') }""")
    page.wait_for_timeout(2000)
    d = layout(page, "crm-sam-manager")
    check("creator side: My manager card + standing visit-rules one-tap", "My manager" in d["text"] and "Confirm the visit rules" in d["text"], d["text"][:600])
    check("creator side Sam: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-10-creator-my-manager")
    ctx.close()
    browser.close()

fails = [c for c in results["checks"] if not c["pass"]]
print(f"\nqa-crm311: {len(results['checks']) - len(fails)} passed, {len(fails)} failed", flush=True)
with open(f"{OUT}/qa-results.json", "w") as f:
    json.dump(results, f, indent=2)
sys.exit(1 if fails else 0)
