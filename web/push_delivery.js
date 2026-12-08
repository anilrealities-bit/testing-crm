'use strict';

// Dependency-free RFC 8291 Web Push + RFC  vapid authentication.
// Configure BNR_VAPID_PUBLIC_KEY (base64url uncompressed P-256 public key),
// BNR_VAPID_PRIVATE_KEY (base64url 32-byte scalar), and BNR_VAPID_SUBJECT (mailto:...).
const crypto = require('crypto');

function b64url(buffer) {
  return Buffer.from(buffer).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function fromB64url(value) {
  const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized + '='.repeat((4 - normalized.length % 4) % 4), 'base64');
}
function hkdfExtract(salt, ikm) {
  return crypto.createHmac('sha256', salt).update(ikm).digest();
}
function hkdfExpand(prk, info, length) {
  const blocks = [];
  let previous = Buffer.alloc(0);
  let size = 0;
  for (let counter = 1; size < length; counter++) {
    previous = crypto.createHmac('sha256', prk)
      .update(Buffer.concat([previous, info, Buffer.from([counter])])).digest();
    blocks.push(previous);
    size += previous.length;
  }
  return Buffer.concat(blocks).subarray(0, length);
}
function vapidKeys() {
  const privateKey = fromB64url(process.env.BNR_VAPID_PRIVATE_KEY);
  if (privateKey.length !== 32) throw new Error('VAPID private key is not configured or invalid.');

  // The public key used for browser subscriptions MUST be the public half of
  // the private key used to sign VAPID JWTs. Trusting a separately configured
  // public-key environment variable can silently pair unrelated keys and
  // causes push providers to reject every delivery with VapidPkHashMismatch.
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(privateKey);
  const publicKey = ecdh.getPublicKey();
  if (publicKey.length !== 65) throw new Error('Derived VAPID public key is invalid.');
  return { publicKey, privateKey };
}
function vapidToken(audience) {
  const keys = vapidKeys();
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(keys.privateKey);
  const publicKey = ecdh.getPublicKey();
  const header = b64url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(Buffer.from(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: process.env.BNR_VAPID_SUBJECT || 'mailto:admin@bombaynestrealities.com'
  })));
  const signingInput = header + '.' + claims;
  const jwk = {
    kty: 'EC', crv: 'P-256', x: b64url(publicKey.subarray(1, 33)),
    y: b64url(publicKey.subarray(33, 65)), d: b64url(keys.privateKey), ext: true
  };
  const privateObject = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
  const signature = crypto.sign('sha256', Buffer.from(signingInput), {
    key: privateObject, dsaEncoding: 'ieee-p1363'
  });
  return { token: signingInput + '.' + b64url(signature), publicKey: keys.publicKey };
}
function encryptPayload(subscription, payload) {
  const clientPublic = fromB64url(subscription.p256dh);
  const authSecret = fromB64url(subscription.auth);
  if (clientPublic.length !== 65 || authSecret.length < 16) throw new Error('Invalid push subscription key material.');
  const ephemeral = crypto.createECDH('prime256v1');
  ephemeral.generateKeys();
  const serverPublic = ephemeral.getPublicKey();
  const sharedSecret = ephemeral.computeSecret(clientPublic);
  // RFC 8291: authenticate the ECDH secret first, then derive the content
  // encryption input key using the client and server public keys.
  const authPrk = hkdfExtract(authSecret, sharedSecret);
  const authInfo = Buffer.concat([Buffer.from('WebPush: info\0'), clientPublic, serverPublic]);
  const ikm = hkdfExpand(authPrk, authInfo, 32);
  const salt = crypto.randomBytes(16);
  const saltPrk = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(saltPrk, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdfExpand(saltPrk, Buffer.from('Content-Encoding: nonce\0'), 12);
  const plaintext = Buffer.concat([Buffer.from(JSON.stringify(payload)), Buffer.from([2])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  const recordSize = Buffer.alloc(4); recordSize.writeUInt32BE(4096, 0);
  return Buffer.concat([salt, recordSize, Buffer.from([serverPublic.length]), serverPublic, encrypted]);
}
async function send(subscription, payload) {
  const endpoint = new URL(subscription.endpoint);
  const host = endpoint.hostname.toLowerCase();
  const allowedHost = host === 'fcm.googleapis.com' || host.endsWith('.push.apple.com') || host === 'updates.push.services.mozilla.com' || host.endsWith('.push.services.mozilla.com');
  if (endpoint.protocol !== 'https:' || !allowedHost) throw new Error('Untrusted push service endpoint.');
  const auth = vapidToken(endpoint.origin);
  const body = encryptPayload(subscription, payload);
  let response;
  try {
    response = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: 'vapid t=' + auth.token + ', k=' + b64url(auth.publicKey),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: payload.severity === 'CRITICAL' ? 'high' : 'normal'
      },
      body
    });
  } catch (networkError) {
    networkError.retryable = true;
    throw networkError;
  }
  if (response.status === 404 || response.status === 410) return { expired: true };
  if (!response.ok) {
    const providerMessage = (await response.text()).replace(/[\\r\\n\\t]+/g, ' ').slice(0, 180);
    const providerError = new Error('Push provider rejected delivery (' + response.status + ')' +
      (providerMessage ? ': ' + providerMessage : '.'));
    providerError.statusCode = response.status;
    const vapidHashMismatch = /VapidPkHashMismatch/i.test(providerMessage);
    const vapidCredentialMismatch = /vapid/i.test(providerMessage) &&
      /(credentials?|keys?).{0,160}(do not correspond|not match|mismatch|subscription)|(subscription).{0,160}(credentials?|keys?)/i.test(providerMessage);
    providerError.providerCode = vapidHashMismatch ? 'VapidPkHashMismatch'
      : (vapidCredentialMismatch ? 'VapidCredentialMismatch' : '');
    providerError.retryable = response.status === 429 || response.status >= 500;
    throw providerError;
  }
  return { delivered: true };
}
module.exports = { send, vapidKeys };
