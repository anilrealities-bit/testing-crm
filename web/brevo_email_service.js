const https = require('https');
const tls = require('tls');

const SENDER_EMAIL = 'admin@bombaynestrealities.com';
const SENDER_NAME = 'Bombay Nest Realities';
const API_HOST = 'api.brevo.com';

function titanSmtpConfigured() {
  return Boolean(
    String(process.env.TITAN_SMTP_HOST || '').trim() &&
    String(process.env.TITAN_SMTP_USER || '').trim() &&
    String(process.env.TITAN_SMTP_PASS || '')
  );
}

// Render Free web services cannot open outbound SMTP ports 25/465/587.
// Keep the fallback off unless an SMTP-capable host/plan is explicitly enabled.
function titanSmtpEnabled() {
  return titanSmtpConfigured() && String(process.env.BNR_ENABLE_TITAN_SMTP || '').trim().toLowerCase() === 'true';
}

function getStatus() {
  const brevoConfigured = Boolean(process.env.BREVO_API_KEY);
  const smtpEnabled = titanSmtpEnabled();
  return {
    configured: brevoConfigured || smtpEnabled,
    provider: brevoConfigured ? (smtpEnabled ? 'Brevo HTTPS with Titan SMTP fallback' : 'Brevo HTTPS API') : (smtpEnabled ? 'Titan SMTP' : 'Not configured'),
    transport: brevoConfigured ? (smtpEnabled ? 'HTTPS with SMTP fallback' : 'HTTPS') : (smtpEnabled ? 'SMTP' : 'Not configured'),
    senderEmail: SENDER_EMAIL,
    fallbackConfigured: titanSmtpConfigured(),
    fallbackEnabled: smtpEnabled
  };
}

function readSmtpReply(socket) {
  return new Promise((resolve, reject) => {
    let data = '';
    const cleanup = () => {
      socket.removeListener('data', onData);
      socket.removeListener('error', onError);
      socket.removeListener('close', onClose);
    };
    const onData = chunk => {
      data += chunk.toString('utf8');
      const lines = data.split(/\r?\n/);
      const last = lines.filter(Boolean).slice(-1)[0] || '';
      if (/^\d{3} /.test(last)) {
        cleanup();
        const code = Number(last.slice(0, 3));
        if (code >= 400) reject(new Error('Titan SMTP rejected command (' + code + '): ' + lines.filter(Boolean).join(' ').slice(0, 220)));
        else resolve({ code, message: lines.filter(Boolean).join(' ') });
      }
    };
    const onError = err => { cleanup(); reject(new Error('Titan SMTP connection failed: ' + (err.code || err.message))); };
    const onClose = () => { cleanup(); reject(new Error('Titan SMTP connection closed unexpectedly.')); };
    socket.on('data', onData);
    socket.once('error', onError);
    socket.once('close', onClose);
  });
}

async function smtpCommand(socket, command, expectedCode) {
  const responsePromise = readSmtpReply(socket);
  socket.write(command + '\r\n');
  const response = await responsePromise;
  if (expectedCode && response.code !== expectedCode) throw new Error('Titan SMTP expected ' + expectedCode + ' but received ' + response.code + '.');
  return response;
}

function base64Lines(value) {
  return Buffer.from(String(value), 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n').trim();
}

async function sendViaTitanSMTP({ to, subject, text, html }) {
  if (!titanSmtpConfigured()) throw new Error('Titan SMTP fallback is not fully configured.');
  const host = String(process.env.TITAN_SMTP_HOST).trim();
  const port = Number(process.env.TITAN_SMTP_PORT || 465);
  if (port !== 465) throw new Error('Titan SMTP fallback requires implicit TLS on port 465; configured port is ' + port + '.');
  const username = String(process.env.TITAN_SMTP_USER).trim();
  const password = String(process.env.TITAN_SMTP_PASS);
  const from = String(process.env.TITAN_SMTP_FROM || username).trim();
  const recipient = String(to).trim();
  const socket = tls.connect({ host, port, servername: host, rejectUnauthorized: true });
  socket.setTimeout(20000, () => socket.destroy(new Error('Titan SMTP timed out.')));
  try {
    await new Promise((resolve, reject) => {
      socket.once('secureConnect', resolve);
      socket.once('error', reject);
    });
    const greeting = await readSmtpReply(socket);
    if (greeting.code !== 220) throw new Error('Titan SMTP greeting failed (' + greeting.code + ').');
    await smtpCommand(socket, 'EHLO bnr-crm.local', 250);
    await smtpCommand(socket, 'AUTH LOGIN', 334);
    await smtpCommand(socket, Buffer.from(username).toString('base64'), 334);
    await smtpCommand(socket, Buffer.from(password).toString('base64'), 235);
    await smtpCommand(socket, 'MAIL FROM:<' + from + '>', 250);
    await smtpCommand(socket, 'RCPT TO:<' + recipient + '>', 250);
    await smtpCommand(socket, 'DATA', 354);

    const boundary = 'bnr_' + require('crypto').randomBytes(12).toString('hex');
    const encodedSubject = '=?UTF-8?B?' + Buffer.from(String(subject), 'utf8').toString('base64') + '?=';
    const plain = String(text || (html ? html.replace(/<[^>]*>/g, ' ') : ''));
    const htmlPart = String(html || '<pre>' + plain.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])) + '</pre>');
    const message = [
      'From: ' + SENDER_NAME + ' <' + from + '>',
      'To: <' + recipient + '>',
      'Subject: ' + encodedSubject,
      'MIME-Version: 1.0',
      'Content-Type: multipart/alternative; boundary="' + boundary + '"',
      '',
      '--' + boundary,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      base64Lines(plain),
      '--' + boundary,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      base64Lines(htmlPart),
      '--' + boundary + '--',
      ''
    ].join('\r\n').replace(/(^|\r\n)\./g, '$1..');
    const dataReply = readSmtpReply(socket);
    socket.write(message + '.\r\n');
    const accepted = await dataReply;
    if (accepted.code !== 250) throw new Error('Titan SMTP did not accept the message (' + accepted.code + ').');
    await smtpCommand(socket, 'QUIT', 221);
    return {
      success: true, messageId: null, acceptedByProvider: true,
      deliveredTo: recipient, provider: 'Titan SMTP', dispatchedAt: new Date().toISOString()
    };
  } finally {
    socket.end();
  }
}

function sendViaBrevo({ to, subject, text, html }) {
  const apiKey = process.env.BREVO_API_KEY || '';
  if (!apiKey) return Promise.reject(new Error('Brevo API key is not configured.'));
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
      headers: { accept: 'application/json', 'api-key': apiKey, 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) },
      timeout: 15000
    }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        let parsed = {};
        try { parsed = body ? JSON.parse(body) : {}; } catch (_) {}
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ success: true, messageId: parsed.messageId || null, acceptedByProvider: true, deliveredTo: String(to).trim(), provider: 'Brevo', dispatchedAt: new Date().toISOString() });
        } else {
          reject(new Error('Brevo API rejected email (' + res.statusCode + '): ' + (parsed.message || parsed.code || 'Provider request failed.')));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Brevo API request timed out.')));
    req.write(payload);
    req.end();
  });
}

async function sendEmail({ to, subject, text, html }) {
  if (!to || !subject || (!text && !html)) throw new Error('Recipient, subject and a text or HTML body are required.');
  let brevoError = null;
  if (process.env.BREVO_API_KEY) {
    try { return await sendViaBrevo({ to, subject, text, html }); }
    catch (error) { brevoError = error; }
  }
  if (titanSmtpEnabled()) {
    try { return await sendViaTitanSMTP({ to, subject, text, html }); }
    catch (smtpError) {
      throw new Error('Brevo delivery failed: ' + (brevoError ? brevoError.message : 'API key unavailable') + '; Titan SMTP fallback failed: ' + smtpError.message);
    }
  }
  throw brevoError || new Error('No working email provider is configured. Configure Brevo or Titan SMTP.');
}

function sendTestEmail() {
  const stamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  return sendEmail({
    to: SENDER_EMAIL,
    subject: '[Bombay Nest Realities] Transactional Email Verification Test',
    text: 'Controlled transactional email test from BNR CRM. Timestamp (IST): ' + stamp + '. No employee account or password workflow was triggered.',
    html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;background:#071F43;color:#fff;border:1px solid #D9A441;border-radius:14px"><h2 style="color:#F3C66A">BOMBAY NEST REALITIES</h2><p>Controlled transactional email verification from BNR CRM.</p><p>Timestamp (IST): ' + stamp + '</p><strong>No employee account or password workflow was triggered.</strong></div>'
  });
}

/** Verifies Brevo API authentication and classifies IP authorization errors without exposing secrets. */
function verifyApiKey() {
  const apiKey = process.env.BREVO_API_KEY || '';
  if (!apiKey) return Promise.resolve({ configured: false, valid: false, category: 'MISSING_KEY' });
  const keyFormat = apiKey.startsWith('xkeysib-') ? 'API_V3_PREFIX_MATCH' : 'NOT_API_V3_PREFIX';
  const whitespace = apiKey !== apiKey.trim() ? 'EDGE_WHITESPACE_PRESENT' : 'NO_EDGE_WHITESPACE';
  return new Promise((resolve, reject) => {
    const req = https.request({ hostname: API_HOST, port: 443, path: '/v3/smtp/templates', method: 'GET', headers: { accept: 'application/json', 'api-key': apiKey }, timeout: 12000 }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { if (body.length < 4096) body += chunk; });
      res.on('end', () => {
        const status = Number(res.statusCode || 0);
        let providerMessage = '';
        try {
          const parsed = body ? JSON.parse(body) : {};
          providerMessage = String(parsed.message || parsed.code || '');
        } catch (_) {}
        const ipBlocked = status === 401 && /unrecogni[sz]ed.{0,60}ip|ip.{0,60}not authori[sz]ed|unauthori[sz]ed ip/i.test(providerMessage);
        if (status >= 200 && status < 300) resolve({ configured: true, valid: true, category: 'AUTHENTICATED', httpStatus: status, keyFormat, whitespace });
        else if (ipBlocked) resolve({ configured: true, valid: false, category: 'IP_NOT_AUTHORIZED', httpStatus: status, keyFormat, whitespace });
        else if (status === 401) resolve({ configured: true, valid: false, category: 'INVALID_OR_RESTRICTED_KEY', httpStatus: status, keyFormat, whitespace });
        else if (status === 403) resolve({ configured: true, valid: false, category: 'FORBIDDEN', httpStatus: status, keyFormat, whitespace });
        else resolve({ configured: true, valid: false, category: 'PROVIDER_HTTP_ERROR', httpStatus: status, keyFormat, whitespace });
      });
    });
    req.on('error', err => resolve({ configured: true, valid: false, category: err && err.code === 'ETIMEDOUT' ? 'TIMEOUT' : 'NETWORK_ERROR' }));
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    req.end();
  });
}

/**
 * Performs a TLS + SMTP AUTH LOGIN handshake only. It sends no email and never
 * returns or logs the SMTP host, username, password, or raw provider response.
 */
async function verifyTitanSmtp() {
  if (!titanSmtpConfigured()) return { configured: false, valid: false, category: 'NOT_CONFIGURED' };
  if (!titanSmtpEnabled()) return { configured: true, valid: false, category: 'DISABLED_FOR_RENDER_FREE_PLAN' };
  const host = String(process.env.TITAN_SMTP_HOST || '').trim();
  const port = Number(process.env.TITAN_SMTP_PORT || 465);
  const username = String(process.env.TITAN_SMTP_USER || '').trim();
  const password = String(process.env.TITAN_SMTP_PASS || '');
  if (port !== 465) return { configured: true, valid: false, category: 'UNSUPPORTED_PORT', port };
  const socket = tls.connect({ host, port, servername: host, rejectUnauthorized: true });
  socket.setTimeout(15000, () => socket.destroy(Object.assign(new Error('SMTP verification timed out.'), { code: 'ETIMEDOUT' })));
  try {
    await new Promise((resolve, reject) => {
      socket.once('secureConnect', resolve);
      socket.once('error', reject);
    });
    const greeting = await readSmtpReply(socket);
    if (greeting.code !== 220) return { configured: true, valid: false, category: 'SMTP_GREETING_REJECTED', smtpCode: greeting.code };
    await smtpCommand(socket, 'EHLO bnr-crm.local', 250);
    await smtpCommand(socket, 'AUTH LOGIN', 334);
    await smtpCommand(socket, Buffer.from(username).toString('base64'), 334);
    await smtpCommand(socket, Buffer.from(password).toString('base64'), 235);
    return { configured: true, valid: true, category: 'AUTHENTICATED', transport: 'SMTP_TLS', port };
  } catch (error) {
    const message = String(error && error.message ? error.message : '');
    const smtpCode = (message.match(/(?:command|received)\s*\(?([245]\d\d)\)?/i) || [])[1];
    const category = error && error.code === 'ETIMEDOUT' ? 'TIMEOUT'
      : error && error.code === 'ENOTFOUND' ? 'DNS_ERROR'
      : error && error.code === 'ECONNREFUSED' ? 'CONNECTION_REFUSED'
      : /certificate|tls|ssl/i.test(message) ? 'TLS_ERROR'
      : smtpCode === '535' || smtpCode === '534' ? 'AUTH_REJECTED'
      : smtpCode ? 'SMTP_REJECTED'
      : 'SMTP_CONNECTION_ERROR';
    return { configured: true, valid: false, category, ...(smtpCode ? { smtpCode: Number(smtpCode) } : {}) };
  } finally {
    socket.end();
  }
}

async function verifyProviders() {
  const [brevo, titan] = await Promise.all([verifyApiKey(), verifyTitanSmtp()]);
  return { brevo, titan };
}

module.exports = { SENDER_EMAIL, getStatus, sendEmail, sendTestEmail, verifyApiKey, verifyTitanSmtp, verifyProviders };
