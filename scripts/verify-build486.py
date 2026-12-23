# Build -486 verification: payload equivalence between the
# pristine origin/main tree (control) and the -486 tree (fixed),
# serving COPIES OF THE SAME seeded local store.
#
# What it proves:
#   1. GET /api/public/totals on the fixed tree returns the
#      control tree's numbers exactly (first call = the old
#      computation, which now also writes the snapshot), and the
#      second call serves the stored snapshot (asOf frozen at
#      the stored computedAt, numbers unchanged).
#   2. After the background refresh runs on the fixed tree, the
#      snapshot records exist (config:adminMarketRows +
#      config:adminHomeSummary) and GET /admin/markets serves a
#      payload deep-equal to the control tree's live compute.
#   3. The config overlay is live: toggling a market live on the
#      fixed tree flips that row's `live` on the very next read
#      while its counts stay the snapshot's.
#   4. GET /me/pitches and GET /me/money for a seeded creator
#      (tester business + deleted business in the joins) are
#      deep-equal between the trees.
#
# Run: python3 scripts/verify-build486.py
import http.cookiejar
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
import urllib.error

FIXED_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTROL_ROOT = os.path.expanduser("~/workspace/signl-app-build486-control")
TS = int(time.time())
BASE_DB = f"/tmp/signl-verify486-base-{TS}.json"
DBS = {"control": f"/tmp/signl-verify486-control-{TS}.json", "fixed": f"/tmp/signl-verify486-fixed-{TS}.json"}
PORTS = {"control": 8975, "fixed": 8977}
ADMIN_EMAIL = "jeff@joinsignl.com"
ADMIN_PASSWORD = "<redacted>"
CREATOR_EMAIL = "c1@fixtures.dev"
CREATOR_PASSWORD = "<redacted>"
SWEEP = "sweep-486"

results = []
def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:400]) if (extra and not cond) else ""))

class Jar:
    def __init__(self):
        self.cj = http.cookiejar.CookieJar()
    def call(self, method, url, body=None, headers=None):
        data = None
        hdrs = dict(headers or {})
        if body is not None:
            data = json.dumps(body).encode()
            hdrs["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, method=method, headers=hdrs)
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cj))
        try:
            with opener.open(req, timeout=30) as r:
                return r.status, r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode("utf-8", "replace")

def api(jar, base, method, path, body=None, headers=None):
    status, text = jar.call(method, base + path, body, headers)
    try:
        return status, json.loads(text)
    except Exception:
        return status, {"_text": text}

def boot(root, db, port):
    env = dict(os.environ)
    env.update({
        "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": db,
        "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PASSWORD,
        "APP_URL": f"http://localhost:{port}",
        "SIGNL_SWEEP_TOKEN": SWEEP,
        # NOT SIGNL_TEST_ALLOW_BUSINESS: it flips TEST_MODE, under
        # which every market reads live and the overlay check below
        # would prove nothing. Nothing here registers a business.
    })
    proc = subprocess.Popen(["node", "scripts/dev-server.mjs", str(port)], cwd=root, env=env,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://localhost:{port}"
    for _ in range(120):
        try:
            with urllib.request.urlopen(base + "/api/bootstrap", timeout=2) as r:
                if r.status == 200:
                    return proc, base
        except Exception:
            time.sleep(0.25)
    proc.kill()
    raise RuntimeError(f"no boot on {port}")

def dbread(path):
    with open(path) as f:
        return json.load(f)

procs = []
try:
    # seed once, copy to both
    env = dict(os.environ); env.update({"SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": BASE_DB, "SEED_PW": CREATOR_PASSWORD})
    r = subprocess.run(["node", "scripts/seed-build486.cjs"], cwd=FIXED_ROOT, env=env, capture_output=True, text=True)
    check("seed writes", r.returncode == 0, r.stderr[-300:])
    for k in DBS:
        shutil.copy(BASE_DB, DBS[k])

    servers = {}
    for name, root in (("control", CONTROL_ROOT), ("fixed", FIXED_ROOT)):
        proc, base = boot(root, DBS[name], PORTS[name])
        procs.append(proc)
        servers[name] = base
        check(f"{name} dev server boots", True)
    CB, FB = servers["control"], servers["fixed"]

    def login(base, email, password):
        jar = Jar()
        s, d = api(jar, base, "POST", "/api/auth/login", {"email": email, "password": password})
        assert s == 200, f"login {email} on {base}: {s} {d}"
        return jar

    payloads = {}
    for name, base in servers.items():
        admin = login(base, ADMIN_EMAIL, ADMIN_PASSWORD)
        creator = login(base, CREATOR_EMAIL, CREATOR_PASSWORD)
        anon = Jar()
        s, totals = api(anon, base, "GET", "/api/public/totals")
        check(f"{name} totals 200", s == 200, f"{s} {totals}")
        s, markets = api(admin, base, "GET", "/api/admin/markets")
        check(f"{name} markets 200", s == 200, f"{s} {str(markets)[:200]}")
        s, pitches = api(creator, base, "GET", "/api/me/pitches")
        check(f"{name} pitches 200", s == 200, f"{s} {str(pitches)[:200]}")
        s, money = api(creator, base, "GET", "/api/me/money")
        check(f"{name} money 200", s == 200, f"{s} {str(money)[:200]}")
        payloads[name] = {"totals": totals, "markets": markets, "pitches": pitches, "money": money, "admin": admin, "anon": anon}

    ct, ft = payloads["control"]["totals"], payloads["fixed"]["totals"]
    check("totals numbers identical (creators/totalFollowers/localFollowers)",
          all(ct.get(k) == ft.get(k) for k in ("creators", "totalFollowers", "localFollowers")),
          f"control={ct} fixed={ft}")
    check("totals are non-trivial (seed math lands)", ct.get("creators") == 5 and ct.get("totalFollowers") > 0 and ct.get("localFollowers") > 0, ct)

    # fixed: second totals call serves the stored snapshot
    s, ft2 = api(payloads["fixed"]["anon"], FB, "GET", "/api/public/totals")
    snap = dbread(DBS["fixed"]).get("config:publicTotals") or {}
    check("totals snapshot record stored by first call", bool(snap) and snap.get("creators") == ct.get("creators"), snap)
    check("second totals call serves the snapshot (asOf == stored computedAt, numbers unchanged)",
          ft2.get("asOf") == snap.get("computedAt") and ft2.get("creators") == ct.get("creators") and ft2.get("totalFollowers") == ct.get("totalFollowers"),
          f"ft2={ft2} snap={snap}")

    # fixed: control markets came from the live compute (no snapshot
    # existed when it was read); the fixed tree read above also used
    # the fallback (no refresh yet) — run the refresh, then compare.
    check("markets equal pre-refresh (fallback path == live compute)",
          payloads["fixed"]["markets"] == payloads["control"]["markets"],
          "payloads differ")
    s, out = api(Jar(), FB, "POST", "/.netlify/functions/admin-home-refresh-background", {"force": True}, {"x-signl-sweep-token": SWEEP})
    check("background refresh runs on fixed tree", s in (200, 202), f"{s} {str(out)[:200]}")
    fdb = dbread(DBS["fixed"])
    check("refresh stored the markets snapshot + home summary",
          "config:adminMarketRows" in fdb and "config:adminHomeSummary" in fdb,
          [k for k in fdb if k.startswith("config:")])
    s, fm2 = api(payloads["fixed"]["admin"], FB, "GET", "/api/admin/markets")
    check("markets served from snapshot deep-equal control live compute",
          fm2 == payloads["control"]["markets"], "payloads differ")

    # overlay: flip Miami live on the fixed tree; next read shows it
    s, tog = api(payloads["fixed"]["admin"], FB, "POST", "/api/admin/markets/toggle", {"market": "Miami", "live": True})
    check("toggle Miami live", s == 200 and tog.get("live") is True, f"{s} {tog}")
    s, fm3 = api(payloads["fixed"]["admin"], FB, "GET", "/api/admin/markets")
    mia_new = next((m for m in fm3.get("markets", []) if m.get("name") == "Miami"), {})
    mia_old = next((m for m in payloads["control"]["markets"].get("markets", []) if m.get("name") == "Miami"), {})
    diff_keys = [k for k in ("creatorsApproved", "creatorsPending", "combinedFollowers", "localFollowers") if mia_new.get(k) != mia_old.get(k)]
    check("overlay: Miami reads live immediately, counts unchanged",
          mia_new.get("live") is True and mia_old.get("live") is not True and not diff_keys,
          f"diff={[(k, mia_old.get(k), mia_new.get(k)) for k in diff_keys]} oldlive={mia_old.get('live')}")

    check("pitches deep-equal (incl. deleted-business name suppression)",
          payloads["fixed"]["pitches"] == payloads["control"]["pitches"],
          f"fixed={payloads['fixed']['pitches']} control={payloads['control']['pitches']}")
    p2 = next((p for p in payloads["fixed"]["pitches"].get("pitches", []) if p.get("id") == "p2"), {})
    check("pitch from deleted business shows no name on either tree", p2.get("otherName") == "", p2)
    check("money deep-equal (tester + deleted business joins)",
          payloads["fixed"]["money"] == payloads["control"]["money"],
          f"fixed={payloads['fixed']['money']} control={payloads['control']['money']}")

finally:
    for p in procs:
        try: p.kill()
        except Exception: pass

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
if failed:
    print("FAILED:", *failed, sep="\n  ")
    sys.exit(1)
