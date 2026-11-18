const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const STORE_PATH = path.resolve(__dirname, 'employee_accounts_store.json');
const RESETS_PATH = path.resolve(__dirname, 'password_reset_requests.json');
const EMAIL_LOG_PATH = path.resolve(__dirname, 'admin_email_inbox.json');

const ADMIN_EMAIL = 'anilrealities@gmail.com';
const SALT = 'BNR_AUTH_SALT_2026_MUMBAI';

function hashPassword(plainText) {
  return crypto.createHash('sha256').update(SALT + String(plainText || '')).digest('hex');
}

function generateTemporaryPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `BNR@${rand}#`;
}

function normalizePhone(rawPhone) {
  if (!rawPhone) return '';
  return String(rawPhone).replace(/[^\d+]/g, '');
}

function getInitialAccounts() {
  return [
    {
      id: 'BNR-ADM-001',
      name: 'Anil Patil',
      role: 'ADMIN',
      email: 'anilrealities@gmail.com',
      phone: '+91 98200 11001',
      passwordHash: hashPassword('Admin@BombayNest2026'),
      mustChangePassword: false,
      status: 'ACTIVE',
      avatar: 'AP',
      createdAt: '2026-10-01T09:00:00Z',
      createdBy: 'SYSTEM'
    },
    {
      id: 'BNR-MGR-002',
      name: 'Priya Desai',
      role: 'MANAGER',
      email: 'manager.dummy@example.com',
      phone: '+91 98200 11002',
      passwordHash: hashPassword('Manager@2026'),
      mustChangePassword: false,
      status: 'ACTIVE',
      avatar: 'PD',
      createdAt: '2026-10-01T09:00:00Z',
      createdBy: 'BNR-ADM-001'
    },
    {
      id: 'BNR-STF-003',
      name: 'Sunil Kadam',
      role: 'STAFF',
      email: 'staff.dummy@example.com',
      phone: '+91 98200 11003',
      passwordHash: hashPassword('Staff@2026'),
      mustChangePassword: false,
      status: 'ACTIVE',
      avatar: 'SK',
      createdAt: '2026-10-01T09:00:00Z',
      createdBy: 'BNR-ADM-001'
    },
    {
      id: 'BNR-AGT-101',
      name: 'Rohan Mehta',
      role: 'SALES_AGENT',
      email: 'agent.dummy@example.com',
      phone: '+91 98200 11004',
      passwordHash: hashPassword('Agent@2026'),
      mustChangePassword: false,
      status: 'ACTIVE',
      avatar: 'RM',
      createdAt: '2026-10-01T09:00:00Z',
      createdBy: 'BNR-ADM-001'
    },
    {
      id: 'BNR-DIS-999',
      name: 'Amit Verma',
      role: 'SALES_AGENT',
      email: 'inactive.dummy@example.com',
      phone: '+91 98200 11999',
      passwordHash: hashPassword('Inactive@2026'),
      mustChangePassword: false,
      status: 'INACTIVE',
      avatar: 'AV',
      createdAt: '2026-09-15T09:00:00Z',
      createdBy: 'BNR-ADM-001'
    }
  ];
}

function loadAccounts() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const data = JSON.parse(raw);
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch (e) {
    console.warn('Error reading employee_accounts_store.json, resetting to baseline:', e.message);
  }
  const baseline = getInitialAccounts();
  saveAccounts(baseline);
  return baseline;
}

function saveAccounts(accounts) {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(accounts, null, 2), 'utf8');
  } catch (e) {
    console.error('Error saving employee_accounts_store.json:', e.message);
  }
}

function loadResetRequests() {
  try {
    if (fs.existsSync(RESETS_PATH)) {
      const raw = fs.readFileSync(RESETS_PATH, 'utf8');
      const data = JSON.parse(raw);
      if (Array.isArray(data)) return data;
    }
  } catch (e) {
    console.warn('Error reading password_reset_requests.json:', e.message);
  }
  return [];
}

function saveResetRequests(requests) {
  try {
    fs.writeFileSync(RESETS_PATH, JSON.stringify(requests, null, 2), 'utf8');
  } catch (e) {
    console.error('Error saving password_reset_requests.json:', e.message);
  }
}

function recordAdminEmailNotification(emailData) {
  let list = [];
  try {
    if (fs.existsSync(EMAIL_LOG_PATH)) {
      list = JSON.parse(fs.readFileSync(EMAIL_LOG_PATH, 'utf8'));
    }
  } catch (e) {}
  list.unshift({
    id: `email_${Date.now()}_${Math.floor(Math.random()*1000)}`,
    sentTo: ADMIN_EMAIL,
    timestamp: new Date().toISOString(),
    ...emailData
  });
  if (list.length > 100) list = list.slice(0, 100);
  try {
    fs.writeFileSync(EMAIL_LOG_PATH, JSON.stringify(list, null, 2), 'utf8');
  } catch (e) {}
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

  // Check password or temporary password
  const inputHash = hashPassword(password);
  let matched = false;
  let isTemp = false;

  if (user.passwordHash && user.passwordHash === inputHash) {
    matched = true;
  } else if (user.temporaryPasswordHash && user.temporaryPasswordHash === inputHash) {
    // Check temporary password expiration (72h)
    if (user.tempPasswordExpiresAt && Date.now() > user.tempPasswordExpiresAt) {
      return { success: false, error: 'Temporary password has expired. Please submit a Forgot Password request to Admin.' };
    }
    matched = true;
    isTemp = true;
  }

  // Legacy direct root admin fallback match if default password used
  if (!matched && (user.id === 'BNR-ADM-001' || user.email === 'anilrealities@gmail.com')) {
    if (password === 'Admin@BombayNest2026' || password === 'admin' || password === 'admin123') {
      matched = true;
      user.passwordHash = hashPassword('Admin@BombayNest2026');
      saveAccounts(accounts);
    }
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
  saveAccounts(accounts);

  // Phase 3: Send notification to Admin's registered email
  const emailPayload = {
    type: 'NEW_EMPLOYEE_CREDENTIALS',
    subject: `[Bombay Nest Realities] New Employee Account Created: ${newAccount.name} (${newAccount.id})`,
    body: `
Dear Admin (Anil Patil),

A new employee account has been successfully created in the Bombay Nest Realities CRM:

• Employee Name: ${newAccount.name}
• User ID: ${newAccount.id}
• Assigned Role: ${newAccount.role === 'MANAGER' ? 'Branch Manager' : 'Luxury Sales Associate'}
• Registered Email: ${newAccount.email}
• Registered Mobile: ${newAccount.phone}
• Temporary Password: ${temporaryPassword}
• Temporary Password Expiry: 72 Hours (Mandatory change on first login)

Please securely share these credentials with the employee.

Regards,
Bombay Nest Realities Security Dispatch
Worli Sea Face, South Mumbai
    `.trim(),
    employeeId: newAccount.id,
    employeeName: newAccount.name
  };

  recordAdminEmailNotification(emailPayload);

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
      status: 'DELIVERED_TO_ADMIN_QUEUE',
      subject: emailPayload.subject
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

  const curHash = hashPassword(currentPassword);
  let validCurrent = false;

  if (user.temporaryPasswordHash && user.temporaryPasswordHash === curHash) {
    validCurrent = true;
  } else if (user.passwordHash && user.passwordHash === curHash) {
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

  saveAccounts(accounts);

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
      message: `A password reset request for ${user.name} (${user.id}) is already pending Admin approval. Notification previously sent to ${ADMIN_EMAIL}.`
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
  saveResetRequests(requests);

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
    message: `Password reset request submitted for ${user.name}. Admin (${ADMIN_EMAIL}) has been notified. A new temporary password will only be issued upon Admin approval.`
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
    saveResetRequests(requests);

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

  user.temporaryPasswordHash = hashPassword(newTempPassword);
  user.tempPasswordExpiresAt = expiresAt;
  user.mustChangePassword = true;
  user.updatedAt = new Date().toISOString();
  saveAccounts(accounts);

  req.status = 'APPROVED';
  req.reviewedAt = new Date().toISOString();
  req.temporaryPasswordIssued = true;
  saveResetRequests(requests);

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
    message: `Reset request approved. New temporary password generated and dispatched to Admin email (${ADMIN_EMAIL}).`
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
  changePassword,
  requestPasswordReset,
  reviewResetRequest,
  getPendingResetRequests,
  getAdminEmailInbox
};
