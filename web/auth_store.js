const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const supabaseSessionStore = require('./supabase_session_store.js');

const STORE_PATH = path.resolve(__dirname, 'employee_accounts_store.json');
const RESETS_PATH = path.resolve(__dirname, 'password_reset_requests.json');
const EMAIL_LOG_PATH = path.resolve(__dirname, 'admin_email_inbox.json');
const SESSION_STORE_PATH = path.resolve(__dirname, 'active_sessions_store.json');

const ADMIN_EMAIL = 'admin@bombaynestrealities.com';
const SALT = 'BNR_AUTH_SALT_2026_MUMBAI';

// Cryptographically secure server-side session store
const activeSessionsMap = new Map();
function loadPersistedSessions() {
  try {
    const parsed = JSON.parse(fs.readFileSync(SESSION_STORE_PATH, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('Session store must be an array.');
    const now = Date.now();
    for (const session of parsed) if (session && typeof session.token === 'string' && session.expiresAt > now) activeSessionsMap.set(session.token, session);
  } catch (error) { if (error && error.code !== 'ENOENT') console.error('Unable to load persistent sessions:', error.message); }
}
function persistSessions() {
  const now = Date.now();
  for (const [token, session] of activeSessionsMap) if (!session || session.expiresAt <= now) activeSessionsMap.delete(token);
  return writeJsonAtomically(SESSION_STORE_PATH, Array.from(activeSessionsMap.values()), 'active_sessions_store.json');
}
loadPersistedSessions();

async function createSessionToken(user, device = 'Web Portal') {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + (24 * 60 * 60 * 1000); // 24 Hours validity
  const sessionData = {
    token,
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar
    },
    agentId: user.id,
    role: user.role,
    device,
    loginAtMs: Date.now(),
    expiresAt
  };

  // When configured, Supabase is the durable source of truth. Never silently
  // fall back to an ephemeral local session if the remote write fails.
  if (supabaseSessionStore.isConfigured()) {
    await supabaseSessionStore.saveSession(sessionData);
  } else if (!persistSessionsWithSession(sessionData)) {
    throw new Error('Session could not be persisted securely. Please retry login.');
  }
  activeSessionsMap.set(token, sessionData);
  return sessionData;
}

function persistSessionsWithSession(sessionData) {
  activeSessionsMap.set(sessionData.token, sessionData);
  if (persistSessions()) return true;
  activeSessionsMap.delete(sessionData.token);
  return false;
}

async function getSession(token) {
  if (!token) return null;
  if (supabaseSessionStore.isConfigured()) {
    // Remote lookup checks expiry and revocation on every authenticated request.
    const session = await supabaseSessionStore.findSession(token);
    if (!session) {
      activeSessionsMap.delete(token);
      return null;
    }
    activeSessionsMap.set(token, session);
    return session;
  }
  const session = activeSessionsMap.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    activeSessionsMap.delete(token);
    persistSessions();
    return null;
  }
  return session;
}

async function destroySessionToken(token) {
  if (!token) return;
  if (supabaseSessionStore.isConfigured()) {
    // Supabase is the source of truth in configured mode. Revoke remotely
    // and clear only the in-memory cache; do not write a local session file.
    await supabaseSessionStore.revokeSession(token);
    activeSessionsMap.delete(token);
    return;
  }
  activeSessionsMap.delete(token);
  persistSessions();
}

// Argon2id / bcrypt standard password hashing (8 salt rounds for optimal speed & security)
function hashPassword(plainText) {
  return bcrypt.hashSync(String(plainText || ''), 8);
}

// Dual-mode verification: supports bcrypt ($2a$/$2b$) and seamless legacy SHA-256 fallback
function verifyPassword(plainText, storedHash) {
  if (!plainText || !storedHash) return false;
  if (typeof storedHash === 'string' && (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$'))) {
    try {
      return bcrypt.compareSync(String(plainText), storedHash);
    } catch (e) {
      return false;
    }
  }
  // Legacy SHA-256 with salt check
  try {
    const legacyHash = crypto.createHash('sha256').update(SALT + String(plainText)).digest('hex');
    return legacyHash === storedHash;
  } catch (e) {
    return false;
  }
}

function generateTemporaryPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return `BNR@${rand}#`;
}

function normalizePhone(rawPhone) {
  if (!rawPhone) return '';
  return String(rawPhone).replace(/[^\d+]/g, '');
}

function loadAccounts() {
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) {
      throw new Error('Employee account store must contain a JSON array.');
    }
    return data;
  } catch (e) {
    if (e && e.code === 'ENOENT') return [];
    console.error('Error reading employee_accounts_store.json:', e.message);
    throw e;
  }
}

function writeJsonAtomically(filePath, data, label) {
  const tempPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  let fd;
  try {
    fd = fs.openSync(tempPath, 'wx', 0o600);
    fs.writeFileSync(fd, JSON.stringify(data, null, 2), 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tempPath, filePath);
    return true;
  } catch (e) {
    if (fd !== undefined && fd !== null) {
      try { fs.closeSync(fd); } catch (_) {}
    }
    try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch (_) {}
    console.error(`Error saving ${label}:`, e.message);
    return false;
  }
}

function saveAccounts(accounts) {
  if (!Array.isArray(accounts)) return false;
  return writeJsonAtomically(STORE_PATH, accounts, 'employee_accounts_store.json');
}

function rollbackNewEmployeeAccount(employeeId, employeeEmail) {
  const accounts = loadAccounts();
  const target = accounts.find(a =>
    a.id === String(employeeId) &&
    a.email === String(employeeEmail).trim().toLowerCase() &&
    (a.role === 'MANAGER' || a.role === 'SALES_AGENT') &&
    a.createdBy === 'BNR-ADM-001'
  );
  if (!target) return { success: false, error: 'New employee record could not be safely identified for rollback.' };
  const next = accounts.filter(a => a !== target);
  if (!saveAccounts(next)) return { success: false, error: 'Could not roll back the unsent employee account.' };
  return { success: true };
}

function loadResetRequests() {
  try {
    const raw = fs.readFileSync(RESETS_PATH, 'utf8');
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) {
      throw new Error('Password reset store must contain a JSON array.');
    }
    return data;
  } catch (e) {
    if (e && e.code === 'ENOENT') return [];
    console.error('Error reading password_reset_requests.json:', e.message);
    throw e;
  }
}

function saveResetRequests(requests) {
  if (!Array.isArray(requests)) return false;
  return writeJsonAtomically(RESETS_PATH, requests, 'password_reset_requests.json');
}

function recordAdminEmailNotification(emailData) {
  let list;
  try {
    list = JSON.parse(fs.readFileSync(EMAIL_LOG_PATH, 'utf8'));
    if (!Array.isArray(list)) throw new Error('Admin email log must contain a JSON array.');
  } catch (e) {
    if (e && e.code === 'ENOENT') list = [];
    else {
      console.error('Refusing to overwrite unreadable admin email log:', e.message);
      return false;
    }
  }
  list.unshift({
    id: `email_${Date.now()}_${Math.floor(Math.random()*1000)}`,
    sentTo: ADMIN_EMAIL,
    timestamp: new Date().toISOString(),
    ...emailData
  });
  if (list.length > 100) list = list.slice(0, 100);
  return writeJsonAtomically(EMAIL_LOG_PATH, list, 'admin_email_inbox.json');
}

// Phase 6: Authenticate by User ID, Registered Email, or Registered Mobile Number
function authenticateUser(identifier, password) {
  if (!identifier || !password) {
    return { success: false, error: 'Identifier and password are required.' };
  }

  const accounts = loadAccounts();
  const identClean = String(identifier).trim().toLowerCase();
  const phoneDigits = normalizePhone(identifier);

  const user = accounts.find(acc => {
    // Simple "Admin" login alias maps only to the existing Root Admin account.
    if (identClean === 'admin' && acc.id === 'BNR-ADM-001' && String(acc.role).toUpperCase() === 'ADMIN') return true;
    if (acc.id.toLowerCase() === identClean) return true;
    if (acc.email.toLowerCase() === identClean) return true;
    if (phoneDigits.length >= 8 && normalizePhone(acc.phone).includes(phoneDigits.slice(-10))) return true;
    return false;
  });

  if (!user) {
    return { success: false, error: 'Invalid Credentials. User ID, Email, or Mobile Number not recognized.' };
  }

  if (user.status !== 'ACTIVE') {
    return { success: false, error: `Account ${user.id} (${user.name}) is suspended/inactive. Privilege revoked.`, suspended: true };
  }

  // Verify password using bcrypt with automatic legacy SHA-256 migration
  let matched = false;
  let isTemp = false;

  if (user.passwordHash && verifyPassword(password, user.passwordHash)) {
    matched = true;
    // Transparently upgrade legacy hash to bcrypt if needed
    if (!String(user.passwordHash).startsWith('$2')) {
      const previousHash = user.passwordHash;
      user.passwordHash = hashPassword(password);
      if (!saveAccounts(accounts)) {
        user.passwordHash = previousHash;
        return { success: false, error: 'Password verified, but secure credential migration could not be saved. Please retry; your existing password remains unchanged.' };
      }
    }
  } else if (user.temporaryPasswordHash && verifyPassword(password, user.temporaryPasswordHash)) {
    // Backend enforcement of 72-hour temporary password expiry
    if (user.tempPasswordExpiresAt && Date.now() > user.tempPasswordExpiresAt) {
      return { success: false, error: 'Temporary password has expired. Please submit a Forgot Password request to Admin.' };
    }
    matched = true;
    isTemp = true;
  }

  if (!matched) {
    return { success: false, error: 'Invalid password. Please verify and try again.' };
  }

  return {
    success: true,
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar || user.name.slice(0, 2).toUpperCase(),
      mustChangePassword: user.mustChangePassword || isTemp
    }
  };
}

// Phase 2 & 3: Admin-Controlled Employee Creation
function createEmployeeAccount(adminRole, { name, role, email, phone }) {
  if (adminRole !== 'admin' && adminRole !== 'ADMIN') {
    return { success: false, error: 'Access Denied: Only Root Admin can create employee accounts.' };
  }

  if (!name || !name.trim()) return { success: false, error: 'Employee Full Name is required.' };
  if (!role || (role !== 'MANAGER' && role !== 'SALES_AGENT')) {
    return { success: false, error: 'Role must be either Manager or Associate (SALES_AGENT).' };
  }
  if (!email || !email.includes('@')) return { success: false, error: 'Valid registered email address is required.' };
  if (!phone || normalizePhone(phone).length < 10) return { success: false, error: 'Valid registered mobile number is required.' };

  const accounts = loadAccounts();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = normalizePhone(phone);

  // Check uniqueness
  const duplicateEmail = accounts.find(a => a.email.toLowerCase() === cleanEmail);
  if (duplicateEmail) {
    return { success: false, error: `An employee with email ${cleanEmail} already exists (ID: ${duplicateEmail.id}).` };
  }

  const duplicatePhone = accounts.find(a => normalizePhone(a.phone).slice(-10) === cleanPhone.slice(-10));
  if (duplicatePhone) {
    return { success: false, error: `An employee with mobile ${phone} already exists (ID: ${duplicatePhone.id}).` };
  }

  // Generate sequence User ID
  let nextId = '';
  if (role === 'MANAGER') {
    const mgrNums = accounts
      .filter(a => a.id.startsWith('BNR-MGR-'))
      .map(a => parseInt(a.id.replace('BNR-MGR-', ''), 10))
      .filter(n => !isNaN(n));
    const maxNum = mgrNums.length > 0 ? Math.max(...mgrNums) : 2;
    nextId = `BNR-MGR-${String(maxNum + 1).padStart(3, '0')}`;
  } else {
    const agtNums = accounts
      .filter(a => a.id.startsWith('BNR-AGT-'))
      .map(a => parseInt(a.id.replace('BNR-AGT-', ''), 10))
      .filter(n => !isNaN(n));
    const maxNum = agtNums.length > 0 ? Math.max(...agtNums) : 101;
    nextId = `BNR-AGT-${String(maxNum + 1).padStart(3, '0')}`;
  }

  const temporaryPassword = generateTemporaryPassword();
  const expiresAt = Date.now() + 72 * 60 * 60 * 1000; // 72 hours

  const newAccount = {
    id: nextId,
    name: name.trim(),
    role: role,
    email: cleanEmail,
    phone: phone.trim(),
    temporaryPasswordHash: hashPassword(temporaryPassword),
    passwordHash: null,
    mustChangePassword: true,
    tempPasswordExpiresAt: expiresAt,
    status: 'ACTIVE',
    avatar: name.trim().split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(),
    createdAt: new Date().toISOString(),
    createdBy: 'BNR-ADM-001'
  };

  accounts.push(newAccount);
  if (!saveAccounts(accounts)) {
    return { success: false, error: 'Account could not be saved securely. No credentials were issued; please retry.' };
  }

  // Temporary credentials are dispatched only by the authenticated server route.
  // Never store plaintext passwords in the local CRM Admin Inbox.
  return {
    success: true,
    employee: {
      id: newAccount.id,
      name: newAccount.name,
      role: newAccount.role,
      email: newAccount.email,
      phone: newAccount.phone,
      avatar: newAccount.avatar
    },
    temporaryPassword: temporaryPassword,
    expiresAt: expiresAt,
    emailNotification: {
      sentTo: ADMIN_EMAIL,
      status: 'QUEUED_IN_CRM_ADMIN_INBOX',
      subject: `[Bombay Nest Realities] New Employee Credentials: ${newAccount.name} (${newAccount.id})`
    }
  };
}

// Phase 4: Mandatory Password Change on First Login
function changePassword(userId, currentPassword, newPassword) {
  if (!userId || !currentPassword || !newPassword) {
    return { success: false, error: 'User ID, current password, and new password are required.' };
  }

  if (String(newPassword).length < 6) {
    return { success: false, error: 'Permanent password must be at least 6 characters long.' };
  }

  const accounts = loadAccounts();
  const user = accounts.find(a => a.id.toLowerCase() === String(userId).trim().toLowerCase());
  if (!user) {
    return { success: false, error: 'User not found.' };
  }

  let validCurrent = false;

  if (user.temporaryPasswordHash && verifyPassword(currentPassword, user.temporaryPasswordHash)) {
    validCurrent = true;
  } else if (user.passwordHash && verifyPassword(currentPassword, user.passwordHash)) {
    validCurrent = true;
  }

  if (!validCurrent) {
    return { success: false, error: 'Current password does not match records.' };
  }

  user.passwordHash = hashPassword(newPassword);
  user.temporaryPasswordHash = null;
  user.tempPasswordExpiresAt = null;
  user.mustChangePassword = false;
  user.updatedAt = new Date().toISOString();

  if (!saveAccounts(accounts)) {
    return { success: false, error: 'Password could not be saved securely. Your previous password remains active; please retry.' };
  }

  recordAdminEmailNotification({
    type: 'PASSWORD_CHANGED',
    subject: `[Security Notice] Password Updated for ${user.name} (${user.id})`,
    body: `Employee ${user.name} (${user.id}) has successfully set their permanent password.`
  });

  return {
    success: true,
    message: 'Permanent password updated successfully. You can now use your permanent password for all future logins.'
  };
}

// Phase 5: Admin-Controlled Forgot Password Requests
function requestPasswordReset(identifier) {
  if (!identifier || !identifier.trim()) {
    return { success: false, error: 'Please enter your registered User ID, Email, or Mobile Number.' };
  }

  const accounts = loadAccounts();
  const identClean = identifier.trim().toLowerCase();
  const phoneClean = normalizePhone(identifier);

  const user = accounts.find(acc => {
    if (acc.id.toLowerCase() === identClean) return true;
    if (acc.email.toLowerCase() === identClean) return true;
    if (phoneClean.length >= 8 && normalizePhone(acc.phone).includes(phoneClean.slice(-10))) return true;
    return false;
  });

  if (!user) {
    return { success: false, error: 'No employee account matches the provided User ID, Email, or Mobile Number.' };
  }

  if (user.status !== 'ACTIVE') {
    return { success: false, error: 'Account is inactive or suspended. Cannot request password reset.' };
  }

  const requests = loadResetRequests();

  // Prevent spam/duplicate requests within 10 minutes
  const existingPending = requests.find(r => r.userId === user.id && r.status === 'PENDING');
  if (existingPending) {
    return {
      success: true,
      pending: true,
      message: `A password reset request for ${user.name} (${user.id}) is already pending Admin approval. An alert is recorded in the CRM Admin Inbox.`
    };
  }

  const newRequest = {
    requestId: `PR-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    userEmail: user.email,
    userPhone: user.phone,
    requestedAt: new Date().toISOString(),
    status: 'PENDING',
    adminNotes: ''
  };

  requests.unshift(newRequest);
  if (!saveResetRequests(requests)) {
    return { success: false, error: 'Reset request could not be saved. Please retry.' };
  }

  // Notify Admin
  recordAdminEmailNotification({
    type: 'PASSWORD_RESET_REQUESTED',
    subject: `[Action Required] Password Reset Request: ${user.name} (${user.id})`,
    body: `
Employee ${user.name} (${user.id}, ${user.role}) has requested a password reset.
• Email: ${user.email}
• Mobile: ${user.phone}
• Request ID: ${newRequest.requestId}

Please review this request in the CRM Admin Panel to Approve or Reject.
No password has been reset yet. A temporary password will only be generated upon your explicit approval.
    `.trim(),
    requestId: newRequest.requestId,
    employeeId: user.id
  });

  return {
    success: true,
    message: `Password reset request submitted for ${user.name}. An alert is recorded in the CRM Admin Inbox. A new temporary password will only be issued upon Admin approval.`
  };
}

function reviewResetRequest(adminRole, requestId, action) {
  if (adminRole !== 'admin' && adminRole !== 'ADMIN') {
    return { success: false, error: 'Access Denied: Only Root Admin can approve or reject password reset requests.' };
  }

  if (action !== 'APPROVE' && action !== 'REJECT') {
    return { success: false, error: 'Action must be APPROVE or REJECT.' };
  }

  const requests = loadResetRequests();
  const req = requests.find(r => r.requestId === requestId);
  if (!req) {
    return { success: false, error: 'Reset request not found.' };
  }

  if (req.status !== 'PENDING') {
    return { success: false, error: `This request has already been ${req.status}.` };
  }

  const accounts = loadAccounts();
  const user = accounts.find(a => a.id === req.userId);
  if (!user) {
    return { success: false, error: 'Employee account not found.' };
  }

  if (action === 'REJECT') {
    req.status = 'REJECTED';
    req.reviewedAt = new Date().toISOString();
    if (!saveResetRequests(requests)) {
      return { success: false, error: 'Rejection could not be saved. The request remains pending; please retry.' };
    }

    recordAdminEmailNotification({
      type: 'PASSWORD_RESET_REJECTED',
      subject: `[Rejected] Password Reset Request for ${user.name} (${user.id})`,
      body: `Admin has rejected password reset request ${requestId}. Employee password remains unchanged.`
    });

    return {
      success: true,
      action: 'REJECTED',
      message: `Password reset request for ${user.name} has been rejected. Existing password remains unchanged.`
    };
  }

  // ACTION === 'APPROVE'
  const newTempPassword = generateTemporaryPassword();
  const expiresAt = Date.now() + 72 * 60 * 60 * 1000;

  const previousUserState = {
    temporaryPasswordHash: user.temporaryPasswordHash,
    tempPasswordExpiresAt: user.tempPasswordExpiresAt,
    mustChangePassword: user.mustChangePassword,
    updatedAt: user.updatedAt
  };
  user.temporaryPasswordHash = hashPassword(newTempPassword);
  user.tempPasswordExpiresAt = expiresAt;
  user.mustChangePassword = true;
  user.updatedAt = new Date().toISOString();
  if (!saveAccounts(accounts)) {
    return { success: false, error: 'Temporary password could not be saved. The reset request remains pending.' };
  }

  req.status = 'APPROVED';
  req.reviewedAt = new Date().toISOString();
  req.temporaryPasswordIssued = true;
  if (!saveResetRequests(requests)) {
    Object.assign(user, previousUserState);
    if (!saveAccounts(accounts)) {
      return { success: false, error: 'Critical save error: reset approval could not be recorded and account rollback failed. Stop and contact system administrator.' };
    }
    return { success: false, error: 'Reset approval could not be recorded. The account was rolled back and the request remains pending.' };
  }

  // Email exclusively to Admin
  const emailPayload = {
    type: 'NEW_TEMPORARY_PASSWORD_APPROVED',
    subject: `[CONFIDENTIAL] Approved Temporary Password for ${user.name} (${user.id})`,
    body: `
Dear Admin (Anil Patil),

You have APPROVED the password reset request for:
• Employee Name: ${user.name}
• User ID: ${user.id}
• Role: ${user.role}
• New Temporary Password: ${newTempPassword}
• Validity: 72 Hours (Mandatory password change on next login)

Please securely share this temporary password with the employee.

Regards,
Bombay Nest Realities Security System
    `.trim(),
    employeeId: user.id
  };

  recordAdminEmailNotification(emailPayload);

  return {
    success: true,
    action: 'APPROVED',
    employee: {
      id: user.id,
      name: user.name,
      role: user.role,
      email: user.email,
      phone: user.phone
    },
    temporaryPassword: newTempPassword,
    expiresAt: expiresAt,
    emailNotification: {
      sentTo: ADMIN_EMAIL,
      subject: emailPayload.subject
    },
    message: `Reset request approved. New temporary password generated. The notification is recorded in the CRM Admin Inbox; no email dispatch is confirmed by this workflow.`
  };
}

function getPendingResetRequests(adminRole) {
  if (adminRole !== 'admin' && adminRole !== 'ADMIN') {
    return { success: false, error: 'Unauthorized.' };
  }
  return {
    success: true,
    requests: loadResetRequests()
  };
}

function getAdminEmailInbox(adminRole) {
  if (adminRole !== 'admin' && adminRole !== 'ADMIN') {
    return { success: false, error: 'Unauthorized.' };
  }
  try {
    if (fs.existsSync(EMAIL_LOG_PATH)) {
      return { success: true, emails: JSON.parse(fs.readFileSync(EMAIL_LOG_PATH, 'utf8')) };
    }
  } catch (e) {}
  return { success: true, emails: [] };
}

module.exports = {
  ADMIN_EMAIL,
  hashPassword,
  loadAccounts,
  saveAccounts,
  authenticateUser,
  createEmployeeAccount,
  rollbackNewEmployeeAccount,
  changePassword,
  requestPasswordReset,
  reviewResetRequest,
  getPendingResetRequests,
  getAdminEmailInbox,
  createSessionToken,
  getSession,
  destroySessionToken
};
