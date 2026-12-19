// Transactional email for Magpie (sign-up confirmations, approval
// notices). Zero-dependency SMTP client (implicit TLS, AUTH LOGIN)
// so the function bundle needs no extra packages.
//
// Transport activates only when these env vars are set in Netlify:
//   SIGNL_SMTP_USER  e.g. hello@magpielocal.com
//   SIGNL_SMTP_PASS  a Gmail App Password for that mailbox
// Optional: SIGNL_SMTP_HOST (default smtp.gmail.com),
//           SIGNL_SMTP_PORT (default 465),
//           SIGNL_MAIL_FROM (default "Magpie <hello@magpielocal.com>")
//
// When the transport is not configured, sendEmail reports
// { sent: false, queued: true } and the caller logs a *_queued event:
// the email is recorded in the dataset, never faked as sent.
//
// Named sender profiles (Jeff, 2026-10-24): the env pair above is
// the "default" profile and keeps its exact behavior. Three
// OPTIONAL profiles send from the signlteam.com mailboxes (the
// second sending domain, a Google Workspace secondary domain):
//   creators    SIGNL_SMTP_USER_CREATORS    + SIGNL_SMTP_PASS_CREATORS
//   team        SIGNL_SMTP_USER_TEAM        + SIGNL_SMTP_PASS_TEAM
//   hello_team  SIGNL_SMTP_USER_HELLO_TEAM  + SIGNL_SMTP_PASS_HELLO_TEAM
// A profile is usable only when BOTH of its vars are set; otherwise
// it resolves to unavailable, mirroring how the Stripe wiring
// no-ops without keys. Callers pick a profile with the optional
// `profile` / `fromMailbox` field on sendEmail. Asking for an
// unavailable NON-default profile never falls back to sending from
// the default identity: sendEmail refuses with reason
// "sender_profile_unavailable", and the campaign sweep checks
// availability up front so it can skip and log instead. Mail sent
// from a signlteam profile carries Reply-To: hello@magpielocal.com
// (the watched inbox) unless the caller passes its own replyTo.
// The display name stays "Magpie"; the From address is the
// profile's own mailbox (its SMTP user).
const tls = require("tls");

function emailEnabled() {
  return !!(process.env.SIGNL_SMTP_USER && process.env.SIGNL_SMTP_PASS);
}

// The Reply-To every signlteam.com send defaults to: replies land
// in the hello@magpielocal.com inbox the reply watch already reads,
// never in a warm-up mailbox nobody monitors.
const TEAM_REPLY_TO = "hello@magpielocal.com";

const SENDER_PROFILES = {
  default: { userEnv: "SIGNL_SMTP_USER", passEnv: "SIGNL_SMTP_PASS", replyTo: null },
  creators: { userEnv: "SIGNL_SMTP_USER_CREATORS", passEnv: "SIGNL_SMTP_PASS_CREATORS", replyTo: TEAM_REPLY_TO },
  team: { userEnv: "SIGNL_SMTP_USER_TEAM", passEnv: "SIGNL_SMTP_PASS_TEAM", replyTo: TEAM_REPLY_TO },
  hello_team: { userEnv: "SIGNL_SMTP_USER_HELLO_TEAM", passEnv: "SIGNL_SMTP_PASS_HELLO_TEAM", replyTo: TEAM_REPLY_TO },
};
const SENDER_PROFILE_NAMES = Object.keys(SENDER_PROFILES);

// Resolve a sender profile by name. No name (or "default") is the
// shipped default profile. An unknown non-empty name resolves to
// null: a typo'd selector must fail loudly, never silently send
// from the default identity. Env is read at call time so the
// verify suites can pin profiles per server, and so adding the
// vars in Netlify activates a profile with no code change.
function senderProfile(name) {
  const key = name === undefined || name === null || name === "" ? "default" : String(name);
  if (!Object.prototype.hasOwnProperty.call(SENDER_PROFILES, key)) return null;
  const def = SENDER_PROFILES[key];
  const user = process.env[def.userEnv] || "";
  const pass = process.env[def.passEnv] || "";
  const available = !!(user && pass);
  let from = null;
  if (key === "default") {
    from = process.env.SIGNL_MAIL_FROM || "Magpie <hello@magpielocal.com>";
  } else if (user) {
    from = `Magpie <${user}>`;
  }
  return { name: key, user, pass, available, from, replyTo: def.replyTo, team: key !== "default" };
}

function senderProfileAvailable(name) {
  const p = senderProfile(name);
  return !!(p && p.available);
}

// Marketing-style sends (campaign outreach, and any transactional
// mail whose copy promises "unsubscribe at any time") carry a real
// List-Unsubscribe header, so the promise in the copy is one the
// reader can actually act on from their mail app.
const UNSUBSCRIBE_ADDR = "hello@magpielocal.com";
function listUnsubscribeHeader() {
  return `List-Unsubscribe: <mailto:${UNSUBSCRIBE_ADDR}?subject=unsubscribe>`;
}

// Build -451 (email preference center): a send that carries a
// per-recipient one-click URL (lib/email-prefs.js) emits the
// RFC 8058 pair instead of the mailto header: the URL names one
// user and ONE category, and a POST to it (List-Unsubscribe=
// One-Click) turns off only that category — never everything.
// Sends without a URL keep the mailto header exactly as before.
function listUnsubscribeUrlHeaders(url) {
  return [`List-Unsubscribe: <${url}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click"];
}

// Branded HTML alternative (Build -114): transactional mail sent
// through the router's deliverEmail also carries an HTML part in
// the Magpie brand shell: the real logo (the same file the app
// shell serves from its own public assets) over the locked site
// gradient band, with the plain-text wording set as the body,
// unchanged. The text part stays canonical; subjects and copy do
// not change. Sends that call sendEmail directly without an html
// part (the campaign sweep's founder outreach, the internal
// business-application notice) keep their plain shape.
// App-store footer (Build -260, Jeff 2026-11-28: both stores,
// everywhere the app already points to Apple). Every lifecycle
// email that rides the branded shell carries the two badges in
// its HTML part and one compact line in its text part. Badge
// images are the official store badges hosted as site assets on
// magpielocal.com (PNG: mail clients do not render SVG badges).
const APP_STORE_URL = "https://apps.apple.com/app/magpie-local/id6837488886";
const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=com.magpielocal.app";
const EMAIL_BADGE_APPLE_URL = "https://magpielocal.com/assets/app-store-badge.png";
const EMAIL_BADGE_PLAY_URL = "https://magpielocal.com/assets/google-play-badge.png";
const EMAIL_APP_FOOTER_LINE = `Get the Magpie app: iPhone ${APP_STORE_URL} / Android ${GOOGLE_PLAY_URL}`;

// Append the compact app line to a plain-text body, once. The
// router's deliverEmail applies this to the text part of every
// lifecycle send; the HTML part gets the badge row below via
// brandedEmailHtml, so the two parts never double up.
function withAppFooter(text) {
  const t = String(text == null ? "" : text);
  if (t.includes(APP_STORE_URL) && t.includes(GOOGLE_PLAY_URL)) return t;
  return `${t.replace(/\s+$/, "")}\n\n${EMAIL_APP_FOOTER_LINE}`;
}

// Badge row (badge normalization, Jeff 2026-12-10): the official Google
// Play PNG (646x250) is mostly transparent padding — its artwork is
// 564x168 centered in the file, so a 103x40 box renders the badge itself
// at ~27px beside Apple's full-bleed 40px. The Play image is therefore
// displayed at 154x60 (box scaled by 250/168) so its ARTWORK renders at
// the same ~40px height as the Apple badge; width follows the file's own
// ratio, artwork undistorted. Both badges sit in valign=middle cells so
// they center on the same line in every mail client.
function emailBadgeRowHtml() {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td valign="middle"><a href="${APP_STORE_URL}" style="text-decoration:none;"><img src="${EMAIL_BADGE_APPLE_URL}" width="120" height="40" alt="Download on the App Store" style="border:0;width:120px;height:40px;display:block;"></a></td>`
    + `<td width="10" style="font-size:0;line-height:0;">&nbsp;</td>`
    + `<td valign="middle"><a href="${GOOGLE_PLAY_URL}" style="text-decoration:none;"><img src="${EMAIL_BADGE_PLAY_URL}" width="154" height="60" alt="Get it on Google Play" style="border:0;width:154px;height:60px;display:block;"></a></td>`
    + `</tr></table>`;
}

function emailAppFooterHtml() {
  return `<tr><td style="padding:6px 32px 22px 32px;font-family:Arial,Helvetica,sans-serif;">`
    + `<p style="margin:0 0 8px 0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#41534A;font-weight:bold;">Get the Magpie app</p>`
    + emailBadgeRowHtml()
    + `</td></tr>`;
}

const EMAIL_LOGO_URL = "https://app.magpielocal.com/assets/logo.png";
const EMAIL_GRADIENT = "linear-gradient(90deg,#006AFC 0%,#019BFC 35%,#03C9AB 70%,#2FE07E 100%)";

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Plain text to HTML paragraphs: blank lines split paragraphs,
// single newlines become line breaks, and bare URLs become links
// so sign-in and claim links stay tappable in the HTML part.
function emailTextToHtml(text) {
  const esc = escapeHtml(text).replace(/\r\n/g, "\n");
  const linked = esc.replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#006AFC;word-break:break-all;">${u}</a>`);
  return linked
    .split(/\n{2,}/)
    .map((para) => `<p style="margin:0 0 14px 0;">${para.replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

function brandedEmailHtml(text) {
  return [
    "<!DOCTYPE html>",
    '<html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>Magpie</title></head>",
    '<body style="margin:0;padding:0;background-color:#F4F7F4;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F4F7F4;"><tr><td align="center" style="padding:24px 12px;">',
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#FFFFFF;border:1px solid #DDE7DD;">',
    `<tr><td style="height:6px;line-height:6px;font-size:0;background-color:#006AFC;background-image:${EMAIL_GRADIENT};">&nbsp;</td></tr>`,
    '<tr><td style="padding:26px 32px 4px 32px;">',
    `<img src="${EMAIL_LOGO_URL}" width="160" alt="Magpie" style="display:block;border:0;width:160px;max-width:60%;height:auto;">`,
    "</td></tr>",
    `<tr><td style="padding:16px 32px 24px 32px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#0B0D0C;">${emailTextToHtml(text)}</td></tr>`,
    emailAppFooterHtml(),
    `<tr><td style="height:6px;line-height:6px;font-size:0;background-color:#006AFC;background-image:${EMAIL_GRADIENT};">&nbsp;</td></tr>`,
    "</table>",
    "</td></tr></table>",
    "</body></html>",
  ].join("\n");
}

// ---------- Build -273: the shared designed-email builder ----------
// designedEmailHtml(v) is the generalization of the Build -272
// approval email's shell (approvalEmailHtml272 in router.js) that
// every Magpie app email is rebuilt on. Email-safe by the same
// rules as -272: table layout, inline styles only, NO flexbox, NO
// gradient text; gradients always ride a solid background-color
// fallback so a client that drops background-image still shows a
// solid brand bar, button and number chips.
//
// Contract (other builders code against this — do not deviate):
//   v = {
//     hero: "https://…jpg" | null, heroAlt: string,
//     kicker: string (plain text, helper escapes),
//     headline: string (plain text, helper escapes),
//     paras: [string] (HTML snippets; the CALLER pre-escapes any
//       dynamic values inside them with escapeHtml),
//     quote: string (HTML) | null,
//     cta: { label: string, href: string } | null,
//     ctaSub: string | null (plain text),
//     bigfact: { val: string, lab: string } | null (plain text),
//     perks: [ { b: string, t: string } ] | null (plain text,
//       rendered as numbered dots like the mockup),
//     cards: [ { b: string, s: string, href: string } ] | null
//       (plain text),
//     signoff: "jeff" | "team" | "magpie" | "tony",
//     footer: string (plain text),
//     badges: boolean (default true: the dark app-store badge row,
//       same shape as -272's footer)
//   }
const DESIGNED_GRADIENT = "linear-gradient(90deg,#2563EB 0%,#06B6D4 50%,#22C55E 100%)";
const DESIGNED_TAGLINE = "National platforms sell reach.<br>We sell regulars.";

function designedEmailHtml(v) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const esc = escapeHtml;
  const input = v || {};
  const perk = (n, title, body) => [
    '<tr><td valign="top" width="44" style="padding:0 0 16px 0;">',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>',
    `<td align="center" valign="middle" width="30" height="30" style="width:30px;height:30px;border-radius:50%;background-color:#06B6D4;background-image:linear-gradient(135deg,#2563EB,#22C55E);color:#FFFFFF;font-size:15px;font-weight:bold;${F}">${n}</td>`,
    "</tr></table></td>",
    `<td valign="top" style="padding:0 0 16px 0;${F}"><p style="margin:0 0 2px 0;font-size:16px;font-weight:bold;color:#FFFFFF;">${esc(title)}</p><p style="margin:0;font-size:15px;line-height:1.5;color:#D7DEE3;">${esc(body)}</p></td></tr>`,
  ].join("");
  const card = (c) => [
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px 0;"><tr>',
    `<td style="border:1px solid #2B3640;border-radius:14px;padding:15px 20px;${F}">`,
    `<a href="${esc(c.href)}" style="display:block;text-decoration:none;"><span style="display:block;font-size:16px;font-weight:bold;color:#FFFFFF;">${esc(c.b)}</span><span style="display:block;font-size:13px;line-height:1.45;color:#8B98A3;">${esc(c.s)}</span></a>`,
    "</td></tr></table>",
  ].join("");
  const parts = [];
  parts.push("<!DOCTYPE html>");
  parts.push('<html lang="en"><head><meta charset="utf-8">');
  parts.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  parts.push(`<title>${esc(input.headline || "Magpie")}</title></head>`);
  parts.push('<body style="margin:0;padding:0;background-color:#0B0E11;">');
  parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0B0E11;"><tr><td align="center">');
  parts.push('<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#101418;">');
  parts.push(`<tr><td style="height:8px;line-height:8px;font-size:0;background-color:#006AFC;background-image:${EMAIL_GRADIENT};">&nbsp;</td></tr>`);
  parts.push(`<tr><td style="padding:30px 36px 6px 36px;"><img src="${EMAIL_LOGO_URL}" width="210" alt="Magpie" style="display:block;border:0;width:210px;max-width:70%;height:auto;"></td></tr>`);
  if (input.hero) {
    parts.push(`<tr><td style="padding:18px 24px 0 24px;"><img src="${esc(input.hero)}" width="552" alt="${esc(input.heroAlt || "")}" style="display:block;border:0;width:100%;max-width:552px;height:auto;border-radius:18px;"></td></tr>`);
  }
  parts.push(`<tr><td style="padding:30px 36px 8px 36px;${F}">`);
  if (input.kicker) {
    parts.push(`<p style="margin:0 0 10px 0;font-size:13px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#34D399;">${esc(input.kicker)}</p>`);
  }
  if (input.headline) {
    parts.push(`<p style="margin:0 0 16px 0;font-size:42px;line-height:1.05;font-weight:800;color:#FFFFFF;">${esc(input.headline)}</p>`);
  }
  if (input.marketBlock) parts.push(marketBand453(input.marketBlock));
  for (const para of input.paras || []) {
    parts.push(`<p style="margin:0 0 16px 0;font-size:17px;line-height:1.55;color:#D7DEE3;">${para}</p>`);
  }
  if (input.quote) {
    parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px 0;"><tr>');
    parts.push(`<td style="background-color:#161C21;border-left:4px solid #22C55E;border-radius:0 14px 14px 0;padding:18px 22px;font-size:16px;line-height:1.55;color:#E6EDF2;font-style:italic;${F}">${input.quote}</td>`);
    parts.push("</tr></table>");
  }
  if (input.cta) {
    parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0 0;"><tr>');
    parts.push(`<td align="center" style="border-radius:14px;background-color:#006AFC;background-image:${DESIGNED_GRADIENT};"><a href="${esc(input.cta.href)}" style="display:block;padding:17px 20px;font-size:18px;font-weight:bold;color:#FFFFFF;text-decoration:none;${F}">${esc(input.cta.label)}</a></td>`);
    parts.push("</tr></table>");
    if (input.ctaSub) {
      parts.push(`<p style="margin:8px 0 0 0;text-align:center;font-size:13px;line-height:1.45;color:#8B98A3;">${esc(input.ctaSub)}</p>`);
    }
  } else {
    parts.push('<div style="margin:0 0 18px 0;font-size:0;line-height:0;">&nbsp;</div>');
  }
  parts.push("</td></tr>");
  if (input.bigfact) {
    parts.push(`<tr><td style="padding:10px 36px 0 36px;${F}">`);
    parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background-color:#161C21;border:1px solid #232C33;border-radius:16px;padding:24px;">');
    parts.push(`<p style="margin:0 0 6px 0;font-size:40px;line-height:1.1;font-weight:800;letter-spacing:1px;color:#38BDF8;">${esc(input.bigfact.val)}</p>`);
    parts.push(`<p style="margin:0;font-size:14px;line-height:1.5;color:#8B98A3;">${esc(input.bigfact.lab)}</p>`);
    parts.push("</td></tr></table>");
    parts.push("</td></tr>");
  }
  if (input.perks && input.perks.length) {
    parts.push(`<tr><td style="padding:26px 36px 0 36px;${F}">`);
    parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="background-color:#161C21;border:1px solid #232C33;border-radius:16px;padding:22px 24px 6px 24px;">');
    parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
    input.perks.forEach((p, i) => { parts.push(perk(i + 1, p.b, p.t)); });
    parts.push("</table></td></tr></table>");
    parts.push("</td></tr>");
  }
  if (input.cards && input.cards.length) {
    parts.push(`<tr><td style="padding:26px 36px 0 36px;${F}">`);
    for (const c of input.cards) parts.push(card(c));
    parts.push("</td></tr>");
  }
  if (input.closing) {
    // Build -302: an optional plain closing paragraph after the
    // cards, before the sign-off (the business approval's
    // founding-class welcome line). Plain text; helper escapes.
    parts.push(`<tr><td style="padding:26px 36px 0 36px;${F}"><p style="margin:0;font-size:16px;line-height:1.55;color:#D7DEE3;">${esc(input.closing)}</p></td></tr>`);
  }
  // Sign-off block: the approved mockups' four voices. Jeff and
  // Team carry the tagline; Magpie and Tony are name-only.
  const signoff = input.signoff || "jeff";
  let sigHtml;
  if (signoff === "team") {
    sigHtml = `<p style="margin:0 0 14px 0;font-size:19px;line-height:1.4;font-weight:bold;color:#FFFFFF;">${DESIGNED_TAGLINE}</p>`
      + '<p style="margin:0;font-size:16px;line-height:1.5;color:#D7DEE3;">The Magpie team</p>';
  } else if (signoff === "magpie") {
    sigHtml = '<p style="margin:0;font-size:16px;line-height:1.5;color:#D7DEE3;">Magpie</p>';
  } else if (signoff === "tony") {
    sigHtml = '<p style="margin:0;font-size:16px;line-height:1.5;color:#D7DEE3;">Tony Johnson<br>Magpie</p>';
  } else {
    sigHtml = `<p style="margin:0 0 14px 0;font-size:19px;line-height:1.4;font-weight:bold;color:#FFFFFF;">${DESIGNED_TAGLINE}</p>`
      + '<p style="margin:0;font-size:16px;line-height:1.5;color:#D7DEE3;">See you soon,<br><strong style="color:#FFFFFF;">Jeff</strong><br>Founder, Magpie</p>';
  }
  parts.push(`<tr><td style="padding:26px 36px 34px 36px;${F}">${sigHtml}</td></tr>`);
  if (input.badges !== false) {
    parts.push(`<tr><td style="padding:0 36px 22px 36px;${F}">`);
    parts.push('<p style="margin:0 0 8px 0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#8B98A3;font-weight:bold;">Get the Magpie app</p>');
    parts.push(emailBadgeRowHtml());
    parts.push("</td></tr>");
  }
  if (input.footer) {
    parts.push(`<tr><td style="padding:20px 36px 30px 36px;border-top:1px solid #1D242A;${F}"><p style="margin:0;font-size:12px;line-height:1.6;color:#68757F;">${esc(input.footer)}</p></td></tr>`);
  }
  parts.push("</table>");
  parts.push("</td></tr></table>");
  parts.push("</body></html>");
  return parts.join("\n");
}

// ---------- Build -302: the light welcome-email builder ----------
// welcomeEmailHtml(v) renders the founder welcome design Jeff
// approved on 2026-12-10 (the v3 mocks): the white shell with the
// gradient bars, the real logo, a personal photo under the opening
// line, the gradient button, the numbered panel, cards, the reply
// question panel, and a full-name founder sign-off. It is a
// sibling of designedEmailHtml (the dark shell), NOT a replacement:
// every other lifecycle email keeps its current shell.
//
// Contract:
//   v = {
//     kicker: string (plain text), headline: string (plain text),
//     headlineSize: number (px, default 42),
//     intro: string (HTML snippet, caller pre-escapes dynamics),
//     photo: { src: string, alt: string } | null,
//     paras: [string] (HTML snippets, caller pre-escapes),
//     cta: { label: string, href: string } | null,
//     ctaSubHtml: string | null (HTML snippet),
//     perks: [ { b: string, t: string } ] | null (plain text),
//     cards: [ { b: string, s: string, href: string } ] | null
//       (plain text),
//     question: string | null (plain text; the reply panel),
//     signoffPre: string (plain text, e.g. "Thanks for being
//       early,"), signoffName: string (plain text),
//     footer: string (plain text),
//     badges: boolean (default true)
//   }
// Badge rule (Jeff, 2026-12-10): the Google Play badge renders at
// exactly the Apple badge's height (40px), width following its own
// artwork, the treatment approved in the mocks.
// ---------- Build -453: the market-status highlight band ----------
// A designed gradient band that sits near the top of the claim,
// welcome and approval emails when the recipient's market is not
// live yet (Jeff, 2026-12-18): the headline names the market and
// says it is not live; the body frames the prep they are doing
// and promises the word the moment it opens. Callers pass
// v.marketBlock = { headline, body } (plain text); when it is
// absent, nothing renders, so a live market's email is untouched.
// One renderer for both shells so the band looks the same in the
// light welcome design and the dark designed shell.
function marketBand453(block) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  return [
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;"><tr>',
    `<td style="border-radius:14px;background-color:#006AFC;background-image:${EMAIL_GRADIENT};padding:18px 22px;${F}">`,
    `<p style="margin:0 0 6px 0;font-size:19px;line-height:1.3;font-weight:800;color:#FFFFFF;">${escapeHtml(block.headline)}</p>`,
    `<p style="margin:0;font-size:15px;line-height:1.55;color:#FFFFFF;">${escapeHtml(block.body)}</p>`,
    "</td></tr></table>",
  ].join("");
}

function welcomeEmailHtml(v) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const esc = escapeHtml;
  const input = v || {};
  const perk = (n, title, body) => [
    '<tr><td valign="top" width="44" style="padding:0 0 16px 0;">',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>',
    `<td align="center" valign="middle" width="30" height="30" style="width:30px;height:30px;border-radius:50%;background-color:#06B6D4;background-image:linear-gradient(135deg,#2563EB,#22C55E);color:#FFFFFF;font-size:15px;font-weight:bold;${F}">${n}</td>`,
    "</tr></table></td>",
    `<td valign="top" style="padding:0 0 16px 0;${F}"><p style="margin:0 0 2px 0;font-size:16px;font-weight:bold;color:#101418;">${esc(title)}</p><p style="margin:0;font-size:15px;line-height:1.5;color:#43525C;">${esc(body)}</p></td></tr>`,
  ].join("");
  const card = (c) => [
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px 0;"><tr>',
    `<td style="border:1px solid #D9E2EA;border-radius:14px;padding:15px 20px;background-color:#FFFFFF;${F}">`,
    `<a href="${esc(c.href)}" style="display:block;text-decoration:none;"><span style="display:block;font-size:16px;font-weight:bold;color:#101418;">${esc(c.b)}</span><span style="display:block;font-size:13px;line-height:1.45;color:#5A6B76;">${esc(c.s)}</span></a>`,
    "</td></tr></table>",
  ].join("");
  const para17 = (html) => `<p style="margin:0 0 16px 0;font-size:17px;line-height:1.55;color:#1D242A;">${html}</p>`;
  const parts = [];
  parts.push("<!DOCTYPE html>");
  parts.push('<html lang="en"><head><meta charset="utf-8">');
  parts.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  parts.push(`<title>${esc(input.headline || "Magpie")}</title></head>`);
  parts.push('<body style="margin:0;padding:0;background-color:#F4F7F4;">');
  parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F4F7F4;"><tr><td align="center" style="padding:24px 12px;">');
  parts.push('<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#FFFFFF;border:1px solid #DDE7DD;">');
  parts.push(`<tr><td style="height:8px;line-height:8px;font-size:0;background-color:#006AFC;background-image:${EMAIL_GRADIENT};">&nbsp;</td></tr>`);
  parts.push(`<tr><td style="padding:30px 36px 6px 36px;"><img src="${EMAIL_LOGO_URL}" width="210" alt="Magpie" style="display:block;border:0;width:210px;max-width:70%;height:auto;"></td></tr>`);
  parts.push(`<tr><td style="padding:26px 36px 8px 36px;${F}">`);
  if (input.kicker) {
    parts.push(`<p style="margin:0 0 10px 0;font-size:13px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#0E9B6E;">${esc(input.kicker)}</p>`);
  }
  if (input.headline) {
    parts.push(`<p style="margin:0 0 16px 0;font-size:${input.headlineSize || 42}px;line-height:1.05;font-weight:800;color:#101418;">${esc(input.headline)}</p>`);
  }
  if (input.intro) parts.push(para17(input.intro));
  if (input.photo) {
    parts.push(`<img src="${esc(input.photo.src)}" width="300" alt="${esc(input.photo.alt || "")}" style="display:block;border:0;width:100%;max-width:300px;height:auto;border-radius:18px;margin:4px 0 20px 0;">`);
  }
  if (input.marketBlock) parts.push(marketBand453(input.marketBlock));
  for (const para of input.paras || []) parts.push(para17(para));
  if (input.cta) {
    parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0 0;"><tr>');
    parts.push(`<td align="center" style="border-radius:14px;background-color:#006AFC;background-image:${EMAIL_GRADIENT};"><a href="${esc(input.cta.href)}" style="display:block;padding:17px 20px;font-size:18px;font-weight:bold;color:#06283D;text-decoration:none;${F}">${esc(input.cta.label)}</a></td>`);
    parts.push("</tr></table>");
    if (input.ctaSubHtml) {
      parts.push(`<p style="margin:8px 0 0 0;text-align:center;font-size:13px;line-height:1.45;color:#5A6B76;">${input.ctaSubHtml}</p>`);
    }
  }
  parts.push("</td></tr>");
  if (input.perks && input.perks.length) {
    parts.push(`<tr><td style="padding:26px 36px 0 36px;${F}">`);
    parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="background-color:#EDF3F7;border:1px solid #D9E5EC;border-radius:16px;padding:22px 24px 6px 24px;">');
    parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
    input.perks.forEach((p, i) => { parts.push(perk(i + 1, p.b, p.t)); });
    parts.push("</table></td></tr></table>");
    parts.push("</td></tr>");
  }
  if (input.cards && input.cards.length) {
    parts.push(`<tr><td style="padding:26px 36px 0 36px;${F}">`);
    for (const c of input.cards) parts.push(card(c));
    parts.push("</td></tr>");
  }
  if (input.question) {
    parts.push(`<tr><td style="padding:26px 36px 8px 36px;${F}">`);
    parts.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;"><tr>');
    parts.push(`<td style="background-color:#F2F8F3;border:1px solid #DDE7DD;border-left:4px solid #22C55E;border-radius:0 14px 14px 0;padding:18px 22px;font-size:16px;line-height:1.55;color:#1D242A;">${esc(input.question)}</td>`);
    parts.push("</tr></table>");
    parts.push("</td></tr>");
  }
  parts.push(`<tr><td style="padding:22px 36px 30px 36px;${F}">`);
  parts.push('<p style="margin:0 0 14px 0;font-size:19px;line-height:1.4;font-weight:bold;color:#101418;">National platforms sell reach.<br>We sell regulars.</p>');
  parts.push(`<p style="margin:0;font-size:16px;line-height:1.5;color:#1D242A;">${esc(input.signoffPre || "Thanks for being early,")}<br><strong style="color:#101418;">${esc(input.signoffName || "Jeff Rimmer")}</strong><br>Founder, Magpie</p>`);
  parts.push("</td></tr>");
  if (input.badges !== false) {
    parts.push(`<tr><td style="padding:0 36px 22px 36px;${F}">`);
    parts.push('<p style="margin:0 0 8px 0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#41534A;font-weight:bold;">Get the Magpie app</p>');
    parts.push(emailBadgeRowHtml());
    parts.push("</td></tr>");
  }
  if (input.footer) {
    parts.push(`<tr><td style="padding:20px 36px 26px 36px;border-top:1px solid #E4EBE4;${F}"><p style="margin:0;font-size:12px;line-height:1.6;color:#68757F;">${esc(input.footer)}</p></td></tr>`);
  }
  parts.push(`<tr><td style="height:8px;line-height:8px;font-size:0;background-color:#006AFC;background-image:${EMAIL_GRADIENT};">&nbsp;</td></tr>`);
  parts.push("</table>");
  parts.push("</td></tr></table>");
  parts.push("</body></html>");
  return parts.join("\n");
}

function smtpSend({ to, subject, text, html, listUnsubscribe, listUnsubscribeUrl, profile, replyTo, fromName }) {
  return new Promise((resolve, reject) => {
    const host = process.env.SIGNL_SMTP_HOST || "smtp.gmail.com";
    const port = parseInt(process.env.SIGNL_SMTP_PORT || "465", 10);
    const prof = profile || senderProfile("default");
    const user = prof.user;
    const pass = prof.pass;
    const baseFrom = prof.from || "Magpie <hello@magpielocal.com>";
    const fromAddr = (baseFrom.match(/<([^>]+)>/) || [null, baseFrom])[1];
    // Partner co-brand (Build -105): a display-name override
    // swaps ONLY the name a mail client shows; the address,
    // the envelope sender and the auth all stay Magpie's.
    const safeName = typeof fromName === "string" ? fromName.replace(/[<>"\r\n]/g, "").trim().slice(0, 80) : "";
    const from = safeName ? `${safeName} <${fromAddr}>` : baseFrom;
    const replyToAddr = replyTo || prof.replyTo || null;

    const socket = tls.connect(port, host, { servername: host });
    socket.setEncoding("utf8");
    socket.setTimeout(15000);

    let buffer = "";
    const waiters = [];
    function onData(chunk) {
      buffer += chunk;
      let idx;
      while ((idx = buffer.indexOf("\n")) > -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        // SMTP multiline replies end with "250 " (space, not dash).
        if (/^\d{3} /.test(line) && waiters.length) {
          const w = waiters.shift();
          w(line);
        }
      }
    }
    socket.on("data", onData);
    socket.on("timeout", () => { socket.destroy(); reject(new Error("SMTP timeout")); });
    socket.on("error", reject);

    function reply() {
      return new Promise((res) => waiters.push(res));
    }
    function expect(code, line) {
      if (!line.startsWith(String(code))) throw new Error(`SMTP expected ${code}, got: ${line}`);
    }
    async function cmd(line, code) {
      const p = reply();
      socket.write(line + "\r\n");
      expect(code, await p);
    }

    (async () => {
      try {
        expect(220, await reply());
        await cmd(`EHLO app.magpielocal.com`, 250);
        await cmd("AUTH LOGIN", 334);
        await cmd(Buffer.from(user).toString("base64"), 334);
        await cmd(Buffer.from(pass).toString("base64"), 235);
        await cmd(`MAIL FROM:<${fromAddr}>`, 250);
        await cmd(`RCPT TO:<${to}>`, 250);
        await cmd("DATA", 354);
        // Build -114: with an html part the message becomes
        // multipart/alternative (text first, HTML second, the
        // text wording unchanged). Without one, the wire format
        // is byte-identical to the plain-text shape it replaces.
        const plainBody = String(text).replace(/\r?\n/g, "\r\n");
        let contentHeaders;
        let body;
        if (html) {
          const boundary = `signl-alt-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e12).toString(36)}`;
          contentHeaders = [`Content-Type: multipart/alternative; boundary="${boundary}"`];
          body = [
            `--${boundary}`,
            "Content-Type: text/plain; charset=utf-8",
            "",
            plainBody,
            `--${boundary}`,
            "Content-Type: text/html; charset=utf-8",
            "",
            String(html).replace(/\r?\n/g, "\r\n"),
            `--${boundary}--`,
          ].join("\r\n");
        } else {
          contentHeaders = ["Content-Type: text/plain; charset=utf-8"];
          body = plainBody;
        }
        const msg = [
          `From: ${from}`,
          `To: ${to}`,
          `Subject: ${subject}`,
          ...(replyToAddr ? [`Reply-To: ${replyToAddr}`] : []),
          ...(listUnsubscribeUrl ? listUnsubscribeUrlHeaders(listUnsubscribeUrl) : listUnsubscribe ? [listUnsubscribeHeader()] : []),
          "MIME-Version: 1.0",
          ...contentHeaders,
          "",
          body.replace(/^\./gm, ".."),
          ".",
        ].join("\r\n");
        const p = reply();
        socket.write(msg + "\r\n");
        expect(250, await p);
        socket.write("QUIT\r\n");
        socket.end();
        resolve(true);
      } catch (e) {
        socket.destroy();
        reject(e);
      }
    })();
  });
}

// Test-only mailer stub (the verify suites set SIGNL_MAIL_STUB=1):
// sendEmail never touches the network. Addresses containing
// "stubfail" report a failure; everything else reports sent, so the
// suites can drive success and failure paths deterministically.
// Production never sets this flag; with it unset, behavior below is
// exactly the real SMTP transport. The one profile rule the stub
// still enforces: an explicitly requested NON-default profile
// that is not configured refuses (sender_profile_unavailable),
// exactly like production, so a suite can prove the campaign
// sweep's wrong-identity refusal under the stub. No existing
// caller passes a profile, so default-profile stub behavior is
// byte-identical to before.
const MAIL_STUB = process.env.SIGNL_MAIL_STUB === "1";

async function sendEmail({ to, subject, text, html, listUnsubscribe, listUnsubscribeUrl, profile, fromMailbox, replyTo, fromName }) {
  const selector = profile !== undefined && profile !== null && profile !== "" ? profile : fromMailbox;
  const prof = senderProfile(selector);
  if (selector !== undefined && selector !== null && selector !== "" && !prof) {
    return { sent: false, queued: false, reason: "sender_profile_unknown" };
  }
  if (prof.name !== "default" && !prof.available) {
    return { sent: false, queued: false, reason: "sender_profile_unavailable" };
  }
  if (MAIL_STUB) {
    if (/stubfail/i.test(String(to))) return { sent: false, queued: false, reason: "stub_failure" };
    return { sent: true, stub: true };
  }
  if (!prof.available) return { sent: false, queued: true, reason: "transport_not_configured" };
  try {
    await smtpSend({ to, subject, text, html, listUnsubscribe: !!listUnsubscribe, listUnsubscribeUrl: listUnsubscribeUrl || null, profile: prof, replyTo, fromName });
    return { sent: true };
  } catch (e) {
    return { sent: false, queued: false, reason: String(e && e.message || e).slice(0, 200) };
  }
}

module.exports = { emailEnabled, sendEmail, listUnsubscribeHeader, listUnsubscribeUrlHeaders, UNSUBSCRIBE_ADDR, senderProfile, senderProfileAvailable, SENDER_PROFILE_NAMES, TEAM_REPLY_TO, brandedEmailHtml, designedEmailHtml, welcomeEmailHtml, marketBand453, escapeHtml, EMAIL_LOGO_URL, EMAIL_BADGE_APPLE_URL, EMAIL_BADGE_PLAY_URL, withAppFooter, APP_STORE_URL, GOOGLE_PLAY_URL, EMAIL_APP_FOOTER_LINE, emailBadgeRowHtml };
