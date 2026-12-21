// Build identity (stuck-nav fix, 2026-10-28): the server stamps
// every /api/* response with this id (x-signl-build header, set
// in netlify/functions/api.js), and the app shell carries the
// same id inline in public/index.html (window.__SIGNL_BUILD__,
// plus the ?v= asset URLs). When a signed-in tab outlives a
// deploy, its next API response reports a newer build than the
// code it is running, and the client reloads itself once into
// the fresh, consistent asset set instead of limping on in a
// mixed state until a manual refresh. Bump this id (and the
// matching one in index.html) on any deploy that changes client
// or server behavior; both live in the same commit, so a bump
// is one search-and-replace.
// Build -462 (2026-12-20): this id sat at 2026.12.16-434 while
// index.html moved on through -461 — every deploy after -434
// bumped only the shell stamp, so the server kept reporting
// -434, no tab ever saw a NEWER server build, and the self-heal
// was silently dead: a long-lived tab stayed on whatever code
// it loaded with, indefinitely, while the shipped code moved
// on. (The recurring "Admin Stats tiles paint label-only"
// health findings could not be reproduced from the -461 code
// or any payload its guards serve; a stale tab is the one
// surface left that can disagree with the shipped build, and
// this heal is the mechanism meant to close it.) The two
// stamps move in lockstep from here; a build that bumps one
// without the other re-breaks the heal.
exports.BUILD_ID = "2026.12.21-468";
