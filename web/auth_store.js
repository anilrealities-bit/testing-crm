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
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

function buildEmployeeLoginAlias(name, accounts) {
  const parts = String(name || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const first = (parts[0] || '').replace(/[^a-z0-9]/g, '');
  if (!first) return '';
  const sameFirst = accounts.filter(a => String(a.name || '').trim().toLowerCase().split(/\s+/)[0] === parts[0]);
  if (sameFirst.length <= 1) return first;
  const surnameInitial = ((parts[1] || 'x').replace(/[^a-z0-9]/g, '')[0] || 'x');
  const base = first + surnameInitial;
  const sameInitial = sameFirst.filter(a => {
    const surname = String(a.name || '').trim().toLowerCase().split(/\s+/)[1] || 'x';
    return ((surname.replace(/[^a-z0-9]/g, '')[0] || 'x') === surnameInitial);
  });
  if (sameInitial.length <= 1) return base;
  const ordered = sameInitial.slice().sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));
  const index = ordered.findIndex(a => String(a.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase());
  return base + (index > 0 ? String(index + 1) : '');
}

function refreshEmployeeLoginAliases(accounts) {
  const groups = new Map();
  accounts.forEach(account => {
    const first = String(account.name || '').trim().toLowerCase().split(/\s+/)[0] || '';
    if (!groups.has(first)) groups.set(first, []);
    groups.get(first).push(account);
  });
  for (const [first, group] of groups) {
    const cleanFirst = first.replace(/[^a-z0-9]/g, '');
    if (group.length === 1) {
      group[0].loginName = cleanFirst;
      continue;
    }
    const used = new Set();
    group.slice().sort((a, b) => String(a.id || '').localeCompare(String(b.id || ''))).forEach(account => {
      const surname = String(account.name || '').trim().split(/\s+/)[1] || 'x';
      const initial = (surname.replace(/[^a-z0-9]/gi, '')[0] || 'x').toLowerCase();
      const base = cleanFirst + initial;
      let alias = base;
      let suffix = 2;
      while (used.has(alias)) alias = base + suffix++;
      used.add(alias);
      account.loginName = alias;
    });
  }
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
    (a.createdBy === 'BNR-ADM-001' || a.createdBy === 'SELF_REGISTRATION')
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
    if (String(acc.loginName || '').toLowerCase() === identClean) return true;
    if (buildEmployeeLoginAlias(acc.name, accounts).toLowerCase() === identClean) return true;
    if (phoneDigits.length >= 8 && normalizePhone(acc.phone).includes(phoneDigits.slice(-10))) return true;
    const firstName = String(acc.name || '').trim().split(/\s+/)[0].toLowerCase();
    if (firstName === identClean && accounts.filter(a => String(a.name || '').trim().split(/\s+/)[0].toLowerCase() === identClean).length === 1) return true;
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
    // A valid permanent password is never subject to temporary-password expiry.
    // Finalize any stale first-login state so an old temporary credential cannot
    // keep forcing password-change prompts on every subsequent sign-in.
    const previousCredentialState = {
      passwordHash: user.passwordHash,
      temporaryPasswordHash: user.temporaryPasswordHash,
      tempPasswordExpiresAt: user.tempPasswordExpiresAt,
      mustChangePassword: user.mustChangePassword,
      updatedAt: user.updatedAt
    };
    if (!String(user.passwordHash).startsWith('$2')) {
      user.passwordHash = hashPassword(password);
    }
    const staleFirstLoginState = user.mustChangePassword ||
      Boolean(user.temporaryPasswordHash) ||
      Boolean(user.tempPasswordExpiresAt);
    if (staleFirstLoginState) {
      user.temporaryPasswordHash = null;
      user.tempPasswordExpiresAt = null;
      user.mustChangePassword = false;
      user.updatedAt = new Date().toISOString();
    }
    if ((staleFirstLoginState || user.passwordHash !== previousCredentialState.passwordHash) && !saveAccounts(accounts)) {
      Object.assign(user, previousCredentialState);
      return { success: false, error: 'Password verified, but the permanent credential state could not be saved. Please retry; your existing password remains unchanged.' };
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
function createEmployeeAccount(adminRole, { name, role, email, phone }, selfRegistration = false) {
  if (!selfRegistration && adminRole !== 'admin' && adminRole !== 'ADMIN') {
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

  const loginName = buildEmployeeLoginAlias(name, accounts);
  const temporaryPassword = generateTemporaryPassword();
  const expiresAt = Date.now() + 72 * 60 * 60 * 1000; // 72 hours

  const newAccount = {
    id: nextId,
    name: name.trim(),
    loginName,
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
    createdBy: selfRegistration ? 'SELF_REGISTRATION' : 'BNR-ADM-001'
  };

  accounts.push(newAccount);
  refreshEmployeeLoginAliases(accounts);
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
      loginName: newAccount.loginName,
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

// Phase 5: Admin-mailbox OTP password reset (no manual approval queue).
const passwordResetOtps = new Map();

function issuePasswordResetOtp(identifier) {
  if (!identifier || !String(identifier).trim()) return { success: false, error: 'Enter your registered User ID, email, or mobile number.' };
  const accounts = loadAccounts();
  const clean = String(identifier).trim().toLowerCase();
  const digits = normalizePhone(identifier);
  const user = accounts.find(acc =>
    String(acc.id || '').toLowerCase() === clean ||
    String(acc.email || '').toLowerCase() === clean ||
    (digits.length >= 8 && normalizePhone(acc.phone).includes(digits.slice(-10)))
  );
  if (!user || user.status !== 'ACTIVE') {
    return { success: false, error: 'No active account matches those details. Check your User ID, email, or mobile number.' };
  }
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const key = user.id;
  passwordResetOtps.set(key, {
    otpHash: crypto.createHash('sha256').update(otp).digest('hex'),
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0,
    issuedAt: Date.now()
  });
  return {
    success: true,
    user: { id: user.id, name: user.name, role: user.role },
    otp,
    message: 'A 6-digit verification code has been sent to the Admin mailbox.'
  };
}

function cancelPasswordResetOtp(userId) {
  if (userId) passwordResetOtps.delete(String(userId));
}

function verifyPasswordResetOtp(identifier, otp, newPassword) {
  if (!identifier || !otp || !newPassword) return { success: false, error: 'User ID, 6-digit OTP, and new password are required.' };
  if (!/^\d{6}$/.test(String(otp))) return { success: false, error: 'Enter the 6-digit OTP from the Admin mailbox.' };
  if (String(newPassword).length < 8) return { success: false, error: 'New password must be at least 8 characters long.' };

  const accounts = loadAccounts();
  const clean = String(identifier).trim().toLowerCase();
  const digits = normalizePhone(identifier);
  const user = accounts.find(acc =>
    String(acc.id || '').toLowerCase() === clean ||
    String(acc.email || '').toLowerCase() === clean ||
    (digits.length >= 8 && normalizePhone(acc.phone).includes(digits.slice(-10)))
  );
  if (!user || user.status !== 'ACTIVE') return { success: false, error: 'Account could not be verified.' };

  const record = passwordResetOtps.get(user.id);
  if (!record) return { success: false, error: 'No active OTP found. Request a new code.' };
  if (Date.now() > record.expiresAt) {
    passwordResetOtps.delete(user.id);
    return { success: false, error: 'OTP expired. Request a new code.' };
  }
  record.attempts += 1;
  if (record.attempts > 5) {
    passwordResetOtps.delete(user.id);
    return { success: false, error: 'Too many incorrect attempts. Request a new OTP.' };
  }
  const suppliedHash = crypto.createHash('sha256').update(String(otp)).digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(record.otpHash, 'hex'), Buffer.from(suppliedHash, 'hex'))) {
    return { success: false, error: 'Incorrect OTP. Please check the Admin mailbox and try again.' };
  }

  const previous = {
    passwordHash: user.passwordHash,
    temporaryPasswordHash: user.temporaryPasswordHash,
    tempPasswordExpiresAt: user.tempPasswordExpiresAt,
    mustChangePassword: user.mustChangePassword,
    updatedAt: user.updatedAt
  };
  user.passwordHash = hashPassword(newPassword);
  user.temporaryPasswordHash = null;
  user.tempPasswordExpiresAt = null;
  user.mustChangePassword = false;
  user.updatedAt = new Date().toISOString();
  if (!saveAccounts(accounts)) {
    Object.assign(user, previous);
    passwordResetOtps.delete(user.id);
    return { success: false, error: 'Password could not be saved securely. Please request a new OTP and retry.' };
  }
  passwordResetOtps.delete(user.id);
  recordAdminEmailNotification({
    type: 'PASSWORD_RESET_COMPLETED',
    subject: `[Security Notice] Password Reset Completed for ${user.name} (${user.id})`,
    body: `Password reset was completed for ${user.name} (${user.id}). No password or OTP is stored in this notification.`,
    employeeId: user.id
  });
  return { success: true, message: 'Password reset successful. You can now sign in with your new password.' };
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

// Backward-compatible guards for legacy Admin reset panel/API routes.
// The active reset workflow is OTP-only; legacy approval actions are disabled.
function requestPasswordReset() {
  return { success: false, error: 'Password reset now uses the Admin-mailbox OTP flow.' };
}
function reviewResetRequest() {
  return { success: false, error: 'Legacy approval reset is disabled. Use the OTP reset flow.' };
}
function getPendingResetRequests(adminRole) {
  if (adminRole !== 'admin' && adminRole !== 'ADMIN') return { success: false, error: 'Unauthorized.' };
  return { success: true, requests: [] };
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

// Durable Supabase-backed employee authentication. JSON stores remain a compatibility
// fallback only when the Supabase service configuration is absent (e.g. local tests).
const supabaseEmployeeStore = require('./supabase_employee_store.js');

async function authenticateUserDurable(identifier, password) {
  if (!supabaseEmployeeStore.isConfigured()) return authenticateUser(identifier, password);
  if (!identifier || !password) return { success: false, error: 'Identifier and password are required.' };
  let user = await supabaseEmployeeStore.findAccount(identifier);
  if (!user) {
    const cleanIdentifier = String(identifier).trim().toLowerCase();
    const employees = await supabaseEmployeeStore.listEmployees();
    const firstNameMatches = employees.filter(a => String(a.name || '').trim().split(/\s+/)[0].toLowerCase() === cleanIdentifier);
    const aliasMatches = employees.filter(a => {
      const parts = String(a.name || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
      const first = (parts[0] || '').replace(/[^a-z0-9]/g, '');
      if (!first) return false;
      if (firstNameMatches.length === 1) return first === cleanIdentifier;
      const initial = ((parts[1] || 'x').replace(/[^a-z0-9]/g, '')[0] || 'x');
      const sameInitialCount = employees.filter(other => {
        const op = String(other.name || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
        return op[0] === parts[0] && (((op[1] || 'x').replace(/[^a-z0-9]/g, '')[0] || 'x') === initial);
      }).length;
      const base = first + initial;
      const ordered = employees.filter(other => {
        const op = String(other.name || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
        return op[0] === parts[0] && (((op[1] || 'x').replace(/[^a-z0-9]/g, '')[0] || 'x') === initial);
      });
      const index = ordered.findIndex(other => other.id === a.id);
      return cleanIdentifier === (sameInitialCount > 1 ? base + (index ? String(index + 1) : '') : base);
    });
    const match = aliasMatches[0];
    if (match) user = await supabaseEmployeeStore.findAccount(match.id);
  }
  if (!user || user.status !== 'ACTIVE') {
    return { success: false, error: user ? 'Account is inactive.' : 'Invalid Credentials. User ID, Email, or Mobile Number not recognized.', suspended: Boolean(user) };
  }

  let matched = false;
  let isTemp = false;
  const previous = {
    passwordHash: user.passwordHash,
    temporaryPasswordHash: user.temporaryPasswordHash,
    mustChangePassword: user.mustChangePassword,
    tempPasswordExpiresAt: user.tempPasswordExpiresAt
  };

  if (user.passwordHash && verifyPassword(password, user.passwordHash)) {
    matched = true;
    const nextPasswordHash = String(user.passwordHash).startsWith('$2') ? user.passwordHash : hashPassword(password);
    const staleFirstLogin = user.mustChangePassword || Boolean(user.temporaryPasswordHash) || Boolean(user.tempPasswordExpiresAt);
    if (staleFirstLogin || nextPasswordHash !== user.passwordHash) {
      await supabaseEmployeeStore.updateCredentials(user.id, {
        passwordHash: nextPasswordHash,
        temporaryPasswordHash: null,
        mustChangePassword: false,
        tempPasswordExpiresAt: null
      });
      user.mustChangePassword = false;
    }
  } else if (user.temporaryPasswordHash && verifyPassword(password, user.temporaryPasswordHash)) {
    const tempExpiryMs = /^\d+$/.test(String(user.tempPasswordExpiresAt || '')) ? Number(user.tempPasswordExpiresAt) : Date.parse(user.tempPasswordExpiresAt || '');
    if (user.tempPasswordExpiresAt && Number.isFinite(tempExpiryMs) && Date.now() > tempExpiryMs) {
      return { success: false, error: 'Temporary password has expired. Please submit a Forgot Password request to Admin.' };
    }
    matched = true;
    isTemp = true;
  }

  if (!matched) return { success: false, error: 'Invalid password. Please verify and try again.' };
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

async function createEmployeeAccountDurable(adminRole, { name, role, email, phone }, selfRegistration = false) {
  if (!supabaseEmployeeStore.isConfigured()) return createEmployeeAccount(adminRole, { name, role, email, phone }, selfRegistration);
  if (!selfRegistration && adminRole !== 'admin' && adminRole !== 'ADMIN') return { success: false, error: 'Access Denied: Only Root Admin can create employee accounts.' };
  if (!name || !name.trim()) return { success: false, error: 'Employee Full Name is required.' };
  if (!['MANAGER', 'SALES_AGENT'].includes(role)) return { success: false, error: 'Role must be either Manager or Associate (SALES_AGENT).' };
  if (!email || !email.includes('@')) return { success: false, error: 'Valid registered email address is required.' };
  if (!phone || normalizePhone(phone).length < 10) return { success: false, error: 'Valid registered mobile number is required.' };

  const employees = await supabaseEmployeeStore.listEmployees();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = normalizePhone(phone);
  const duplicateEmail = employees.find(a => String(a.email || '').toLowerCase() === cleanEmail);
  if (duplicateEmail) return { success: false, error: `An employee with email ${cleanEmail} already exists (ID: ${duplicateEmail.id}).` };
  const duplicatePhone = employees.find(a => normalizePhone(a.phone).slice(-10) === cleanPhone.slice(-10));
  if (duplicatePhone) return { success: false, error: `An employee with mobile ${phone} already exists (ID: ${duplicatePhone.id}).` };

  const prefix = role === 'MANAGER' ? 'BNR-MGR-' : 'BNR-AGT-';
  const numbers = employees.filter(a => String(a.id || '').startsWith(prefix))
    .map(a => parseInt(String(a.id).slice(prefix.length), 10)).filter(Number.isFinite);
  const nextId = prefix + String(Math.max(role === 'MANAGER' ? 2 : 101, ...numbers) + 1).padStart(3, '0');
  const loginName = buildEmployeeLoginAlias(name, employees);
  const temporaryPassword = generateTemporaryPassword();
  const expiresAt = Date.now() + 72 * 60 * 60 * 1000;
  const createdAt = new Date().toISOString();
  const employee = {
    id: nextId, name: name.trim(), loginName, role, email: cleanEmail, phone: phone.trim(),
    status: 'ACTIVE', avatar: name.trim().split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(),
    createdAt, createdBy: selfRegistration ? 'SELF_REGISTRATION' : 'BNR-ADM-001'
  };
  await supabaseEmployeeStore.createEmployee(employee, {
    passwordHash: null,
    temporaryPasswordHash: hashPassword(temporaryPassword),
    mustChangePassword: true,
    tempPasswordExpiresAt: String(expiresAt)
  });
  return {
    success: true,
    employee: { id: employee.id, name: employee.name, loginName: buildEmployeeLoginAlias(employee.name, employees.concat(employee)), role: employee.role, email: employee.email, phone: employee.phone, avatar: employee.avatar },
    temporaryPassword,
    expiresAt,
    emailNotification: {
      sentTo: ADMIN_EMAIL,
      status: 'QUEUED_IN_CRM_ADMIN_INBOX',
      subject: `[Bombay Nest Realities] New Employee Credentials: ${employee.name} (${employee.id})`
    }
  };
}

async function rollbackNewEmployeeAccountDurable(employeeId, employeeEmail) {
  if (!supabaseEmployeeStore.isConfigured()) return rollbackNewEmployeeAccount(employeeId, employeeEmail);
  const success = await supabaseEmployeeStore.rollbackEmployee(employeeId, employeeEmail);
  return success ? { success: true } : { success: false, error: 'New employee record could not be safely identified for rollback.' };
}

async function changePasswordDurable(userId, currentPassword, newPassword) {
  if (!supabaseEmployeeStore.isConfigured()) return changePassword(userId, currentPassword, newPassword);
  if (!userId || !currentPassword || !newPassword) return { success: false, error: 'User ID, current password, and new password are required.' };
  if (String(newPassword).length < 6) return { success: false, error: 'Permanent password must be at least 6 characters long.' };
  const user = await supabaseEmployeeStore.findAccount(userId);
  if (!user) return { success: false, error: 'User not found.' };
  const validCurrent = (user.temporaryPasswordHash && verifyPassword(currentPassword, user.temporaryPasswordHash)) ||
    (user.passwordHash && verifyPassword(currentPassword, user.passwordHash));
  if (!validCurrent) return { success: false, error: 'Current password does not match records.' };
  await supabaseEmployeeStore.updateCredentials(user.id, {
    passwordHash: hashPassword(newPassword),
    temporaryPasswordHash: null,
    mustChangePassword: false,
    tempPasswordExpiresAt: null
  });
  return { success: true, message: 'Permanent password updated successfully. You can now use your permanent password for all future logins.' };
}

async function issuePasswordResetOtpDurable(identifier) {
  if (!supabaseEmployeeStore.isConfigured()) return issuePasswordResetOtp(identifier);
  if (!identifier || !String(identifier).trim()) return { success: false, error: 'Enter your registered User ID, email, or mobile number.' };
  const user = await supabaseEmployeeStore.findAccount(identifier);
  if (!user || user.status !== 'ACTIVE') return { success: false, error: 'No active account matches those details.' };
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const otpHash = crypto.createHash('sha256').update(otp).digest('hex');
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const saved = await supabaseEmployeeStore.issuePasswordReset(user.id, otpHash, String(expiresAt));
  if (!saved) return { success: false, error: 'Password reset request could not be saved securely. Please retry.' };
  return { success: true, user: { id: user.id, name: user.name, role: user.role }, otp, message: 'A 6-digit verification code has been sent to the Admin mailbox.' };
}

async function cancelPasswordResetOtpDurable(userId) {
  if (!supabaseEmployeeStore.isConfigured()) return cancelPasswordResetOtp(userId);
  if (userId) await supabaseEmployeeStore.cancelPasswordReset(userId);
}

async function verifyPasswordResetOtpDurable(identifier, otp, newPassword) {
  if (!supabaseEmployeeStore.isConfigured()) return verifyPasswordResetOtp(identifier, otp, newPassword);
  if (!identifier || !otp || !newPassword) return { success: false, error: 'User ID, 6-digit OTP, and new password are required.' };
  if (!/^\d{6}$/.test(String(otp))) return { success: false, error: 'Enter the 6-digit OTP from the Admin mailbox.' };
  if (String(newPassword).length < 8) return { success: false, error: 'New password must be at least 8 characters long.' };
  const user = await supabaseEmployeeStore.findAccount(identifier);
  if (!user || user.status !== 'ACTIVE') return { success: false, error: 'Account could not be verified.' };
  const otpHash = crypto.createHash('sha256').update(String(otp)).digest('hex');
  const status = await supabaseEmployeeStore.completePasswordReset(user.id, otpHash, hashPassword(newPassword));
  if (status !== 'SUCCESS') {
    const messages = {
      NO_OTP: 'No active OTP found. Request a new code.',
      EXPIRED: 'OTP expired. Request a new code.',
      INCORRECT: 'Incorrect OTP. Please check the Admin mailbox and try again.',
      TOO_MANY_ATTEMPTS: 'Too many incorrect attempts. Request a new OTP.',
      CREDENTIAL_NOT_FOUND: 'This account has no credential record. Contact the Admin to restore account access.'
    };
    return { success: false, error: messages[status] || 'Password reset could not be completed. Please request a new OTP.' };
  }
  recordAdminEmailNotification({
    type: 'PASSWORD_RESET_COMPLETED',
    subject: `[Security Notice] Password Reset Completed for ${user.name} (${user.id})`,
    body: `Password reset was completed for ${user.name} (${user.id}). No password or OTP is stored in this notification.`,
    employeeId: user.id
  });
  return { success: true, message: 'Password reset successful. You can now sign in with your new password.' };
}

async function setPasswordAfterVerifiedRecoveryDurable(userId, newPassword) {
  if (!supabaseEmployeeStore.isConfigured()) {
    const accounts = loadAccounts();
    const admin = accounts.find(a => a.id === userId && String(a.role).toUpperCase() === 'ADMIN' && a.status === 'ACTIVE' && String(a.email).toLowerCase() === ADMIN_EMAIL);
    if (!admin) return { success: false, error: 'Root Admin account verification failed.' };
    admin.passwordHash = hashPassword(newPassword);
    admin.temporaryPasswordHash = null;
    admin.tempPasswordExpiresAt = null;
    admin.mustChangePassword = false;
    admin.updatedAt = new Date().toISOString();
    return saveAccounts(accounts) ? { success: true } : { success: false, error: 'Password could not be saved.' };
  }
  const admin = await supabaseEmployeeStore.findAccount(userId);
  if (!admin || String(admin.role).toUpperCase() !== 'ADMIN' || admin.status !== 'ACTIVE' || String(admin.email).toLowerCase() !== ADMIN_EMAIL) {
    return { success: false, error: 'Root Admin account verification failed.' };
  }
  await supabaseEmployeeStore.updateCredentials(admin.id, {
    passwordHash: hashPassword(newPassword),
    temporaryPasswordHash: null,
    mustChangePassword: false,
    tempPasswordExpiresAt: null
  });
  return { success: true };
}


async function getAccountDurable(identifier) {
  if (!supabaseEmployeeStore.isConfigured()) {
    const clean = String(identifier || '').trim().toLowerCase();
    return loadAccounts().find(a => String(a.id || '').toLowerCase() === clean || String(a.email || '').toLowerCase() === clean) || null;
  }
  return supabaseEmployeeStore.findAccount(identifier);
}

async function listEmployeeAccountsDurable() {
  if (!supabaseEmployeeStore.isConfigured()) return loadAccounts().map(a => ({
    id: a.id, name: a.name, role: a.role, email: a.email, phone: a.phone,
    status: a.status, avatar: a.avatar, mustChangePassword: a.mustChangePassword, createdAt: a.createdAt
  }));
  return supabaseEmployeeStore.listEmployees();
}

module.exports = {
  ADMIN_EMAIL,
  hashPassword,
  loadAccounts,
  saveAccounts,
  authenticateUser,
  authenticateUserDurable,
  createEmployeeAccount,
  createEmployeeAccountDurable,
  rollbackNewEmployeeAccount,
  rollbackNewEmployeeAccountDurable,
  changePassword,
  changePasswordDurable,
  issuePasswordResetOtp,
  issuePasswordResetOtpDurable,
  cancelPasswordResetOtp,
  cancelPasswordResetOtpDurable,
  verifyPasswordResetOtp,
  verifyPasswordResetOtpDurable,
  listEmployeeAccountsDurable,
  getAccountDurable,
  setPasswordAfterVerifiedRecoveryDurable,
  requestPasswordReset,
  reviewResetRequest,
  getPendingResetRequests,
  getAdminEmailInbox,
  createSessionToken,
  getSession,
  destroySessionToken
};
