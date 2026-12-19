#!/usr/bin/env python3
"""deploy-gate.py \u2014 the NO-DELETE GATE for Netlify deploys of this repo.

Jeff's hard rule (2026-12-18, reinforced 2026-12-19): a Netlify deploy is a
full snapshot of the publish tree. Any file that is live but missing from
the deploy tree is DELETED by the deploy. Nothing gets deleted, ever,
unless Jeff orders that exact file removed.

Run this BEFORE every deploy, on the exact tree about to be published:

    python3 scripts/deploy-gate.py <publish-tree-dir>

It fetches the site's CURRENT live file inventory from the Netlify API
(published deploy -> deploy file list) and compares it with the tree:

  - exit 0: every live file is present in the tree (a superset). Safe.
  - exit 1: lists every live file missing from the tree. DO NOT DEPLOY.
    Restore the missing files into the tree \u2014 and commit them into this
    repo \u2014 before publishing anything.

Which directory to pass:
  - magpielocal.com (signl-site): netlify.toml publish = "." \u2014 pass the
    deploy tree root.
  - app.magpielocal.com (signl-app): publish = "public" \u2014 pass the
    tree's public/ directory.

Auth (first that works wins):
  1. NETLIFY_AUTH_TOKEN env var (Netlify personal access token), sent as
     a bearer header to api.netlify.com.
  2. The Muse workspace connector helper, if present:
     ~/workspace/custom-connectors/custom.netlify/bin/netlify_api.py
     (its `get` subcommand carries the registered credential).

Options:
  --site-id ID   Netlify site id (default: this repo's site, SITE_ID).
  --ignore PATH  Live path to exclude (repeatable). Only for files
                 Netlify itself adds to a deploy manifest \u2014 see
                 DEFAULT_IGNORE below.

Stdlib only; no third-party packages.
"""
import argparse
import json
import os
import subprocess
import sys
import urllib.request

API = "https://api.netlify.com/api/v1"
SITE_ID = "a66c4b43-3f18-46d7-8e1a-7db8894c8f19"
DEFAULT_IGNORE = ["netlify.toml"]  # Netlify puts its own manifest copy of the repo-root
    # netlify.toml at the deploy root; it is not a public/ file and its
    # bytes already live in this repo at /netlify.toml.
CONNECTOR = os.path.expanduser(
    "~/workspace/custom-connectors/custom.netlify/bin/netlify_api.py")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")


def api_get(path):
    token = os.environ.get("NETLIFY_AUTH_TOKEN")
    if token:
        req = urllib.request.Request(API + path, method="GET")
        req.add_header("Authorization", "Bearer " + token)
        with urllib.request.build_opener(NoRedirect()).open(
                req, timeout=120) as resp:
            return json.loads(resp.read().decode("utf-8"))
    if os.path.exists(CONNECTOR):
        out = subprocess.run(
            [sys.executable, CONNECTOR, "get", path],
            capture_output=True, text=True, timeout=300)
        if out.returncode != 0:
            raise RuntimeError("connector helper failed: " + out.stderr[-500:])
        return json.loads(out.stdout)
    raise RuntimeError(
        "no Netlify credential: set NETLIFY_AUTH_TOKEN or run where the "
        "custom.netlify connector helper is installed")


def live_inventory(site_id):
    site = api_get("/sites/" + site_id)
    pub = (site.get("published_deploy") or {}).get("id")
    if not pub:
        raise RuntimeError("site has no published deploy")
    files = api_get("/deploys/" + pub + "/files")
    return pub, {f["path"].lstrip("/") for f in files}


def tree_inventory(root):
    found = set()
    for dirpath, dirnames, filenames in os.walk(root):
        if ".git" in dirnames:
            dirnames.remove(".git")
        for name in filenames:
            rel = os.path.relpath(os.path.join(dirpath, name), root)
            found.add(rel.replace(os.sep, "/"))
    return found


def main():
    ap = argparse.ArgumentParser(description="No-delete deploy gate")
    ap.add_argument("tree", help="publish tree directory about to be deployed")
    ap.add_argument("--site-id", default=SITE_ID)
    ap.add_argument("--ignore", action="append", default=[])
    args = ap.parse_args()

    deploy_id, live = live_inventory(args.site_id)
    tree = tree_inventory(args.tree)
    ignored = set(DEFAULT_IGNORE) | set(args.ignore)
    missing = sorted(live - tree - ignored)
    print("published deploy: %s" % deploy_id)
    print("live files: %d | tree files: %d | ignored: %d"
          % (len(live), len(tree), len(ignored & live)))
    if missing:
        print("GATE FAILED \u2014 %d live file(s) missing from the deploy tree."
              % len(missing))
        print("Deploying this tree would DELETE them:")
        for p in missing:
            print("  MISSING " + p)
        return 1
    print("GATE PASSED \u2014 every live file is present in the tree.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
