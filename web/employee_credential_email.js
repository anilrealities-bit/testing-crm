'use strict';

const BRAND = 'Bombay Nest Realities';

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmployeeCredentialEmail(employee, temporaryPassword, createdAt = new Date()) {
  if (!employee || !employee.id || !employee.name || !temporaryPassword) {
    throw new Error('Employee details and temporary password are required to build the credential email.');
  }

  const name = String(employee.name);
  const id = String(employee.id);
  const loginName = String(employee.loginName || '');
  const role = String(employee.role || 'EMPLOYEE');
  const email = String(employee.email || '');
  const phone = String(employee.phone || '');
  const expiresAt = new Date(new Date(createdAt).getTime() + 72 * 60 * 60 * 1000);
  if (Number.isNaN(expiresAt.getTime())) throw new Error('A valid account creation time is required.');

  const subject = `[Bombay Nest Realities] New Employee Credentials: ${name} (${id})`;
  const text = [
    'Dear Admin,',
    '',
    'A new employee account has been created in the BNR CRM.',
    '',
    'Employee Name: ' + name,
    'Employee ID: ' + id,
    'Login Name: ' + loginName,
    'Role: ' + role,
    'Registered Email: ' + email,
    'Mobile: ' + phone,
    '',
    'Temporary Password: ' + String(temporaryPassword),
    '',
    'Temporary password: exactly 6 numeric digits; valid for 72 hours. The employee must set a permanent password after first login.',
    'Please share these credentials securely with the intended employee.',
    '',
    'Regards,',
    BRAND,
    'Security Dispatch'
  ].join('\n');

  const rows = [
    ['Employee Name', name],
    ['Employee ID', id],
    ['Login Name', loginName],
    ['Role', role],
    ['Registered Email', email],
    ['Mobile', phone]
  ].map(([label, value]) => '<tr><td style="padding:10px 12px;border-bottom:1px solid #e8eaf0;color:#667085;width:38%">' +
    escapeHtml(label) + '</td><td style="padding:10px 12px;border-bottom:1px solid #e8eaf0;color:#182230;font-weight:600">' +
    escapeHtml(value) + '</td></tr>').join('');

  const html = '<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#182230">' +
    '<div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e4e7ec;border-radius:12px;overflow:hidden">' +
    '<div style="padding:24px 28px;background:#071f43;color:#fff"><div style="font-size:12px;letter-spacing:2px;color:#e5bd69;font-weight:700">' + BRAND.toUpperCase() +
    '</div><h2 style="margin:12px 0 0;font-size:21px;line-height:1.35">New Employee Login Credentials</h2></div>' +
    '<div style="padding:26px 28px"><p>Dear Admin,</p><p>A new employee account has been created in the BNR CRM.</p>' +
    '<table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">' + rows + '</table>' +
    '<div style="margin:22px 0;padding:20px 16px;background:#fff8e8;border:1px solid #ead39c;border-radius:8px">' +
    '<div style="font-size:12px;letter-spacing:1.5px;color:#765b20;font-weight:700">6-DIGIT TEMPORARY PASSWORD</div>' +
    '<div style="margin-top:10px;font-size:22px;letter-spacing:1px;font-weight:700;color:#071f43;overflow-wrap:anywhere">' + escapeHtml(temporaryPassword) + '</div>' +
    '</div><p style="font-size:14px;line-height:1.6">This 6-digit numeric temporary password expires in <strong>72 hours</strong>. The employee must set a permanent password after first login. Share these credentials securely only with the intended employee.</p>' +
    '<p style="margin-top:28px">Regards,<br><strong>' + BRAND + ' Security Dispatch</strong></p></div></div></body></html>';

  return { subject, text, html, expiresAt: expiresAt.toISOString() };
}

module.exports = { escapeHtml, buildEmployeeCredentialEmail };
