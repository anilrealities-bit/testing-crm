const https = require('https');

const SENDER_EMAIL = 'admin@bombaynestrealities.com';
const SENDER_NAME = 'Bombay Nest Realities';
const API_HOST = 'api.brevo.com';

function getStatus() {
  return {
    configured: !!process.env.BREVO_API_KEY,
    provider: 'Brevo Transactional Email API',
    transport: 'HTTPS',
    senderEmail: SENDER_EMAIL
  };
}

function sendEmail({ to, subject, text, html }) {
  const apiKey = process.env.BREVO_API_KEY || '';
  if (!apiKey) return Promise.reject(new Error('Brevo API is not configured. Add BREVO_API_KEY to the Render DEVELOPMENT service environment.'));
  if (!to || !subject || (!text && !html)) return Promise.reject(new Error('Recipient, subject and a text or HTML body are required.'));

  const payload = JSON.stringify({
    sender: { name: SENDER_NAME, email: SENDER_EMAIL },
    to: [{ email: String(to).trim() }],
    subject: String(subject),
    textContent: text ? String(text) : undefined,
    htmlContent: html ? String(html) : undefined
  });

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: API_HOST, port: 443, path: '/v3/smtp/email', method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(payload)
      },
      timeout: 15000
    }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        let parsed = {};
        try { parsed = body ? JSON.parse(body) : {}; } catch (_) {}
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({
            success: true, messageId: parsed.messageId || null,
            acceptedByProvider: true, deliveredTo: String(to).trim(),
            provider: 'Brevo', dispatchedAt: new Date().toISOString()
          });
        } else {
          const message = parsed.message || parsed.code || ('Brevo API HTTP ' + res.statusCode);
          reject(new Error('Brevo API rejected email (' + res.statusCode + '): ' + message));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Brevo API request timed out.')));
    req.write(payload);
    req.end();
  });
}

function sendTestEmail() {
  const stamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  return sendEmail({
    to: SENDER_EMAIL,
    subject: '[Bombay Nest Realities] Brevo API Verification Test',
    text: 'Controlled test email from BNR CRM DEVELOPMENT. Timestamp (IST): ' + stamp + '. No employee account or password workflow was triggered.',
    html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;background:#071F43;color:#fff;border:1px solid #D9A441;border-radius:14px"><h2 style="color:#F3C66A">BOMBAY NEST REALITIES</h2><p>Brevo HTTPS API verification from the CRM DEVELOPMENT preview.</p><p>Timestamp (IST): ' + stamp + '</p><strong>No employee account or password workflow was triggered.</strong></div>'
  });
}

/**
 * Verifies only the configured API key against Brevo's account endpoint.
 * This performs no email send and never returns/logs the secret or raw response body.
 */
function verifyApiKey() {
  const apiKey = process.env.BREVO_API_KEY || '';
  if (!apiKey) {
    return Promise.resolve({ configured: false, valid: false, category: 'MISSING_KEY', keyFormat: 'NO_KEY' });
  }
  // Safe format-only diagnostics: never expose the key, prefix fragment, or length.
  const keyFormat = apiKey.startsWith('xkeysib-') ? 'API_V3_PREFIX_MATCH' : 'NOT_API_V3_PREFIX';
  const whitespace = apiKey !== apiKey.trim() ? 'EDGE_WHITESPACE_PRESENT' : 'NO_EDGE_WHITESPACE';

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: API_HOST,
      port: 443,
      path: '/v3/smtp/templates',
      method: 'GET',
      headers: { accept: 'application/json', 'api-key': apiKey },
      timeout: 12000
    }, res => {
      // Consume response without exposing account data or provider response text.
      res.resume();
      res.on('end', () => {
        const status = Number(res.statusCode || 0);
        if (status >= 200 && status < 300) {
          resolve({ configured: true, valid: true, category: 'AUTHENTICATED', httpStatus: status, keyFormat, whitespace });
        } else if (status === 401) {
          resolve({ configured: true, valid: false, category: 'UNAUTHORIZED_KEY', httpStatus: status, keyFormat, whitespace });
        } else if (status === 403) {
          resolve({ configured: true, valid: false, category: 'FORBIDDEN', httpStatus: status, keyFormat, whitespace });
        } else {
          resolve({ configured: true, valid: false, category: 'PROVIDER_HTTP_ERROR', httpStatus: status, keyFormat, whitespace });
        }
      });
    });
    req.on('error', err => reject(new Error(err && err.code === 'ETIMEDOUT' ? 'Brevo account verification timed out.' : 'Brevo account verification network error.')));
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    req.end();
  });
}

module.exports = { SENDER_EMAIL, getStatus, sendEmail, sendTestEmail, verifyApiKey };
