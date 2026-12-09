#!/usr/bin/env python3
"""Build -291 FIX 2 check: partner Sales stat band at 1280/390/360
through the admin preview door (view-as Canada demo partner), plus
Wallet at 390px. Usage: fix2-check291.py [before|after]
Asserts per width: 4 cells, cell right edges <= viewport, body
scrollWidth == viewport, every stat-num scrollW <= clientW, both
money values present. Screenshots + measurements JSON land in
fix2-shots/ (before run suffixed -before)."""
import json, os, subprocess, sys, time, urllib.request, http.cookiejar
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

PHASE = sys.argv[1] if len(sys.argv) > 1 else "after"
ROOT = os.path.expanduser("~/workspace/signl-app-build291")
OUT = os.path.join(ROOT, "docs/build-291-proof/fix2-shots")
os.makedirs(OUT, exist_ok=True)
PORT = 8941
BASE = f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"
DB = f"/tmp/signl-fix2-{PHASE}-{int(time.time())}.json"
RESULTS = []
MEASURES = {}

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail else ""), flush=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
log = open(f"/tmp/fix2-{PHASE}-server.log", "w")
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env, stdout=log, stderr=log)

def api(jar, method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        with opener.open(req, timeout=15) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

MEASURE = """() => {
  const band = document.querySelector('.stat-band');
  const cells = band ? [...band.querySelectorAll('.stat-cell')] : [];
  return {
    innerWidth: window.innerWidth,
    bodyScrollWidth: document.body.scrollWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    bandClass: band ? band.className : null,
    bandCols: band ? getComputedStyle(band).gridTemplateColumns : null,
    cells: cells.map(c => { const r = c.getBoundingClientRect(); return {left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width)}; }),
    nums: cells.map(c => { const n = c.querySelector('.stat-num'); return n ? {text: n.textContent.trim(), scrollW: n.scrollWidth, clientW: n.clientWidth, fontSize: getComputedStyle(n).fontSize} : null; })
  };
}"""

suffix = "-before" if PHASE == "before" else ""
try:
    up = False
    for _ in range(80):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r: up = r.status == 200
            if up: break
        except Exception: time.sleep(0.25)
    check("server up", up)
    jar = http.cookiejar.CookieJar()
    st, _ = api(jar, "POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    check("admin login", st == 200)
    st, seeded = api(jar, "POST", "/api/admin/partners/demo-ca")
    check("demo-ca seeded via admin route", st == 200 and seeded.get("created") is True, seeded.get("created"))
    ca_id = seeded["partner"]["id"]

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        for width in (1280, 390, 360):
            height = 900 if width == 1280 else 844
            ctx = browser.new_context(viewport={"width": width, "height": height}, ignore_https_errors=True)
            page = ctx.new_page()
            r = page.request.post(BASE + "/api/auth/login", data={"email": ADMIN_EMAIL, "password": ADMIN_PW})
            check(f"{width}: admin login in browser", r.ok)
            page.goto(BASE + "/", wait_until="domcontentloaded")
            page.wait_for_function("() => typeof go === 'function'", timeout=20000)
            page.wait_for_timeout(1200)
            st = page.evaluate(f"""async () => {{ const r = await fetch('/api/admin/partners/{ca_id}/view', {{method:'POST', headers:{{'Content-Type':'application/json'}}, body:'{{}}'}}); return r.status; }}""")
            check(f"{width}: admin preview door (view-as partner)", st == 200, st)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("() => typeof go === 'function'", timeout=20000)
            page.wait_for_timeout(1200)
            banner = page.inner_text("body")
            check(f"{width}: ADMIN VIEW banner for Canada partner", "ADMIN VIEW" in banner and "Canada" in banner, banner[:120])
            page.evaluate("go('dashboard','Sales')")
            page.wait_for_timeout(900)
            m = page.evaluate(MEASURE)
            MEASURES[f"sales-{width}"] = m
            print(f"  [{width}] Sales measure: {json.dumps(m)}", flush=True)
            check(f"{width}: Sales band carries sales-metrics scope", m["bandClass"] and "sales-metrics" in m["bandClass"], m["bandClass"])
            check(f"{width}: Sales has 4 cells", len(m["cells"]) == 4, m["cells"])
            check(f"{width}: Sales all cell right edges <= viewport", all(c["right"] <= width for c in m["cells"]), m["cells"])
            check(f"{width}: Sales body scrollWidth == viewport", m["bodyScrollWidth"] == width and m["docScrollWidth"] == width, {k: m[k] for k in ("bodyScrollWidth","docScrollWidth")})
            check(f"{width}: Sales every stat-num fits (scrollW <= clientW)", all(n and n["scrollW"] <= n["clientW"] for n in m["nums"]), m["nums"])
            texts = [n["text"] for n in m["nums"] if n]
            check(f"{width}: Sales money values fully present", any("28,906.00" in t for t in texts) and any("18,788.90" in t for t in texts), texts)
            imgs = page.evaluate("() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null).map(i => ({ok: i.complete && i.naturalWidth > 0, src: (i.src||'').slice(0,80)}))")
            check(f"{width}: Sales visible images loaded", all(i["ok"] for i in imgs), imgs[:3])
            page.screenshot(path=os.path.join(OUT, f"partner-sales-{width}{suffix}.png"))
            if width == 390:
                page.evaluate("go('dashboard','Earnings')")
                page.wait_for_timeout(900)
                m2 = page.evaluate(MEASURE)
                MEASURES["wallet-390"] = m2
                print(f"  [390] Wallet measure: {json.dumps(m2)}", flush=True)
                check("390: Wallet band NOT sales-scoped", m2["bandClass"] and "sales-metrics" not in m2["bandClass"], m2["bandClass"])
                check("390: Wallet all cell right edges <= viewport", all(c["right"] <= 390 for c in m2["cells"]), m2["cells"])
                check("390: Wallet body scrollWidth == viewport", m2["bodyScrollWidth"] == 390 and m2["docScrollWidth"] == 390, {k: m2[k] for k in ("bodyScrollWidth","docScrollWidth")})
                check("390: Wallet every stat-num fits (scrollW <= clientW)", all(n and n["scrollW"] <= n["clientW"] for n in m2["nums"]), m2["nums"])
                page.screenshot(path=os.path.join(OUT, f"partner-wallet-390{suffix}.png"))
            ctx.close()
        browser.close()
finally:
    server.terminate()
    with open(os.path.join(OUT, f"fix2-results-{PHASE}.json"), "w") as f:
        json.dump({"phase": PHASE, "passed": sum(1 for r in RESULTS if r["ok"]), "failed": sum(1 for r in RESULTS if not r["ok"]), "measures": MEASURES, "results": RESULTS}, f, indent=2)
    print(f"\nfix2-check291 [{PHASE}]: {sum(1 for r in RESULTS if r['ok'])} passed, {sum(1 for r in RESULTS if not r['ok'])} failed")
