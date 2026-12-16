// Magpie API entrypoint (Netlify Function). All logic lives in lib/.
const { route } = require("./lib/router");
const { BUILD_ID } = require("./lib/build");

exports.handler = async (event) => {
  try {
    const out = await route(event);
    // Build stamp (see lib/build.js): every API response names
    // the server build so a stale client can detect a deploy it
    // outlived and reload itself once. /c/* page responses pass
    // through here too; the header is harmless on HTML.
    if (out && typeof out === "object") {
      out.headers = Object.assign({}, out.headers, { "x-signl-build": BUILD_ID });
    }
    return out;
  } catch (e) {
    // Build -427: a typed refusal thrown by a shared builder
    // (e.g. the per-format comp gate in createBookingForOffer)
    // carries its own status + code; surface it as-is instead
    // of masking it as a 500. Untyped errors keep the 500.
    if (e && e.statusCode && e.code) {
      return {
        statusCode: e.statusCode,
        headers: { "Content-Type": "application/json", "x-signl-build": BUILD_ID },
        body: JSON.stringify({ error: e.message, code: e.code }),
      };
    }
    console.error("Magpie API error:", e);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json", "x-signl-build": BUILD_ID },
      body: JSON.stringify({ error: "Something went wrong on our side. Please try again." }),
    };
  }
};
