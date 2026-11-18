const tls = require('tls');
const crypto = require('crypto');

const SENDER_EMAIL = 'admin@bombaynestrealities.com';
const SMTP_HOST = process.env.TITAN_SMTP_HOST || 'smtpout.secureserver.net';
const SMTP_PORT = Number(process.env.TITAN_SMTP_PORT || 465);

function getConfig() {
  return {
    host: SMTP_HOST,
    port: SMTP_PORT,
    user: process.env.TITAN_SMTP_USER || SENDER_EMAIL,
    pass: process.env.TITAN_SMTP_PASS || '',
    from: process.env.TITAN_SMTP_FROM || SENDER_EMAIL
  };
}

function getStatus() {
  const c = getConfig();
  return {
    configured: !!(c.user && c.pass),
    host: c.host,
    port: c.port,
    secure: true,
    senderEmail: c.from
  };
}

function encodeHeader(value) {
  return '=?UTF-8?B?' + Buffer.from(String(value || ''), 'utf8').toString('base64') + '?=';
}

function base64Lines(value) {
  const b64 = Buffer.from(String(value || ''), 'utf8').toString('base64');
  return b64.match(/.{1,76}/g)?.join('\r\n') || '';
}

function buildMessage({ to, subject, text, html }) {
  const boundary = 'BNR_' + crypto.randomBytes(12).toString('hex');
  const lines = [
    'From: Bombay Nest Realities <' + getConfig().from + '>',
    'To: ' + to,
    'Subject: ' + encodeHeader(subject),
    'Date: ' + new Date().toUTCString(),
    'Message-ID: <' + crypto.randomBytes(16).toString('hex') + '@bombaynestrealities.com>',
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' + boundary + '"',
    '',
    '--' + boundary,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(text),
    '--' + boundary,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(html || text),
    '--' + boundary + '--',
    ''
  ];
  return lines.join('\r\n').replace(/(^|\r\n)\./g, '$1..');
}

function smtpSend({ to, subject, text, html }) {
  const config = getConfig();
  if (!config.pass) return Promise.reject(new Error('Titan SMTP is not configured. Add TITAN_SMTP_USER and TITAN_SMTP_PASS to the Render DEVELOPMENT service environment.'));
  if (!to || !subject || !text) return Promise.reject(new Error('Recipient, subject and text body are required.'));

  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host: config.host,
      port: config.port,
      servername: config.host,
      rejectUnauthorized: true
    });
    socket.setTimeout(15000);

    let buffer = '';
    let pending = null;
    let closed = false;

    function finish(err, result) {
      if (closed) return;
      closed = true;
      try { socket.end(); } catch (_) {}
      if (err) reject(err);
      else resolve(result);
    }

    function processBuffer() {
      if (!pending) return;
      const lines = buffer.split('\r\n');
      let consumed = 0;
      let finalLine = null;
      for (const line of lines) {
        if (!line) break;
        consumed += line.length + 2;
        if (/^\d{3} /.test(line)) { finalLine = line; break; }
      }
      if (!finalLine) return;
      buffer = buffer.slice(consumed);
      const waiter = pending;
      pending = null;
      const code = Number(finalLine.slice(0, 3));
      if (!waiter.expected.includes(code)) {
        waiter.reject(new Error('Titan SMTP error ' + code + ': ' + finalLine.slice(4)));
      } else {
        waiter.resolve(finalLine);
      }
    }

    function waitFor(expected) {
      return new Promise((res, rej) => {
        pending = { expected: Array.isArray(expected) ? expected : [expected], resolve: res, reject: rej };
        processBuffer();
      });
    }

    function command(line, expected) {
      const response = waitFor(expected);
      socket.write(line + '\r\n');
      return response;
    }

    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      processBuffer();
    });
    socket.on('error', err => finish(err));
    socket.on('timeout', () => finish(new Error('Titan SMTP connection timed out.')));
    socket.on('close', () => {
      if (!closed) finish(new Error('Titan SMTP connection closed unexpectedly.'));
    });

    (async () => {
      try {
        await waitFor(220);
        await command('EHLO bombaynestrealities.com', 250);
        await command('AUTH LOGIN', 334);
        await command(Buffer.from(config.user).toString('base64'), 334);
        await command(Buffer.from(config.pass).toString('base64'), 235);
        await command('MAIL FROM:<' + config.from + '>', 250);
        await command('RCPT TO:<' + to + '>', [250, 251]);
        await command('DATA', 354);
        const message = buildMessage({ to, subject, text, html }).replace(/\r?\n/g, '\r\n');
        const dataResponse = waitFor(250);
        socket.write(message + '.\r\n');
        const accepted = await dataResponse;
        await command('QUIT', 221);
        finish(null, {
          success: true,
          messageId: (message.match(/Message-ID: <([^>]+)>/i) || [])[1] || null,
          deliveredTo: to,
          smtpResponse: accepted,
          dispatchedAt: new Date().toISOString()
        });
      } catch (err) {
        finish(err);
      }
    })();
  });
}

async function sendTestEmail() {
  const stamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  return smtpSend({
    to: SENDER_EMAIL,
    subject: '[Bombay Nest Realities] Titan SMTP Verification',
    text: 'This is a controlled test email from the BNR CRM DEVELOPMENT preview.\nTimestamp (IST): ' + stamp + '\nNo password reset has been performed.',
    html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;background:#071F43;color:#fff;border:1px solid #D9A441;border-radius:14px"><h2 style="color:#F3C66A">BOMBAY NEST REALITIES</h2><p>Titan SMTP verification from the CRM DEVELOPMENT preview was accepted by the mail server.</p><p>Timestamp (IST): ' + stamp + '</p><strong>No password reset has been performed.</strong></div>'
  });
}

module.exports = { SENDER_EMAIL, getStatus, smtpSend, sendTestEmail };
