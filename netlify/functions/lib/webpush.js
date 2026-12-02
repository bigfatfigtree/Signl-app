// Web Push delivery (Build -266, "Nashville Ready").
//
// THE GAP THIS CLOSES: Build -230 wired push for the native apps
// only (FCM, lib/push.js). The service worker carried no push
// handler and the web app never created a Push API subscription,
// so every browser/PWA user — the large majority of the roster —
// could never receive a push at all, even with FCM configured.
// This module is the web half: RFC 8292 (VAPID) sender auth +
// RFC 8291 (aes128gcm) payload encryption, zero-dependency on
// Node's crypto, mirroring the hand-rolled style of lib/stripe.js
// and lib/push.js.
//
// ENV GATE (Jeff/ops step, same shape as the FCM gate): set
//   WEBPUSH_VAPID_PUBLIC_KEY   (base64url P-256 public key)
//   WEBPUSH_VAPID_PRIVATE_KEY  (base64url P-256 private scalar)
//   WEBPUSH_VAPID_SUBJECT      (mailto: or https: contact URI)
// Until all three land, webPushConfigured() is false and dispatch
// is a recorded no-op; the in-app note remains the guaranteed
// record. Generate a keypair with:
//   node -e "const c=require('crypto');const b=s=>Buffer.from(s.replace(/-/g,'+').replace(/_/g,'/'),'base64');const u=buf=>buf.toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');const k=c.generateKeyPairSync('ec',{namedCurve:'P-256'});const j=k.privateKey.export({format:'jwk'});console.log('WEBPUSH_VAPID_PUBLIC_KEY='+u(Buffer.concat([Buffer.from([4]),b(j.x),b(j.y)])));console.log('WEBPUSH_VAPID_PRIVATE_KEY='+j.d);"
// (prints both keys in base64url form: the public key is the
// 65-byte uncompressed P-256 point, the private key is the JWK
// scalar; verified working 2026-12-01.)
//
// Subscriptions are stored by the /api/me/push/subscriptions route
// as webpush:{userId}:{endpointHash} records carrying the raw
// subscription JSON ({ endpoint, keys: { p256dh, auth } }).
// A 404/410 answer from the push service prunes the record, the
// same dead-token rule lib/push.js applies to FCM tokens.

const crypto = require("crypto");
const store = require("./store");

function b64urlToBuf(s) {
  return Buffer.from(String(s || "").replace(/-/g, "+").replace(/_/g, "/"), "base64");
}
function bufToB64url(buf) {
  return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function vapidKeys() {
  const pub = process.env.WEBPUSH_VAPID_PUBLIC_KEY || "";
  const priv = process.env.WEBPUSH_VAPID_PRIVATE_KEY || "";
  const subject = process.env.WEBPUSH_VAPID_SUBJECT || "";
  if (!pub || !priv || !subject) return null;
  try {
    const pubBuf = b64urlToBuf(pub);
    if (pubBuf.length !== 65 || pubBuf[0] !== 0x04) return null;
    return { pub, priv, subject, pubBuf };
  } catch (e) {
    return null;
  }
}

function webPushConfigured() {
  return vapidKeys() !== null;
}

function endpointHash(endpoint) {
  return crypto.createHash("sha256").update(String(endpoint)).digest("hex").slice(0, 24);
}

// ---- VAPID JWT (RFC 8292): ES256 over { aud, exp, sub } ----
function vapidAuthorization(endpoint, keys) {
  const aud = new URL(endpoint).origin;
  const header = bufToB64url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = bufToB64url(JSON.stringify({
    aud,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: keys.subject,
  }));
  const unsigned = `${header}.${claims}`;
  const privJwk = {
    kty: "EC", crv: "P-256",
    x: bufToB64url(keys.pubBuf.subarray(1, 33)),
    y: bufToB64url(keys.pubBuf.subarray(33, 65)),
    d: keys.priv,
  };
  const keyObj = crypto.createPrivateKey({ key: privJwk, format: "jwk" });
  const sig = crypto.sign("sha256", Buffer.from(unsigned), { key: keyObj, dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${bufToB64url(sig)}, k=${keys.pub}`;
}

// ---- RFC 8291 aes128gcm encryption ----
// salt(16) || rs(4)=4096 || idlen(1)=65 || sender public key(65)
// then one AES-128-GCM record: ciphertext || tag(16), with the
// plaintext padded as payload || 0x02 (final-record delimiter).
function encryptPayload(uaPublicB64, authB64, plaintext) {
  const uaPublic = b64urlToBuf(uaPublicB64);
  const authSecret = b64urlToBuf(authB64);
  const eph = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const ephJwk = eph.publicKey.export({ format: "jwk" });
  const senderPublic = Buffer.concat([Buffer.from([0x04]), b64urlToBuf(ephJwk.x), b64urlToBuf(ephJwk.y)]);
  const uaKeyObj = crypto.createPublicKey({
    key: { kty: "EC", crv: "P-256", x: bufToB64url(uaPublic.subarray(1, 33)), y: bufToB64url(uaPublic.subarray(33, 65)) },
    format: "jwk",
  });
  const ecdhSecret = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: uaKeyObj });
  const salt = crypto.randomBytes(16);
  // PRK_key = HKDF-SHA256(authSecret, ecdhSecret, "WebPush: info" || 0x00 || uaPublic || senderPublic, 32)
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), uaPublic, senderPublic]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", ecdhSecret, authSecret, keyInfo, 32));
  // RFC 8291 §3.4/§3.5: hkdfSync(ikm, salt, info) performs
  // HKDF-Extract(salt, IKM) + Expand(info) in one call, which is
  // exactly the CEK and NONCE derivations.
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12));
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const padded = Buffer.concat([Buffer.from(String(plaintext), "utf8"), Buffer.from([0x02])]);
  const body = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(16 + 4 + 1);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(senderPublic.length, 20);
  return Buffer.concat([header, senderPublic, body]);
}

// Test seam (verify suites only): decrypt a body produced by
// encryptPayload with the subscriber's private key, proving the
// round trip without a real push service or a real user.
function decryptPayloadForTest(uaPrivateB64, uaPublicB64, authB64, body) {
  const salt = body.subarray(0, 16);
  const idLen = body.readUInt8(20);
  const senderPublic = body.subarray(21, 21 + idLen);
  const ciphertext = body.subarray(21 + idLen);
  const uaPublic = b64urlToBuf(uaPublicB64);
  const authSecret = b64urlToBuf(authB64);
  const privJwk = {
    kty: "EC", crv: "P-256",
    x: bufToB64url(uaPublic.subarray(1, 33)),
    y: bufToB64url(uaPublic.subarray(33, 65)),
    d: uaPrivateB64,
  };
  const privKey = crypto.createPrivateKey({ key: privJwk, format: "jwk" });
  const senderKey = crypto.createPublicKey({
    key: { kty: "EC", crv: "P-256", x: bufToB64url(senderPublic.subarray(1, 33)), y: bufToB64url(senderPublic.subarray(33, 65)) },
    format: "jwk",
  });
  const ecdhSecret = crypto.diffieHellman({ privateKey: privKey, publicKey: senderKey });
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), uaPublic, senderPublic]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", ecdhSecret, authSecret, keyInfo, 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12));
  const tag = ciphertext.subarray(ciphertext.length - 16);
  const data = ciphertext.subarray(0, ciphertext.length - 16);
  const decipher = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(data), decipher.final()]);
  // Strip padding: trailing zero bytes then the 0x02 delimiter.
  let end = plain.length;
  while (end > 0 && plain[end - 1] === 0) end--;
  if (end > 0 && plain[end - 1] === 0x02) end--;
  return plain.subarray(0, end).toString("utf8");
}

async function sendToSubscription(userId, sub, payloadText) {
  const keys = vapidKeys();
  if (!keys) return { sent: false, reason: "not_configured" };
  if (!sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
    return { sent: false, reason: "bad_subscription" };
  }
  const body = encryptPayload(sub.keys.p256dh, sub.keys.auth, payloadText);
  const endpoint = process.env.WEBPUSH_ENDPOINT_OVERRIDE || sub.endpoint;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: vapidAuthorization(sub.endpoint, keys),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "normal",
      Topic: "magpie-note",
    },
    body,
  });
  if (res.status === 201 || res.status === 200) return { sent: true };
  if (res.status === 404 || res.status === 410) {
    await store.del(`webpush:${userId}:${endpointHash(sub.endpoint)}`);
    return { sent: false, reason: "dead_subscription_pruned" };
  }
  return { sent: false, reason: `push_service_http_${res.status}` };
}

module.exports = {
  webPushConfigured,
  vapidKeys,
  endpointHash,
  sendToSubscription,
  // test seams
  encryptPayload,
  decryptPayloadForTest,
  bufToB64url,
  b64urlToBuf,
};
