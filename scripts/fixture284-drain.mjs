#!/usr/bin/env node
// Build -284 fixture: run the two background drains once
// against a local fixture DB (the admin-home-refresh
// background function's own calls), with the mail stub on, and
// print their outcome objects as one JSON line. Runs as its
// own process against the DB file, exactly like a Netlify
// background invocation — the caller must have the dev server
// stopped, because the file store is one process's cache.
//
// Usage: node scripts/fixture284-drain.mjs <dbPath>
import { createRequire } from "node:module";

const [db] = process.argv.slice(2);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = db;
process.env.SIGNL_MAIL_STUB = "1";
process.env.APP_URL = process.env.APP_URL || "http://127.0.0.1:8994";

const require = createRequire(import.meta.url);
const router = require("../netlify/functions/lib/router");

const approval = await router.runApprovalFanout246();
const signup = await router.runSignupFanout249();
console.log(JSON.stringify({ approval, signup }));
