'use strict';

const ADMIN_NAME = 'Anil Patil';
const SIGNATURE = 'Bombay Nest Realities Security Dispatch';
const LOCATION = 'Worli Sea Face, South Mumbai';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function buildEmployeeCredentialEmail(employee, temporaryPassword, createdAt = new Date()) {
  const role = employee.role === 'MANAGER' ? 'Manager (Branch Manager)' : 'Associate (Luxury Sales Associate)';
  const dateTime = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
  }).format(createdAt) + ' IST';
  const subject = `[Bombay Nest Realities] New Employee Credentials: ${employee.name} (${employee.id})`;
  const text = [
    `Dear Admin (${ADMIN_NAME}),`,
    '',
    'A new employee account has been created in the Bombay Nest Realities CRM:',
    '',
    `• Employee Full Name: ${employee.name}`,
    `• Unique User ID: ${employee.id}`,
    `• Registered Mobile Number: ${employee.phone}`,
    `• Registered Email Address: ${employee.email}`,
    `• Assigned Role: ${role}`,
    `• Temporary Password: ${temporaryPassword}`,
    `• Account Creation Date & Time: ${dateTime}`,
    '• Mandatory First-Login Action: Employee must change this temporary password on first login before accessing CRM modules.',
    '',
    'Please share this 6-digit temporary login password securely with the employee. Employees log in using their registered mobile number or email address.',
    '',
    'Regards,',
    SIGNATURE,
    LOCATION
  ].join('\\n');

  const e = Object.fromEntries(Object.entries({
    name: employee.name, id: employee.id, phone: employee.phone, email: employee.email,
    role, temporaryPassword, dateTime
  }).map(([key, value]) => [key, escapeHtml(value)]));
  const rows = [
    ['Employee Full Name', e.name], ['Unique User ID', e.id],
    ['Registered Mobile Number', e.phone], ['Registered Email Address', e.email],
    ['Assigned Role', e.role], ['Temporary Password', e.temporaryPassword],
    ['Account Creation Date & Time', e.dateTime]
  ].map(([label, value]) => `<tr><td style="padding:10px 12px;border-bottom:1px solid #e8eaf0;color:#667085;width:42%;vertical-align:top">${label}</td><td style="padding:10px 12px;border-bottom:1px solid #e8eaf0;color:#182230;font-weight:600;overflow-wrap:anywhere">${value}</td></tr>`).join('');
  const html = `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#182230"><div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e4e7ec;border-radius:12px;overflow:hidden"><div style="padding:24px 28px;background:#071f43;color:#fff"><div style="font-size:12px;letter-spacing:2px;color:#e5bd69;font-weight:700">BOMBAY NEST REALITIES</div><h2 style="margin:12px 0 0;font-size:21px;line-height:1.35">New Employee Account Created</h2></div><div style="padding:26px 28px"><p>Dear Admin (${ADMIN_NAME}),</p><p>A new employee account has been created in the Bombay Nest Realities CRM:</p><table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">${rows}</table><div style="margin:20px 0;padding:14px 16px;background:#fff8e8;border-left:4px solid #d5a545;border-radius:4px"><strong>Mandatory first-login action</strong><p style="margin:7px 0 0">The employee must change this temporary password on first login before accessing CRM modules.</p></div><p>Please share this 6-digit temporary login password securely with the employee. Employees log in using their registered mobile number or email address.</p><p style="margin-top:28px">Regards,<br><strong>${SIGNATURE}</strong><br>${LOCATION}</p></div></div></body></html>`;
  return { subject, text, html };
}

module.exports = { buildEmployeeCredentialEmail, escapeHtml };
