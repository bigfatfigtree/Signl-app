# Build -487 verification: stale-while-revalidate for
# GET /api/public/totals.
#
# What it proves, on the -486 seed store (scripts/seed-build486.cjs):
#   1. A STALE snapshot (planted sentinel numbers, computedAt 1h
#      old) is served as-is — sentinel numbers and old asOf —
#      proving the request did not recompute (a recompute would
#      return the seed's real numbers).
#   2. That stale read nudges the background refresh, which
#      rewrites config:publicTotals with the real numbers and a
#      fresh computedAt; the next read serves those.
#   3. A FRESH snapshot is served as-is and left untouched.
#   4. An ABSENT snapshot computes inline (the -486 path) and
#      stores the snapshot; numbers match the refreshed ones.
#   5. A MALFORMED snapshot counts as absent and computes inline.
#
# Run: python3 scripts/verify-build487.py
import datetime
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
import urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TS = int(time.time())
BASE_DB = f"/tmp/signl-verify487-base-{TS}.json"
PORT = 8979
BASE = f"http://localhost:{PORT}"
SENTINEL = {"creators": 111, "totalFollowers": 222, "localFollowers": 333}

results = []
def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((f" :: {extra}")[:400] if (extra and not cond) else ""))

def get_totals():
    t0 = time.time()
    with urllib.request.urlopen(BASE + "/api/public/totals", timeout=30) as r:
        return r.status, json.loads(r.read().decode()), time.time() - t0

def boot(db):
    env = dict(os.environ)
    env.update({
        "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": db,
        "ADMIN_EMAIL": "jeff@joinsignl.com", "ADMIN_PASSWORD": "admin-pass-487",
        "APP_URL": BASE, "SIGNL_SWEEP_TOKEN": "sweep-487",
    })
    proc = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(120):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r:
                if r.status == 200:
                    return proc
        except Exception:
            time.sleep(0.25)
    proc.kill()
    raise RuntimeError("no boot")

def dbread(path):
    with open(path) as f:
        return json.load(f)

def plant(db, snap):
    data = dbread(db)
    if snap is None:
        data.pop("config:publicTotals", None)
    else:
        data["config:publicTotals"] = snap
    with open(db, "w") as f:
        json.dump(data, f)

def iso(dt):
    return dt.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")

procs = []
try:
    env = dict(os.environ); env.update({"SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": BASE_DB, "SEED_PW": "creator-pass-487"})
    r = subprocess.run(["node", "scripts/seed-build486.cjs"], cwd=ROOT, env=env, capture_output=True, text=True)
    check("seed writes", r.returncode == 0, r.stderr[-300:])

    # --- 1+2: stale snapshot serves instantly, then refreshes ---
    db = f"/tmp/signl-verify487-stale-{TS}.json"; shutil.copy(BASE_DB, db)
    stale_at = iso(datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=1))
    plant(db, dict(SENTINEL, computedAt=stale_at))
    procs.append(boot(db))
    s, t, dt = get_totals()
    check("stale snapshot served as-is (sentinel numbers, old asOf, no recompute)",
          s == 200 and t.get("creators") == 111 and t.get("totalFollowers") == 222
          and t.get("localFollowers") == 333 and t.get("asOf") == stale_at,
          f"s={s} t={t}")
    print(f"     stale-read latency: {dt:.3f}s")
    refreshed = None
    for _ in range(120):
        snap = dbread(db).get("config:publicTotals") or {}
        if snap.get("creators") == 5 and snap.get("computedAt", "") > stale_at:
            refreshed = snap
            break
        time.sleep(0.25)
    check("stale read nudged background refresh; snapshot rewritten with real numbers",
          refreshed is not None, dbread(db).get("config:publicTotals"))
    real = None
    if refreshed:
        age = time.time() - datetime.datetime.fromisoformat(refreshed["computedAt"].replace("Z", "+00:00")).timestamp()
        check("refreshed computedAt is fresh (<120s old)", age < 120, f"age={age:.1f}s")
        s, t2, _ = get_totals()
        real = {k: t2.get(k) for k in ("creators", "totalFollowers", "localFollowers")}
        check("next read serves refreshed snapshot (asOf == stored computedAt)",
              t2.get("asOf") == refreshed["computedAt"] and real["creators"] == 5
              and real["totalFollowers"] == refreshed["totalFollowers"]
              and real["localFollowers"] == refreshed["localFollowers"],
              f"t2={t2} snap={refreshed}")
    procs[-1].kill(); procs[-1].wait()

    # --- 3: fresh snapshot served, untouched ---
    db = f"/tmp/signl-verify487-fresh-{TS}.json"; shutil.copy(BASE_DB, db)
    fresh_at = iso(datetime.datetime.now(datetime.timezone.utc))
    plant(db, dict(SENTINEL, computedAt=fresh_at))
    procs.append(boot(db))
    s, t, _ = get_totals()
    time.sleep(2)
    snap = dbread(db).get("config:publicTotals") or {}
    check("fresh snapshot served as-is and not rewritten",
          t.get("creators") == 111 and t.get("asOf") == fresh_at and snap.get("computedAt") == fresh_at,
          f"t={t} snap={snap}")
    procs[-1].kill(); procs[-1].wait()

    # --- 4: absent snapshot computes inline ---
    db = f"/tmp/signl-verify487-absent-{TS}.json"; shutil.copy(BASE_DB, db)
    plant(db, None)
    procs.append(boot(db))
    s, t, _ = get_totals()
    snap = dbread(db).get("config:publicTotals") or {}
    check("absent snapshot computes inline and stores snapshot",
          s == 200 and t.get("creators") == 5 and snap.get("creators") == 5
          and t.get("asOf") == snap.get("computedAt"),
          f"t={t} snap={snap}")
    if real:
        check("inline numbers == background-refreshed numbers (same definition)",
              all(t.get(k) == real[k] for k in real), f"t={t} real={real}")
    procs[-1].kill(); procs[-1].wait()

    # --- 5: malformed snapshot counts as absent ---
    db = f"/tmp/signl-verify487-malformed-{TS}.json"; shutil.copy(BASE_DB, db)
    plant(db, {"creators": "lots", "computedAt": "not-a-date"})
    procs.append(boot(db))
    s, t, _ = get_totals()
    check("malformed snapshot computes inline",
          s == 200 and t.get("creators") == 5, f"s={s} t={t}")
    procs[-1].kill(); procs[-1].wait()
finally:
    for p in procs:
        try: p.kill()
        except Exception: pass

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
if failed:
    print("FAILED:", *failed, sep="\n  ")
    sys.exit(1)
