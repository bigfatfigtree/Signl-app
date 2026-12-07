#!/usr/bin/env python3
"""Launch one market in the live Magpie app (Build -278).

Calls POST /api/admin/markets/launch, the scripted form of the
two admin launch actions (market toggle + bulk business
activation). The endpoint authenticates with the
SIGNL_SWEEP_TOKEN in the x-signl-sweep-token header. The real
token lives in the custom.magpie-app connection and is never
readable here: add_surrogate_to_request attaches a surrogate
and the runtime swaps in the real credential on the approved
request to app.magpielocal.com (the import_outside.py pattern).

Usage:
  launch-market-2026-12-06.py --market Nashville --dry-run   # report only, writes nothing
  launch-market-2026-12-06.py --market Nashville             # the launch, then a dry-run read-back

The real run refuses to proceed unless the read-back (a second
dry-run call) shows the market live.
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
    if not market:
        print("usage: launch-market-2026-12-06.py --market <Market> [--dry-run]")
        return 2
    dry = "--dry-run" in args

    status, data = post("/api/admin/markets/launch", {"market": market, "dryRun": dry})
    print(("dry-run" if dry else "launch") + ":", status, json.dumps(data)[:1200])
    if status != 200:
        return 1
    if dry:
        return 0
    # Read back with a dry-run call: it writes nothing and
    # reports the stored flag as the server now reads it.
    status2, back = post("/api/admin/markets/launch", {"market": market, "dryRun": True})
    print("read-back:", status2, json.dumps(back)[:600])
    if status2 != 200 or not back.get("live"):
        print("READ-BACK FAILED: market does not read live after the launch call")
        return 1
    print("read-back OK:", market, "is live")
    return 0


if __name__ == "__main__":
    sys.exit(main())
