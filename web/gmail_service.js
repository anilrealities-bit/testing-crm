const fs = require('fs');
const path = require('path');
const https = require('https');

const CONFIG_PATH = path.resolve(__dirname, 'gmail_oauth_config.json');
const SENDER_EMAIL = 'admin@bombaynestrealities.com';
const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

function loadGmailConfig() {
  let fileConfig = {};
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      fileConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch (e) {
    console.warn('Error reading gmail_oauth_config.json:', e.message);
  }

  return {
    clientId: process.env.GMAIL_CLIENT_ID || fileConfig.clientId || '',
    clientSecret: process.env.GMAIL_CLIENT_SECRET || fileConfig.clientSecret || '',
    refreshToken: process.env.GMAIL_REFRESH_TOKEN || fileConfig.refreshToken || '',
    accessToken: fileConfig.accessToken || '',
    expiresAt: fileConfig.expiresAt || 0,
    connectedEmail: null, // Re-authorize the official mailbox before enabling email dispatch.
    lastConnectedAt: fileConfig.lastConnectedAt || null
  };
}

function saveGmailConfig(updates) {
  const current = loadGmailConfig();
  const merged = { ...current, ...updates };
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2), 'utf8');
  } catch (e) {
    console.error('Error saving gmail_oauth_config.json:', e.message);
  }
  return merged;
}

function getAuthUrl(redirectUri, clientIdOverride = null) {
  const config = loadGmailConfig();
  const clientId = clientIdOverride || config.clientId;
  if (!clientId) {
    throw new Error('Google OAuth Client ID is required to generate the authorization URL.');
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GMAIL_SEND_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true'
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

function httpsPost(urlStr, data, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const bodyStr = typeof data === 'string' ? data : JSON.stringify(data);
    const reqHeaders = {
      ...headers,
      'Content-Length': Buffer.byteLength(bodyStr)
    };

    const req = https.request({
      hostname: u.hostname,
      port: 443,
      path: u.pathname + u.search,
      method: 'POST',
      headers: reqHeaders,
      timeout: 10000
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            const err = new Error(parsed.error_description || parsed.error?.message || `HTTP ${res.statusCode}: ${body}`);
            err.statusCode = res.statusCode;
            err.response = parsed;
            reject(err);
          }
        } catch (e) {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ raw: body });
          } else {
            const err = new Error(`HTTP ${res.statusCode}: ${body}`);
            err.statusCode = res.statusCode;
            reject(err);
          }
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout posting to ${urlStr}`));
    });

    req.write(bodyStr);
    req.end();
  });
}

async function exchangeCodeForTokens(code, redirectUri, clientIdOverride = null, clientSecretOverride = null) {
  const config = loadGmailConfig();
  const clientId = clientIdOverride || config.clientId;
  const clientSecret = clientSecretOverride || config.clientSecret;

  if (!clientId || !clientSecret) {
    throw new Error('OAuth Client ID and Client Secret are required to exchange authorization code.');
  }

  const postData = new URLSearchParams({
    code: code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code'
  }).toString();

  const tokenRes = await httpsPost('https://oauth2.googleapis.com/token', postData, {
    'Content-Type': 'application/x-www-form-urlencoded'
  });

  const now = Date.now();
  const expiresInMs = (tokenRes.expires_in || 3600) * 1000;

  const saved = saveGmailConfig({
    clientId,
    clientSecret,
    refreshToken: tokenRes.refresh_token || config.refreshToken,
    accessToken: tokenRes.access_token,
    expiresAt: now + expiresInMs - (60 * 1000), // 1-minute safety window
    connectedEmail: SENDER_EMAIL,
    lastConnectedAt: new Date().toISOString()
  });

  return {
    success: true,
    connectedEmail: SENDER_EMAIL,
    hasRefreshToken: !!saved.refreshToken,
    expiresIn: tokenRes.expires_in
  };
}

async function getValidAccessToken() {
  const config = loadGmailConfig();
  if (!config.refreshToken) {
    throw new Error('Gmail API not connected. Missing OAuth refresh token. Re-authorize the official Bombay Nest Realities mailbox.');
  }

  // If existing access token is valid, reuse it
  if (config.accessToken && config.expiresAt && Date.now() < config.expiresAt) {
    return config.accessToken;
  }

  // Refresh access token using refresh_token
  const postData = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: config.refreshToken,
    grant_type: 'refresh_token'
  }).toString();

  const tokenRes = await httpsPost('https://oauth2.googleapis.com/token', postData, {
    'Content-Type': 'application/x-www-form-urlencoded'
  });

  const now = Date.now();
  const expiresInMs = (tokenRes.expires_in || 3600) * 1000;

  saveGmailConfig({
    accessToken: tokenRes.access_token,
    expiresAt: now + expiresInMs - (60 * 1000)
  });

  return tokenRes.access_token;
}

function buildRawMimeMessage({ to, from, subject, bodyText, bodyHtml }) {
  const boundary = 'BNR_MIME_BOUNDARY_' + Date.now();
  const lines = [
    `To: ${to}`,
    `From: Bombay Nest Realities <${from}>`,
    `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    bodyText,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    bodyHtml,
    '',
    `--${boundary}--`
  ];

  return Buffer.from(lines.join('\r\n')).toString('base64url');
}

async function sendGmailMessage({ to = SENDER_EMAIL, subject, bodyText, bodyHtml }) {
  const accessToken = await getValidAccessToken();
  const rawMessage = buildRawMimeMessage({
    to,
    from: SENDER_EMAIL,
    subject,
    bodyText,
    bodyHtml
  });

  const res = await httpsPost('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    raw: rawMessage
  }, {
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json'
  });

  return {
    success: true,
    messageId: res.id,
    threadId: res.threadId,
    deliveredTo: to,
    dispatchedAt: new Date().toISOString()
  };
}

async function sendTestVerificationEmail() {
  const nowIST = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const subject = `[Bombay Nest Realities] Official Gmail API Verification Test • ${nowIST}`;
  const bodyText = `
Bombay Nest Realities CRM – Official Gmail API Verification Test

Sender: ${SENDER_EMAIL}
Recipient: ${SENDER_EMAIL}
Authorization Scope: https://www.googleapis.com/auth/gmail.send
Timestamp: ${nowIST}

This is a controlled verification test to confirm that:
1. Google OAuth 2.0 authorization is active and valid.
2. The official Gmail API (gmail.send) successfully transmitted this message.
3. The message is received in your Inbox and recorded in your Sent folder.

No automated onboarding or password reset workflows have been connected yet.
Pending your review and explicit approval.

Bombay Nest Realities Security Gateway
Worli Sea Face, South Mumbai
  `.trim();

  const bodyHtml = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #071F43; color: #FFFFFF; border: 1.5px solid #D9A441; border-radius: 16px; padding: 24px;">
  <div style="text-align: center; border-bottom: 1px solid rgba(217, 164, 65, 0.3); padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="color: #F3C66A; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: 0.5px;">BOMBAY NEST REALITIES</h2>
    <p style="color: #94A3B8; font-size: 12px; margin: 4px 0 0 0;">South Mumbai Luxury Real Estate CRM • Security Gateway</p>
  </div>

  <div style="background: rgba(34, 197, 94, 0.15); border: 1px solid rgba(34, 197, 94, 0.4); border-radius: 12px; padding: 14px; margin-bottom: 20px; text-align: center;">
    <div style="font-size: 26px; margin-bottom: 4px;">✅</div>
    <div style="color: #4ADE80; font-size: 15px; font-weight: 700;">Official Gmail API Verification Successful</div>
    <div style="color: #CBD5E1; font-size: 12px; margin-top: 4px;">Controlled single test email dispatched to <strong>${SENDER_EMAIL}</strong></div>
  </div>

  <div style="background: #0B2553; border-radius: 12px; padding: 16px; margin-bottom: 20px; font-size: 13px; line-height: 1.6;">
    <div style="color: #F3C66A; font-weight: 700; margin-bottom: 8px;">Technical Verification Parameters:</div>
    <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
      <tr><td style="color: #94A3B8; padding: 4px 0;">Sender Account:</td><td style="color: #FFFFFF; font-weight: 600;">${SENDER_EMAIL}</td></tr>
      <tr><td style="color: #94A3B8; padding: 4px 0;">Recipient:</td><td style="color: #FFFFFF; font-weight: 600;">${SENDER_EMAIL}</td></tr>
      <tr><td style="color: #94A3B8; padding: 4px 0;">Authorized Scope:</td><td style="color: #38BDF8; font-family: monospace;">gmail.send</td></tr>
      <tr><td style="color: #94A3B8; padding: 4px 0;">Timestamp (IST):</td><td style="color: #FFFFFF;">${nowIST}</td></tr>
      <tr><td style="color: #94A3B8; padding: 4px 0;">Inbox Status:</td><td style="color: #4ADE80; font-weight: 600;">Delivered</td></tr>
      <tr><td style="color: #94A3B8; padding: 4px 0;">Sent Folder Status:</td><td style="color: #4ADE80; font-weight: 600;">Recorded in Sent Mail</td></tr>
    </table>
  </div>

  <div style="background: rgba(217, 164, 65, 0.1); border-left: 3px solid #D9A441; padding: 12px; border-radius: 6px; font-size: 12px; color: #CBD5E1; line-height: 1.5;">
    ℹ️ <strong>Controlled Test Notice:</strong> No employee onboarding, credential generation, or password reset approval workflows have been automated yet. They remain paused pending your verification of this message in your Gmail Inbox and Sent folder.
  </div>

  <div style="margin-top: 24px; text-align: center; border-top: 1px solid rgba(217, 164, 65, 0.2); padding-top: 14px; font-size: 11px; color: #94A3B8;">
    Bombay Nest Realities • Worli Sea Face, South Mumbai<br>
    This automated test was initiated by Root Admin (Anil Patil).
  </div>
</div>
  `.trim();

  return await sendGmailMessage({
    to: SENDER_EMAIL,
    subject,
    bodyText,
    bodyHtml
  });
}

module.exports = {
  SENDER_EMAIL,
  GMAIL_SEND_SCOPE,
  loadGmailConfig,
  saveGmailConfig,
  getAuthUrl,
  exchangeCodeForTokens,
  getValidAccessToken,
  sendGmailMessage,
  sendTestVerificationEmail
};
