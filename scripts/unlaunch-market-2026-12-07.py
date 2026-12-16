#!/usr/bin/env python3
"""Reverse one market launch in the live Magpie app (Build -279).

Calls POST /api/admin/markets/unlaunch, the scripted reversal
of the Build -278 launch: the market's live flag is removed
and the businesses named in --business-ids (exactly the ones
the launch activated, no default bulk) return to their
pre-launch founding shape. The endpoint authenticates with
the SIGNL_SWEEP_TOKEN in the x-signl-sweep-token header. The
real token lives in the custom.magpie-app connection and is
never readable here: add_surrogate_to_request attaches a
surrogate and the runtime swaps in the real credential on
the approved request to app.magpielocal.com (the
import_outside.py pattern).

Usage:
  unlaunch-market-2026-12-07.py --market Nashville --business-ids id1,id2 --dry-run   # report only, writes nothing
  unlaunch-market-2026-12-07.py --market Nashville --business-ids id1,id2             # the reversal, then a dry-run read-back
  unlaunch-market-2026-12-07.py --market Singapore --business-ids ""                  # flag-only reversal (Build -419): an explicit empty list, accepted by the endpoint only when the market has zero active businesses

The real run refuses to proceed unless the read-back (a
second, dry-run call) shows the market not live, the market
absent from the stored flags, every named business no longer
active, and the national publish gate effectively holding
again (nationalGate.effectiveOn is true).
"""
import json
import sys
import urllib.request

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

BASE = "https://app.magpielocal.com"
HOSTS = ["app.magpielocal.com"]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")


def post(path, payload):
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    add_surrogate_to_request(req, "custom.magpie-app", allowed_hosts=HOSTS)
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(req, timeout=120) as resp:
            return resp.status, read_json_response(resp)
    except urllib.error.HTTPError as e:
        try:
            return e.code, read_json_response(e)
        except Exception:
            return e.code, {"error": "unreadable error body"}


def main():
    args = sys.argv[1:]
    market = None
    if "--market" in args:
        market = args[args.index("--market") + 1]
    business_ids = []
    ids_given = "--business-ids" in args
    if ids_given:
        business_ids = [x.strip() for x in args[args.index("--business-ids") + 1].split(",") if x.strip()]
    if not market:
        print("usage: unlaunch-market-2026-12-07.py --market <Market> --business-ids id1,id2 [--dry-run]")
        return 2
    dry = "--dry-run" in args
    if not dry and not ids_given:
        print("error: a real (non-dry-run) unlaunch requires --business-ids (name the businesses to deactivate, or pass \"\" for a flag-only reversal of a market with zero active businesses); refusing to run without it")
        return 2

    payload = {"market": market, "dryRun": dry, "businessIds": business_ids}
    status, data = post("/api/admin/markets/unlaunch", payload)
    print(("dry-run" if dry else "unlaunch") + ":", status, json.dumps(data)[:1200])
    if status != 200:
        return 1
    if dry:
        return 0
    # Read back with a dry-run call: it writes nothing and
    # reports the stored state as the server now reads it.
    status2, back = post("/api/admin/markets/unlaunch", {"market": market, "dryRun": True, "businessIds": business_ids})
    print("read-back:", status2, json.dumps(back)[:800])
    if status2 != 200:
        print("READ-BACK FAILED: the read-back call did not answer 200")
        return 1
    if back.get("live"):
        print("READ-BACK FAILED: market still reads live after the unlaunch call")
        return 1
    if market in (back.get("flags") or {}):
        print("READ-BACK FAILED: market is still present in the stored flags")
        return 1
    still_active = [x for x in (back.get("wouldDeactivate") or []) if x.get("accessState") == "active"]
    if still_active:
        print("READ-BACK FAILED: named businesses still read active:", json.dumps(still_active)[:400])
        return 1
    gate = back.get("nationalGate") or {}
    if gate.get("effectiveOn") is not True:
        print("READ-BACK FAILED: national publish gate is not effectively holding:", json.dumps(gate)[:400])
        return 1
    print("read-back OK:", market, "is not live, named businesses are founding, national gate holds")
    return 0


if __name__ == "__main__":
    sys.exit(main())
