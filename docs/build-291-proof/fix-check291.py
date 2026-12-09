#!/usr/bin/env python3
"""Build -291 FIX check: the partner Sales stat band at 390px and
360px through the admin preview door (view-as the Canada demo
partner), plus Home and Wallet band regression measurements at
390px. Asserts: every band cell's right edge <= viewport width,
body scrollWidth == viewport width, and every stat-num's text
fits its box (scrollWidth <= clientWidth, no clipping)."""
import json, os, subprocess, sys, time, urllib.request, http.cookiejar
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build291")
OUT = os.path.join(ROOT, "docs/build-291-proof/fix-shots")
os.makedirs(OUT, exist_ok=True)
PORT = 8937
BASE = f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"
DB = f"/tmp/signl-fix291-{int(time.time())}.json"
RESULTS = []

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:500]})
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail else ""), flush=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
log = open("/tmp/fix291-server.log", "w")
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
    cells: cells.map(c => { const r = c.getBoundingClientRect(); return {left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width)}; }),
    nums: cells.map(c => { const n = c.querySelector('.stat-num'); return n ? {text: n.textContent.trim(), scrollW: n.scrollWidth, clientW: n.clientWidth, fontSize: getComputedStyle(n).fontSize} : null; })
  };
}"""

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
    check("demo-ca seeded via admin route", st == 200 and seeded.get("created") is True, seeded)
    ca_id = seeded["partner"]["id"]

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        for width in (390, 360):
            ctx = browser.new_context(viewport={"width": width, "height": 844}, ignore_https_errors=True)
            page = ctx.new_page()
            r = page.request.post(BASE + "/api/auth/login", data={"email": ADMIN_EMAIL, "password": ADMIN_PW})
            check(f"{width}: admin login in browser", r.ok)
            page.goto(BASE + "/", wait_until="domcontentloaded")
            page.wait_for_function("() => typeof go === 'function'", timeout=20000)
            page.wait_for_timeout(1200)
            # Admin preview door: view-as the Canada demo partner, then reload.
            st = page.evaluate(f"""async () => {{ const r = await fetch('/api/admin/partners/{ca_id}/view', {{method:'POST', headers:{{'Content-Type':'application/json'}}, body:'{{}}'}}); return r.status; }}""")
            check(f"{width}: admin preview door (view-as partner)", st == 200, st)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("() => typeof go === 'function'", timeout=20000)
            page.wait_for_timeout(1200)
            banner = page.inner_text("body")
            check(f"{width}: ADMIN VIEW banner for Canada partner", "ADMIN VIEW" in banner and "Canada" in banner, banner[:160])
            page.evaluate("go('dashboard','Sales')")
            page.wait_for_timeout(900)
            m = page.evaluate(MEASURE)
            print(f"  [{width}] Sales measure: {json.dumps(m)}", flush=True)
            check(f"{width}: Sales band carries sales-metrics scope", m["bandClass"] and "sales-metrics" in m["bandClass"], m["bandClass"])
            check(f"{width}: Sales has 4 cells", len(m["cells"]) == 4, m["cells"])
            check(f"{width}: Sales all cell right edges <= viewport", all(c["right"] <= width for c in m["cells"]), m["cells"])
            check(f"{width}: Sales body scrollWidth == viewport", m["bodyScrollWidth"] == width and m["docScrollWidth"] == width, m)
            check(f"{width}: Sales every stat-num text fits (no clip)", all(n and n["scrollW"] <= n["clientW"] for n in m["nums"]), m["nums"])
            texts = [n["text"] for n in m["nums"] if n]
            check(f"{width}: Sales revenue value fully present", any("28,906.00" in t for t in texts), texts)
            check(f"{width}: Sales share value fully present", any("18,788.90" in t for t in texts), texts)
            imgs = page.evaluate("() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null).map(i => ({ok: i.complete && i.naturalWidth > 0, src: (i.src||'').slice(0,80)}))")
            check(f"{width}: Sales visible images loaded", all(i["ok"] for i in imgs), imgs[:3])
            page.screenshot(path=os.path.join(OUT, f"partner-sales-{width}.png"))
            if width == 390:
                for tab, name in [("Home", "partner-home"), ("Earnings", "partner-wallet")]:
                    page.evaluate(f"go('dashboard','{tab}')")
                    page.wait_for_timeout(900)
                    m2 = page.evaluate(MEASURE)
                    print(f"  [390] {tab} measure: {json.dumps(m2)}", flush=True)
                    # Partner Home has no .stat-band by design (partnerHomeHtml
                    # renders none); Wallet's band must be present and unscoped.
                    if tab == "Home":
                        check("390: Home has no stat-band by design, no overflow", m2["bandClass"] is None and m2["bodyScrollWidth"] == 390, m2)
                    else:
                        check(f"390: {tab} band NOT sales-scoped", m2["bandClass"] and "sales-metrics" not in m2["bandClass"], m2["bandClass"])
                    check(f"390: {tab} all cell right edges <= viewport", all(c["right"] <= 390 for c in m2["cells"]), m2["cells"])
                    check(f"390: {tab} body scrollWidth == viewport", m2["bodyScrollWidth"] == 390 and m2["docScrollWidth"] == 390, m2)
                    check(f"390: {tab} every stat-num text fits (no clip)", all(n and n["scrollW"] <= n["clientW"] for n in m2["nums"]), m2["nums"])
                    page.screenshot(path=os.path.join(OUT, f"{name}-390.png"))
            ctx.close()
        browser.close()
finally:
    server.terminate()
    with open(os.path.join(OUT, "fix-results.json"), "w") as f:
        json.dump({"passed": sum(1 for r in RESULTS if r["ok"]), "failed": sum(1 for r in RESULTS if not r["ok"]), "results": RESULTS}, f, indent=2)
    print(f"\nfix-check291: {sum(1 for r in RESULTS if r['ok'])} passed, {sum(1 for r in RESULTS if not r['ok'])} failed")
