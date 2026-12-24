const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const crypto = require('crypto');
const vm = require('vm');

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = path.resolve(__dirname, '..');
const WEB_DIR = path.resolve(__dirname);
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');
const STORE_PATH = path.resolve(WEB_DIR, 'team_attendance_store.json');
const authStore = require('./auth_store.js');
const brevoEmailService = require('./brevo_email_service.js');
const employeeCredentialEmail = require('./employee_credential_email.js');
const propertyInventoryStore = require('./property_inventory_store.js');
const bnrAiEngine = require('./bnr_ai_engine.js');
const bnrControl = require('./bnr_control_store.js');
const notificationEngine = require('./notification_engine.js');
const canonicalLeadApi = require('./canonical_lead_api.js').createCanonicalLeadApi();
const { buildLeadReconciliationPreview } = require('./lead_reconciliation_preview.js');
const { handleLeadReconciliationPreview } = require('./lead_reconciliation_route.js');
const { buildSafeLeadReconciliationReport } = require('./lead_reconciliation_report.js');
const { createCentralLeadSnapshotLoader } = require('./central_lead_snapshot.js');

const loadCentralLeadSnapshot = createCentralLeadSnapshotLoader();

// Validate inline browser scripts at server startup. This catches Safari-breaking
// syntax errors that npm install/build cannot detect, and logs a file line number
// without executing client code or exposing any credentials.
function validateInlineClientScripts() {
  try {
    const indexPath = path.join(WEB_DIR, 'index.html');
    const html = fs.readFileSync(indexPath, 'utf8');
    const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
    let match;
    let scriptNumber = 0;
    while ((match = scriptPattern.exec(html))) {
      const attributes = match[1] || '';
      const source = match[2] || '';
      if (/\bsrc\s*=/.test(attributes) || !source.trim()) continue;
      scriptNumber += 1;
      try {
        new vm.Script(source, { filename: 'web/index.html:inline-' + scriptNumber });
      } catch (error) {
        console.error('[BNR_CLIENT_SCRIPT_SYNTAX_ERROR]', error && error.stack ? error.stack : String(error));
      }
    }
  } catch (error) {
    console.error('[BNR_CLIENT_SCRIPT_VALIDATION_FAILED]', error && error.message ? error.message : String(error));
  }
}
validateInlineClientScripts();

// Session expiry timeout: 5 minutes without heartbeat expires the session at lastHeartbeatMs
const SESSION_EXPIRY_MS = 5 * 60 * 1000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.mpeg': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.apk': 'application/vnd.android.package-archive'
};

// ============================================================================
// ASIA/KOLKATA (IST) TIMEZONE UTILITIES
// ============================================================================
function formatISTDateKey(ms = Date.now()) {
  const d = new Date(Number(ms) || Date.now());
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);
  const y = parts.find(p => p.type === 'year')?.value || '2026';
  const m = parts.find(p => p.type === 'month')?.value || '11';
  const day = parts.find(p => p.type === 'day')?.value || '05';
  return `${y}-${m}-${day}`;
}

function formatISTMonthKey(ms = Date.now()) {
  return formatISTDateKey(ms).slice(0, 7);
}

function formatISTTime(ms = Date.now()) {
  const d = new Date(Number(ms) || Date.now());
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(d);
}

function formatISTDateLabel(ms = Date.now()) {
  const d = new Date(Number(ms) || Date.now());
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(d);
}

function formatMinutesToHoursText(totalMins) {
  const mins = Math.max(0, Math.round(Number(totalMins) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m < 10 ? '0' + m : m}m`;
}

function parseWhatsappPropertyText(rawText) {
  const text = String(rawText || '').trim();
  if (!text) {
    return {
      title: 'Luxury Property Listing',
      building: 'Prime Tower',
      category: 'RESIDENTIAL',
      transactionType: 'OUTRIGHT',
      location: 'Worli Sea Face',
      area: '3,200 sq.ft',
      price: '₹ 20.0 Cr',
      status: 'Available',
      furnishing: 'Fully Furnished',
      floor: '15th Floor',
      carParks: '2 Covered',
      source: 'Direct Owner',
      ownerName: 'Mandate Client',
      ownerPhone: '+91 98200 17925',
      remarks: 'Exclusive South Mumbai listing with verified title.'
    };
  }

  let title = '';
  let building = '';
  let category = 'RESIDENTIAL';
  let transactionType = 'OUTRIGHT';
  let location = 'Worli Sea Face';
  let area = '';
  let price = '';
  let status = 'Available';
  let furnishing = 'Fully Furnished';
  let floor = '';
  let carParks = '';
  let source = 'Direct Owner';
  let ownerName = '';
  let ownerPhone = '';
  let remarks = '';

  const lower = text.toLowerCase();
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  if (lower.includes('commercial') || lower.includes('comm') || lower.includes('office') || lower.includes('bare shell') || lower.includes('retail') || lower.includes('tech park') || lower.includes('showroom') || lower.includes('bkc') || lower.includes('nariman point')) {
    category = 'COMMERCIAL';
  }
  if (lower.includes('rent') || lower.includes('lease') || lower.includes('l/mo') || lower.includes('per month') || lower.includes('deposit')) {
    transactionType = 'LEASE';
  }

  // Automatic Owner vs Broker Classification
  const brokerKeywords = ['broker', 'agent', 'co-broker', 'commission', 'brokers excuse', 'broker side', '1 month rent', '2% commission', 'consultant', 'realtor', 'brokerage', 'brokering', 'side only'];
  const ownerKeywords = ['owner', 'direct owner', 'no brokerage', 'zero brokerage', 'owner listing', 'by owner', 'owner side', 'owner direct', 'direct mandate', 'mandate', 'direct client', 'direct'];

  const hasBrokerKeyword = brokerKeywords.some(k => lower.includes(k));
  const hasOwnerKeyword = ownerKeywords.some(k => lower.includes(k));

  if (hasBrokerKeyword && !hasOwnerKeyword) {
    source = 'Broker';
  } else if (hasOwnerKeyword && !hasBrokerKeyword) {
    source = 'Direct Owner';
  } else if (hasBrokerKeyword && hasOwnerKeyword) {
    if (lower.includes('co-broker') || lower.includes('broker side') || lower.includes('side only') || lower.includes('commission') || lower.includes('brokers excuse')) {
      source = 'Broker';
    } else {
      source = 'Direct Owner';
    }
  } else {
    source = 'Direct Owner';
  }

  const knownLocations = [
    'Worli Sea Face', 'Worli', 'Lower Parel', 'Prabhadevi', 'Bandra Kurla Complex', 'BKC',
    'Marine Drive', 'Malabar Hill', 'Cuffe Parade', 'Mahalaxmi', 'Nariman Point', 'Parel',
    'Colaba', 'Bandra West', 'Bandra', 'Juhu', 'Peddar Road', 'Altamount Road', 'Tardeo', 'Santacruz'
  ];
  for (const loc of knownLocations) {
    if (new RegExp('\\b' + loc + '\\b', 'i').test(text)) {
      if (loc === 'BKC') location = 'Bandra Kurla Complex';
      else if (loc === 'Worli') location = 'Worli Sea Face';
      else if (loc === 'Bandra') location = 'Bandra West';
      else location = loc;
      break;
    }
  }

  const landmarkMatch = text.match(/\b(Samudra Mahal|Beaumonde|World One|Ahuja Tower[s]?|Imperial|Vivarea|Lodha Altamount|One Avighna|Omkar 1973|Three Sixty West|Palais Royale|Maker Maxity|One World Center|Express Towers|Godrej BKC|Raheja Artesia|Oberoi 360|Kanakia Paris|Shreepati Rise|Naman Midtown)\b/i);
  if (landmarkMatch) {
    building = landmarkMatch[1];
    title = landmarkMatch[1];
  }

  if (!building) {
    const bldgMatch = text.match(/(?:building|project|tower|complex|society|property|at)[\s:]*([A-Za-z0-9\s,\.'-]{3,40})/i);
    if (bldgMatch && bldgMatch[1]) {
      building = bldgMatch[1].trim().split('\n')[0];
    }
  }

  if (!title && lines.length > 0) {
    title = lines[0].replace(/^(available|for sale|for rent|hot deal|exclusive|direct owner|resi sale|comm rent|comm sale|resi rent)[\s:]*/i, '').trim();
  }

  if (title) {
    title = title.replace(/^(?:(?:\d{1,3}[\.\)\:])|(?:property\s*\d{1,3})|(?:option\s*\d{1,3})|(?:listing\s*\d{1,3})|(?:\#\d{1,3})|(?:\[\d{1,3}\]))[\s\:\-]*/i, '').trim();
  }
  if (building) {
    building = building.replace(/^(?:(?:\d{1,3}[\.\)\:])|(?:property\s*\d{1,3})|(?:option\s*\d{1,3})|(?:listing\s*\d{1,3})|(?:\#\d{1,3})|(?:\[\d{1,3}\]))[\s\:\-]*/i, '').trim();
  }

  if (!title && building) title = building;
  if (!building && title) building = title;

  const bhkMatch = text.match(/(\d(?:\.\d)?\s*(?:bhk|bedroom|bed)|penthouse|duplex|bare shell office|office space|commercial office)/i);
  if (bhkMatch) {
    const config = bhkMatch[1].toUpperCase();
    if (title && !title.toUpperCase().includes(config)) {
      title = `${config} ${title}`;
    }
  }

  const areaMatch = text.match(/(\d[\d,]*\s*(?:sq\.?ft|sqft|sq\s*feet|carpet))/i);
  if (areaMatch) {
    area = areaMatch[1].replace(/\bcarpet\b/i, '').trim();
    if (!area.toLowerCase().includes('sq')) area += ' sq.ft';
  }

  const priceMatch = text.match(/(?:demand|price|quote|cost|rate|rent)[\s:]*([₹\d\.,\s]+(?:cr|crore|l|lakh|lac|k|l\/mo|per month)?)/i) ||
                     text.match(/(₹\s*[\d\.,]+\s*(?:cr|crore|lakh|lac|l\/mo)?)/i) ||
                     text.match(/([\d\.,]+\s*(?:cr|crore|lakh|lac|l\/mo))/i);
  if (priceMatch && priceMatch[1] && priceMatch[1].trim()) {
    price = priceMatch[1].trim();
    if (!price.startsWith('₹')) price = '₹ ' + price;
  }

  if (lower.includes('fully furnished') || lower.includes('designer furnished') || lower.includes('furnished')) {
    furnishing = 'Fully Furnished';
  } else if (lower.includes('semi furnished') || lower.includes('semi-furnished')) {
    furnishing = 'Semi Furnished';
  } else if (lower.includes('bare shell') || lower.includes('unfurnished')) {
    furnishing = lower.includes('bare shell') ? 'Bare Shell' : 'Unfurnished';
  }

  const floorMatch = text.match(/(\d+(?:st|nd|rd|th)?\s*(?:floor|flr)|higher floor|mid floor|lower floor)/i);
  if (floorMatch) floor = floorMatch[1];

  const parkMatch = text.match(/(\d+\s*(?:car park|parking|cp|covered))/i);
  if (parkMatch) carParks = parkMatch[1];

  const phoneMatch = text.match(/(?:\+91[\s-]*)?([6-9]\d{9})/);
  if (phoneMatch) ownerPhone = phoneMatch[1];

  const cleanHighlights = lines.filter(l =>
    !l.toLowerCase().includes('location:') &&
    !l.toLowerCase().includes('demand:') &&
    !l.toLowerCase().includes('contact:') &&
    !l.toLowerCase().includes('carpet:')
  );
  if (cleanHighlights.length > 0) {
    remarks = cleanHighlights.slice(0, 3).join('. ');
  }

  return {
    title: title || 'Luxury Property Listing',
    building: building || title || 'Prime Tower',
    category,
    transactionType,
    location,
    area: area || '3,200 sq.ft',
    price: price || '₹ 20.0 Cr',
    status: 'Available',
    furnishing,
    floor: floor || '15th Floor',
    carParks: carParks || '2 Covered',
    source,
    ownerName: ownerName || (source === 'Direct Owner' ? 'Mandate Client' : 'Co-Broker Network'),
    ownerPhone: ownerPhone ? `+91 ${ownerPhone}` : '+91 98200 17925',
    remarks: remarks || 'Exclusive South Mumbai listing with verified title.'
  };
}

function splitWhatsappMultiPropertyText(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return [];

  const isPropBlock = (b) => {
    const lower = b.toLowerCase();
    return b.length > 10 && (
      lower.includes('bhk') || lower.includes('cr') || lower.includes('l/mo') ||
      lower.includes('sq.ft') || lower.includes('sqft') || lower.includes('location') ||
      lower.includes('building') || lower.includes('for sale') || lower.includes('for rent') ||
      lower.includes('commercial') || lower.includes('residential') || lower.includes('contact') ||
      lower.includes('tower') || lower.includes('office') || lower.includes('demand') || lower.includes('price') ||
      lower.includes('rent') || lower.includes('villa') || lower.includes('apartment') || lower.includes('floor') ||
      lower.includes('owner') || lower.includes('broker') || lower.includes('flat') || lower.includes('suite')
    );
  };

  // 1. Split by explicit numbering or property headings: 1), 2), 1., 2., 10), 20), Property 1, Option 1, Listing 1, #1, [1], etc.
  const numberedSplit = text.split(/(?:\r?\n)+(?=(?:(?:\d{1,3}[\.\)\:])|(?:property\s*\d{1,3})|(?:option\s*\d{1,3})|(?:listing\s*\d{1,3})|(?:\#\d{1,3})|(?:\[\d{1,3}\]))[\s\:\-\b])/i);
  if (numberedSplit.length > 1) {
    const validBlocks = numberedSplit.map(b => b.trim()).filter(isPropBlock);
    if (validBlocks.length > 1) return validBlocks;
  }

  // 2. Split by decorative separator lines (---, ***, ===, ___, ~~~, or ###)
  const separatorSplit = text.split(/(?:\r?\n)+[\s\-\*\=\_\~\#]{3,}(?:\r?\n)+/);
  if (separatorSplit.length > 1) {
    const validBlocks = separatorSplit.map(b => b.trim()).filter(isPropBlock);
    if (validBlocks.length > 1) return validBlocks;
  }

  // 3. Split by double blank lines
  const doubleNewlineSplit = text.split(/(?:\r?\n){2,}/);
  if (doubleNewlineSplit.length > 1) {
    const validBlocks = doubleNewlineSplit.map(b => b.trim()).filter(isPropBlock);
    if (validBlocks.length > 1) return validBlocks;
  }

  // 4. Split by recurring property section start keywords (e.g. "Available for Sale", "For Rent:", "Resi Sale:", "Comm Rent:")
  const keywordSplit = text.split(/(?:\r?\n)+(?=(?:available\s+for\s+(?:sale|rent|lease)|for\s+(?:sale|rent|lease)|resi\s+(?:sale|rent)|comm\s+(?:sale|rent)|property\s*\d*[\s\:]|location\s*:)\b)/i);
  if (keywordSplit.length > 1) {
    const validBlocks = keywordSplit.map(b => b.trim()).filter(isPropBlock);
    if (validBlocks.length > 1) return validBlocks;
  }

  return [text];
}

function parseWhatsappMultiPropertyText(rawText) {
  const chunks = splitWhatsappMultiPropertyText(rawText);
  if (chunks.length === 0) {
    return [parseWhatsappPropertyText(rawText)];
  }
  return chunks.map((chunk, idx) => {
    const parsed = parseWhatsappPropertyText(chunk);
    parsed.rawChunk = chunk;
    parsed.index = idx + 1;
    return parsed;
  });
}

// ============================================================================
// PERSISTENT BACKEND TEAM ATTENDANCE, SESSION & ACTIVITY STORE
// ============================================================================
function createInitialAttendanceStore() {
  const nowMs = Date.now();
  const todayKey = formatISTDateKey(nowMs);
  const monthKey = todayKey.slice(0, 7);

  // Construct deterministic IST timestamps for today & recent days in Asia/Kolkata (+05:30)
  function istTimestamp(dateStr, time24Str) {
    return new Date(`${dateStr}T${time24Str}:00+05:30`).getTime();
  }

  // Yesterday key in IST
  const yesterdayMs = nowMs - 24 * 3600 * 1000;
  const yesterdayKey = formatISTDateKey(yesterdayMs);

  const sessions = [
    // Anil Patil (BNR-ADM-001) - Multi-session historical & current day records
    {
      sessionId: 'sess_adm_prev1_s1',
      agentId: 'BNR-ADM-001',
      agentName: 'Anil Patil',
      role: 'ADMIN',
      dateKey: yesterdayKey,
      monthKey: yesterdayKey.slice(0, 7),
      loginAtMs: istTimestamp(yesterdayKey, '10:00'),
      loginTimeIST: '10:00 AM',
      logoutAtMs: istTimestamp(yesterdayKey, '13:30'),
      logoutTimeIST: '01:30 PM',
      lastHeartbeatMs: istTimestamp(yesterdayKey, '13:30'),
      durationMinutes: 210,
      status: 'COMPLETED',
      device: 'iPhone Safari'
    },
    {
      sessionId: 'sess_adm_prev1_s2',
      agentId: 'BNR-ADM-001',
      agentName: 'Anil Patil',
      role: 'ADMIN',
      dateKey: yesterdayKey,
      monthKey: yesterdayKey.slice(0, 7),
      loginAtMs: istTimestamp(yesterdayKey, '14:15'),
      loginTimeIST: '02:15 PM',
      logoutAtMs: istTimestamp(yesterdayKey, '18:20'),
      logoutTimeIST: '06:20 PM',
      lastHeartbeatMs: istTimestamp(yesterdayKey, '18:20'),
      durationMinutes: 245,
      status: 'COMPLETED',
      device: 'iPhone Safari'
    },
    {
      sessionId: 'sess_adm_today_s1',
      agentId: 'BNR-ADM-001',
      agentName: 'Anil Patil',
      role: 'ADMIN',
      dateKey: todayKey,
      monthKey: monthKey,
      loginAtMs: istTimestamp(todayKey, '10:00'),
      loginTimeIST: '10:00 AM',
      logoutAtMs: istTimestamp(todayKey, '13:30'),
      logoutTimeIST: '01:30 PM',
      lastHeartbeatMs: istTimestamp(todayKey, '13:30'),
      durationMinutes: 210,
      status: 'COMPLETED',
      device: 'iPhone Safari'
    },
    {
      sessionId: 'sess_adm_today_s2',
      agentId: 'BNR-ADM-001',
      agentName: 'Anil Patil',
      role: 'ADMIN',
      dateKey: todayKey,
      monthKey: monthKey,
      loginAtMs: istTimestamp(todayKey, '14:15'),
      loginTimeIST: '02:15 PM',
      logoutAtMs: istTimestamp(todayKey, '18:20'),
      logoutTimeIST: '06:20 PM',
      lastHeartbeatMs: istTimestamp(todayKey, '18:20'),
      durationMinutes: 245,
      status: 'COMPLETED',
      device: 'iPhone Safari'
    },

    // Priya Desai (BNR-MGR-002) - Offline since yesterday 06:32 PM
    {
      sessionId: 'sess_mgr_prev1_s1',
      agentId: 'BNR-MGR-002',
      agentName: 'Priya Desai',
      role: 'MANAGER',
      dateKey: yesterdayKey,
      monthKey: yesterdayKey.slice(0, 7),
      loginAtMs: istTimestamp(yesterdayKey, '10:02'),
      loginTimeIST: '10:02 AM',
      logoutAtMs: istTimestamp(yesterdayKey, '13:32'),
      logoutTimeIST: '01:32 PM',
      lastHeartbeatMs: istTimestamp(yesterdayKey, '13:32'),
      durationMinutes: 210,
      status: 'COMPLETED',
      device: 'MacBook Chrome'
    },
    {
      sessionId: 'sess_mgr_prev1_s2',
      agentId: 'BNR-MGR-002',
      agentName: 'Priya Desai',
      role: 'MANAGER',
      dateKey: yesterdayKey,
      monthKey: yesterdayKey.slice(0, 7),
      loginAtMs: istTimestamp(yesterdayKey, '14:32'),
      loginTimeIST: '02:32 PM',
      logoutAtMs: istTimestamp(yesterdayKey, '18:32'),
      logoutTimeIST: '06:32 PM',
      lastHeartbeatMs: istTimestamp(yesterdayKey, '18:32'),
      durationMinutes: 240,
      status: 'COMPLETED',
      device: 'MacBook Chrome'
    },

    // Sunil Kadam (BNR-STF-003) - Online today
    {
      sessionId: 'sess_stf_today_s1',
      agentId: 'BNR-STF-003',
      agentName: 'Sunil Kadam',
      role: 'STAFF',
      dateKey: todayKey,
      monthKey: monthKey,
      loginAtMs: istTimestamp(todayKey, '09:18'),
      loginTimeIST: '09:18 AM',
      logoutAtMs: istTimestamp(todayKey, '13:18'),
      logoutTimeIST: '01:18 PM',
      lastHeartbeatMs: istTimestamp(todayKey, '13:18'),
      durationMinutes: 240,
      status: 'COMPLETED',
      device: 'Office Desktop'
    },
    {
      sessionId: 'sess_stf_today_s2',
      agentId: 'BNR-STF-003',
      agentName: 'Sunil Kadam',
      role: 'STAFF',
      dateKey: todayKey,
      monthKey: monthKey,
      loginAtMs: istTimestamp(todayKey, '14:00'),
      loginTimeIST: '02:00 PM',
      logoutAtMs: istTimestamp(todayKey, '17:30'),
      logoutTimeIST: '05:30 PM',
      lastHeartbeatMs: istTimestamp(todayKey, '17:30'),
      durationMinutes: 210,
      status: 'COMPLETED',
      device: 'Office Desktop'
    },

    // Rohan Mehta (BNR-AGT-101) - Offline since Oct 30, 2026, 07:21 PM
    {
      sessionId: 'sess_agt_oct30_s1',
      agentId: 'BNR-AGT-101',
      agentName: 'Rohan Mehta',
      role: 'SALES_AGENT',
      dateKey: '2026-10-30',
      monthKey: '2026-10',
      loginAtMs: istTimestamp('2026-10-30', '10:00'),
      loginTimeIST: '10:00 AM',
      logoutAtMs: istTimestamp('2026-10-30', '13:30'),
      logoutTimeIST: '01:30 PM',
      lastHeartbeatMs: istTimestamp('2026-10-30', '13:30'),
      durationMinutes: 210,
      status: 'COMPLETED',
      device: 'Android Mobile'
    },
    {
      sessionId: 'sess_agt_oct30_s2',
      agentId: 'BNR-AGT-101',
      agentName: 'Rohan Mehta',
      role: 'SALES_AGENT',
      dateKey: '2026-10-30',
      monthKey: '2026-10',
      loginAtMs: istTimestamp('2026-10-30', '14:30'),
      loginTimeIST: '02:30 PM',
      logoutAtMs: istTimestamp('2026-10-30', '19:21'),
      logoutTimeIST: '07:21 PM',
      lastHeartbeatMs: istTimestamp('2026-10-30', '19:21'),
      durationMinutes: 291,
      status: 'COMPLETED',
      device: 'Android Mobile'
    }
  ];

  const activities = [
    {
      id: 'tl_adm_1',
      agentId: 'BNR-ADM-001',
      agentName: 'Anil Patil',
      role: 'ADMIN',
      category: 'LOGIN',
      title: 'Login',
      subtitle: 'Today, 11:45 AM • From: iPhone Safari',
      badgeText: 'Active',
      badgeType: 'online',
      dateKey: todayKey,
      timeIST: '11:45 AM',
      dateIST: formatISTDateLabel(nowMs),
      timestampMs: nowMs - 7200 * 1000,
      device: 'iPhone Safari'
    },
    {
      id: 'tl_adm_2',
      agentId: 'BNR-ADM-001',
      agentName: 'Anil Patil',
      role: 'ADMIN',
      category: 'CRM_ACTIVITY',
      title: 'CRM Activity',
      subtitle: 'Today, 12:30 PM • Updated 2 HNI leads & mandate status',
      badgeText: 'Updated',
      badgeType: 'gold',
      dateKey: todayKey,
      timeIST: '12:30 PM',
      dateIST: formatISTDateLabel(nowMs),
      timestampMs: nowMs - 3600 * 1000,
      device: 'iPhone Safari'
    },
    {
      id: 'tl_adm_3',
      agentId: 'BNR-ADM-001',
      agentName: 'Anil Patil',
      role: 'ADMIN',
      category: 'LOGOUT',
      title: 'Logout',
      subtitle: 'Today, 06:20 PM • Session: 7h 35m',
      badgeText: 'Completed',
      badgeType: 'completed',
      dateKey: todayKey,
      timeIST: '06:20 PM',
      dateIST: formatISTDateLabel(nowMs),
      timestampMs: nowMs - 1800 * 1000,
      device: 'iPhone Safari'
    },
    {
      id: 'tl_mgr_1',
      agentId: 'BNR-MGR-002',
      agentName: 'Priya Desai',
      role: 'MANAGER',
      category: 'LOGIN',
      title: 'Login',
      subtitle: 'Yesterday, 02:32 PM • From: MacBook Chrome',
      badgeText: 'Completed',
      badgeType: 'completed',
      dateKey: yesterdayKey,
      timeIST: '02:32 PM',
      dateIST: formatISTDateLabel(yesterdayMs),
      timestampMs: istTimestamp(yesterdayKey, '14:32'),
      device: 'MacBook Chrome'
    },
    {
      id: 'tl_mgr_2',
      agentId: 'BNR-MGR-002',
      agentName: 'Priya Desai',
      role: 'MANAGER',
      category: 'CRM_ACTIVITY',
      title: 'CRM Activity',
      subtitle: 'Yesterday, 04:15 PM • Reviewed Prabhadevi & Worli mandates',
      badgeText: 'Verified',
      badgeType: 'gold',
      dateKey: yesterdayKey,
      timeIST: '04:15 PM',
      dateIST: formatISTDateLabel(yesterdayMs),
      timestampMs: istTimestamp(yesterdayKey, '16:15'),
      device: 'MacBook Chrome'
    },
    {
      id: 'tl_mgr_3',
      agentId: 'BNR-MGR-002',
      agentName: 'Priya Desai',
      role: 'MANAGER',
      category: 'LOGOUT',
      title: 'Logout',
      subtitle: 'Yesterday, 06:32 PM • Session: 4h 00m',
      badgeText: 'Completed',
      badgeType: 'completed',
      dateKey: yesterdayKey,
      timeIST: '06:32 PM',
      dateIST: formatISTDateLabel(yesterdayMs),
      timestampMs: istTimestamp(yesterdayKey, '18:32'),
      device: 'MacBook Chrome'
    },
    {
      id: 'tl_stf_1',
      agentId: 'BNR-STF-003',
      agentName: 'Sunil Kadam',
      role: 'STAFF',
      category: 'LOGIN',
      title: 'Login',
      subtitle: 'Today, 09:18 AM • From: Office Desktop',
      badgeText: 'Active',
      badgeType: 'online',
      dateKey: todayKey,
      timeIST: '09:18 AM',
      dateIST: formatISTDateLabel(nowMs),
      timestampMs: istTimestamp(todayKey, '09:18'),
      device: 'Office Desktop'
    },
    {
      id: 'tl_agt_1',
      agentId: 'BNR-AGT-101',
      agentName: 'Rohan Mehta',
      role: 'SALES_AGENT',
      category: 'LOGOUT',
      title: 'Logout',
      subtitle: 'Oct 30, 2026, 07:21 PM • Session: 4h 51m',
      badgeText: 'Completed',
      badgeType: 'completed',
      dateKey: '2026-10-30',
      timeIST: '07:21 PM',
      dateIST: 'Fri, Oct 30, 2026',
      timestampMs: istTimestamp('2026-10-30', '19:21'),
      device: 'Android Mobile'
    }
  ];

  const presence = {
    'BNR-ADM-001': {
      agentId: 'BNR-ADM-001',
      online: true,
      sinceTextIST: '11:45 AM',
      lastLoginTextIST: 'Today, 11:45 AM',
      lastLogoutTextIST: '06:20 PM',
      device: 'iPhone Safari',
      monthlyBaseMinutes: 8445 // 140h 45m prior days this month + today's 7h 35m = 148h 20m
    },
    'BNR-MGR-002': {
      agentId: 'BNR-MGR-002',
      online: false,
      sinceTextIST: '',
      lastLoginTextIST: 'Yesterday, 06:32 PM',
      lastLogoutTextIST: 'Yesterday, 06:32 PM',
      device: 'MacBook Chrome',
      monthlyBaseMinutes: 7650 // 127h 30m
    },
    'BNR-STF-003': {
      agentId: 'BNR-STF-003',
      online: true,
      sinceTextIST: '09:18 AM',
      lastLoginTextIST: 'Today, 09:18 AM',
      lastLogoutTextIST: '05:30 PM',
      device: 'Office Desktop',
      monthlyBaseMinutes: 7920 // 132h 00m
    },
    'BNR-AGT-101': {
      agentId: 'BNR-AGT-101',
      online: false,
      sinceTextIST: '',
      lastLoginTextIST: 'Oct 30, 2026, 07:21 PM',
      lastLogoutTextIST: 'Oct 30, 2026, 07:21 PM',
      device: 'Android Mobile',
      monthlyBaseMinutes: 6840 // 114h 00m
    },
    'BNR-DIS-999': {
      agentId: 'BNR-DIS-999',
      online: false,
      sinceTextIST: '',
      lastLoginTextIST: 'Sep 15, 2026, 05:00 PM',
      lastLogoutTextIST: 'Sep 15, 2026, 05:00 PM',
      device: 'Suspended',
      monthlyBaseMinutes: 0
    }
  };

  return { sessions, activities, presence };
}

const attendanceFileStore = require('./persistence_adapter.js').createJsonFileStore({
  filePath: STORE_PATH,
  validate: value => Boolean(
    value &&
    typeof value === 'object' &&
    Array.isArray(value.sessions) &&
    Array.isArray(value.activities) &&
    value.presence &&
    typeof value.presence === 'object'
  )
});

function loadAttendanceStore() {
  // Missing file: initialize once. Malformed or invalid existing data throws
  // instead of silently replacing employee attendance with demo records.
  const existing = attendanceFileStore.read(null);
  if (existing !== null) return existing;

  const initial = createInitialAttendanceStore();
  attendanceFileStore.write(initial);
  return initial;
}

function saveAttendanceStore(store) {
  try {
    return attendanceFileStore.write(store);
  } catch (e) {
    console.error('Attendance store write failed:', e.message);
    return false;
  }
}

let attendanceStore = loadAttendanceStore();

// Sweep expired sessions so time after session expiry is never counted
function sweepExpiredSessions(nowMs = Date.now()) {
  let mutated = false;
  attendanceStore.sessions.forEach(s => {
    if (s.status === 'ACTIVE') {
      const lastHb = Number(s.lastHeartbeatMs) || Number(s.loginAtMs) || nowMs;
      if (nowMs - lastHb > SESSION_EXPIRY_MS) {
        s.logoutAtMs = lastHb;
        s.logoutTimeIST = formatISTTime(lastHb);
        s.durationMinutes = Math.max(0, Math.round((s.logoutAtMs - s.loginAtMs) / 60000));
        s.status = 'EXPIRED';
        if (attendanceStore.presence[s.agentId]) {
          attendanceStore.presence[s.agentId].online = false;
          attendanceStore.presence[s.agentId].lastLoginTextIST = `${s.dateKey === formatISTDateKey(nowMs) ? 'Today' : s.dateKey}, ${s.logoutTimeIST}`;
        }
        mutated = true;
      }
    }
  });
  if (mutated) {
    saveAttendanceStore(attendanceStore);
  }
}

// Non-overlapping interval merger for accurate daily working hours (excludes breaks & expired time)
function calculateDayWorkingStats(sessionsForDay, nowMs = Date.now()) {
  if (!Array.isArray(sessionsForDay) || sessionsForDay.length === 0) {
    return {
      totalMinutes: 0,
      totalHoursFormatted: '0h 00m',
      sessionCount: 0,
      firstLoginIST: '—',
      lastLogoutIST: '—',
      sessions: []
    };
  }

  const sorted = [...sessionsForDay].sort((a, b) => (a.loginAtMs || 0) - (b.loginAtMs || 0));
  const intervals = [];

  const normalizedSessions = sorted.map(s => {
    const startMs = Number(s.loginAtMs) || nowMs;
    let endMs = Number(s.logoutAtMs) || 0;
    if (s.status === 'ACTIVE' || !endMs) {
      const lastHb = Number(s.lastHeartbeatMs) || startMs;
      endMs = Math.min(nowMs, lastHb + SESSION_EXPIRY_MS);
    }
    if (endMs < startMs) endMs = startMs;
    const durMins = Math.max(0, Math.round((endMs - startMs) / 60000));
    if (endMs > startMs) {
      intervals.push([startMs, endMs]);
    }
    return {
      sessionId: s.sessionId,
      agentId: s.agentId,
      dateKey: s.dateKey,
      loginAtMs: startMs,
      loginTimeIST: s.loginTimeIST || formatISTTime(startMs),
      logoutAtMs: s.status === 'ACTIVE' ? null : endMs,
      logoutTimeIST: s.status === 'ACTIVE' ? 'Active Now' : (s.logoutTimeIST || formatISTTime(endMs)),
      durationMinutes: durMins,
      durationFormatted: formatMinutesToHoursText(durMins),
      status: s.status,
      device: s.device || 'Web Portal'
    };
  });

  // Merge overlapping intervals so duplicate/overlapping sessions are never double-counted
  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const iv of intervals) {
    if (merged.length === 0) {
      merged.push([iv[0], iv[1]]);
    } else {
      const prev = merged[merged.length - 1];
      if (iv[0] <= prev[1]) {
        prev[1] = Math.max(prev[1], iv[1]);
      } else {
        merged.push([iv[0], iv[1]]);
      }
    }
  }

  let totalMinutes = 0;
  for (const iv of merged) {
    totalMinutes += Math.max(0, Math.round((iv[1] - iv[0]) / 60000));
  }

  const firstLoginIST = normalizedSessions[0]?.loginTimeIST || '—';
  const lastSess = normalizedSessions[normalizedSessions.length - 1];
  const lastLogoutIST = lastSess ? (lastSess.status === 'ACTIVE' ? 'Active Now' : lastSess.logoutTimeIST) : '—';

  return {
    totalMinutes,
    totalHoursFormatted: formatMinutesToHoursText(totalMinutes),
    sessionCount: normalizedSessions.length,
    firstLoginIST,
    lastLogoutIST,
    sessions: normalizedSessions
  };
}

async function canViewPrivateEmployeeData(requesterRole, requesterId, targetAgentId) {
  const normalizeRole = value => String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const r = normalizeRole(requesterRole);
  if (r === 'root_admin' || r === 'admin') return true;
  const requester = String(requesterId || '').trim();
  const target = String(targetAgentId || '').trim();
  if (!requester || !target) return false;
  if (requester === target) return true;

  // Resolve both identities from the durable employee store; never trust
  // client-supplied role/team fields for private attendance authorization.
  const [viewerAccount, targetAccount] = await Promise.all([
    authStore.getAccountDurable(requester),
    authStore.getAccountDurable(target)
  ]);
  if (!viewerAccount || !targetAccount || viewerAccount.status !== 'ACTIVE' || targetAccount.status !== 'ACTIVE') return false;

  const associateRoles = new Set(['STAFF','SALES_AGENT','AGENT','ASSOCIATE']);
  const targetRole = String(targetAccount.role || '').toUpperCase().replace(/[\s-]+/g, '_');
  if (!associateRoles.has(targetRole)) return false;
  if (r === 'manager') return String(viewerAccount.role || '').toUpperCase() === 'MANAGER';

  const viewerRole = String(viewerAccount.role || '').toUpperCase().replace(/[\s-]+/g, '_');
  if (!associateRoles.has(viewerRole)) return false;

  const managerRefs = ['managerId','manager_id','reportingManagerId','reportingToId','supervisorId','teamLeadId','assignedManagerId','managerEmployeeId'];
  const managerNameRefs = ['managerName','reportingManager','reportingTo','supervisorName'];
  const teamKey = account => {
    for (const key of managerRefs) {
      const value = String(account[key] || '').trim().toLowerCase();
      if (value) return value;
    }
    for (const key of managerNameRefs) {
      const value = String(account[key] || '').trim().toLowerCase();
      if (value) return value;
    }
    return '';
  };
  const viewerTeam = teamKey(viewerAccount);
  const targetTeam = teamKey(targetAccount);
  return !!viewerTeam && viewerTeam === targetTeam;
}

function safeServeFile(filePath, res, headers) {
  try {
    const stream = fs.createReadStream(filePath);
    stream.on('error', (err) => {
      console.warn('Stream read notice:', err.message);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
      }
      res.end();
    });
    res.writeHead(200, headers);
    stream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
    }
    res.end('Internal Server Error');
  }
}

// ============================================================================
// SECURE SERVER-SIDE AUTHENTICATION & AUTHORIZATION MIDDLEWARE
// ============================================================================
function getAuthTokenFromReq(req) {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader) {
    const parts = authHeader.split(' ');
    if (parts.length === 2 && /^bearer$/i.test(parts[0])) {
      return parts[1].trim();
    }
  }
  const cookieHeader = req.headers['cookie'] || '';
  if (cookieHeader) {
    const match = cookieHeader.match(/bnr_session=([^;]+)/);
    if (match) return match[1].trim();
  }
  if (req.headers['x-session-token']) {
    return String(req.headers['x-session-token']).trim();
  }
  return null;
}

async function getAuthenticatedSession(req) {
  const token = getAuthTokenFromReq(req);
  return await authStore.getSession(token);
}

async function requireAuthenticatedSession(req, res) {
  const session = await getAuthenticatedSession(req);
  if (!session) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Authentication required. Please log in.' }));
    return null;
  }
  return session;
}

async function requireAdminSession(req, res) {
  const session = await getAuthenticatedSession(req);
  if (!session) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Authentication required. Please log in.' }));
    return null;
  }
  const roleUpper = String(session.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (roleUpper === 'ADMIN' || roleUpper === 'ROOT_ADMIN') return session;

  // The immutable Root Admin account is the final authority when an older
  // persisted session carries a stale/non-canonical role label. Verify the
  // account from the server-side employee store; never trust a client role.
  const sessionUserId = String(session.agentId || session.user?.id || '').trim();
  const sessionEmail = String(session.user?.email || '').trim().toLowerCase();
  let rootAdminAccount = null;

  // Resolve by the session's immutable account ID first, then its verified
  // email. This handles older sessions whose agentId differs from the
  // canonical employee ID while still requiring the exact Root Admin record.
  if (sessionUserId) rootAdminAccount = await authStore.getAccountDurable(sessionUserId);
  if (!rootAdminAccount && sessionEmail) rootAdminAccount = await authStore.getAccountDurable(sessionEmail);

  const canonicalId = String(rootAdminAccount?.id || '').trim().toUpperCase();
  const accountRole = String(rootAdminAccount?.role || '').trim().toUpperCase();
  const accountEmail = String(rootAdminAccount?.email || '').trim().toLowerCase();
  if (
    rootAdminAccount &&
    canonicalId === 'BNR-ADM-001' &&
    rootAdminAccount.status === 'ACTIVE' &&
    accountRole === 'ADMIN' &&
    (!sessionEmail || !accountEmail || sessionEmail === accountEmail)
  ) {
    return { ...session, agentId: rootAdminAccount.id, role: rootAdminAccount.role };
  }

  res.writeHead(403, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'Access Denied: Root Admin authorization required.' }));
  return null;
}

// In-memory OTP request throttling for the development service. The counters
// are intentionally separate from account data and contain no OTP or password.
const passwordResetRequestLimits = new Map();
// Employee ID registration is deliberately public: no login, device, IP,
// allowlist, or per-IP registration permission gate is applied here.
function allowPasswordResetRequest(req, identifier) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  for (const [key, value] of passwordResetRequestLimits) {
    if (now - value.startedAt >= windowMs) passwordResetRequestLimits.delete(key);
  }
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = forwarded || req.socket?.remoteAddress || 'unknown';
  const normalizedIdentifier = String(identifier || '').trim().toLowerCase();
  const keys = [
    'ip:' + crypto.createHash('sha256').update(ip).digest('hex'),
    'account:' + crypto.createHash('sha256').update(normalizedIdentifier).digest('hex')
  ];
  const limits = [5, 3];
  for (let i = 0; i < keys.length; i++) {
    const entry = passwordResetRequestLimits.get(keys[i]);
    if (entry && entry.count >= limits[i]) return false;
  }
  for (let i = 0; i < keys.length; i++) {
    const entry = passwordResetRequestLimits.get(keys[i]) || { startedAt: now, count: 0 };
    entry.count += 1;
    passwordResetRequestLimits.set(keys[i], entry);
  }
  return true;
}

// Remove a newly-created employee and its credential row whenever the Admin email
// was not accepted. Verify absence by immutable ID; retry one transient storage failure.
async function rollbackEmployeeCreationSafely(result, logPrefix) {
  const employee = result && result.employee;
  if (!employee || !employee.id || !employee.email) {
    return { success: false, error: 'New employee identity is unavailable for safe cleanup.' };
  }

  let lastError = 'Employee cleanup could not be confirmed.';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const rollback = await authStore.rollbackNewEmployeeAccountDurable(employee.id, employee.email);
      if (rollback && rollback.success) return { success: true };
      lastError = rollback && rollback.error ? rollback.error : lastError;
    } catch (error) {
      lastError = String(error && error.message ? error.message : 'Unknown cleanup error').slice(0, 220);
      console.warn('[' + logPrefix + '_ROLLBACK_ATTEMPT_FAILED]', 'attempt ' + attempt + ':', lastError);
    }

    try {
      const remaining = await authStore.getAccountDurable(employee.id);
      if (!remaining) return { success: true, alreadyAbsent: true };
      lastError = 'Employee record still exists after cleanup attempt ' + attempt + '.';
    } catch (verifyError) {
      lastError = String(verifyError && verifyError.message ? verifyError.message : 'Cleanup verification failed').slice(0, 220);
      console.warn('[' + logPrefix + '_ROLLBACK_VERIFY_FAILED]', lastError);
    }
  }

  console.error('[' + logPrefix + '_ROLLBACK_UNCONFIRMED]', lastError);
  return { success: false, error: lastError };
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = url.parse(req.url || '/', true);
    let pathname = '/';
    try {
      pathname = decodeURIComponent(parsedUrl.pathname || '/');
    } catch (e) {
      pathname = parsedUrl.pathname || '/';
    }

    // Security & CORS headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');

    const origin = req.headers.origin || '';
    const allowedOrigins = new Set([
      'https://bombaynestrealities.com',
      'https://www.bombaynestrealities.com',
      'https://crm.bombaynestrealities.com',
      'https://bnr-crm-development-preview.onrender.com'
    ]);
    if (process.env.NODE_ENV !== 'production') {
      allowedOrigins.add('http://localhost:3000');
      allowedOrigins.add('http://127.0.0.1:3000');
    }
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE, PATCH');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Session-Token');
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Handle health check
    if (pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', brand: 'Bombay Nest Realities', mode: 'web_preview', timezone: 'Asia/Kolkata' }));
      return;
    }

    if (pathname === '/api/auth/session' && req.method === 'GET') {
      const session = await getAuthenticatedSession(req);
      if (!session) { res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: false })); return; }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, user: session.user, role: session.role })); return;
    }

    // Admin-only, read-only reconciliation preview. Supplied snapshots are analyzed in memory only.
    if (pathname === '/api/leads/reconciliation-preview' && req.method === 'POST') {
      await handleLeadReconciliationPreview(req, res, {
        requireAdminSession,
        buildPreview: buildLeadReconciliationPreview,
        loadCentralSnapshot: loadCentralLeadSnapshot,
        maxBytes: 1024 * 1024
      });
      return;
    }

    // Admin-only metadata report download; the report intentionally excludes contact details and raw lead payloads.
    if (pathname === '/api/leads/reconciliation-report' && req.method === 'POST') {
      await handleLeadReconciliationPreview(req, res, {
        requireAdminSession,
        buildPreview: buildLeadReconciliationPreview,
        loadCentralSnapshot: loadCentralLeadSnapshot,
        reportBuilder: buildSafeLeadReconciliationReport,
        responseMode: 'report',
        maxBytes: 1024 * 1024
      });
      return;
    }

    // Canonical lead API is isolated from the legacy localStorage workflow until a separately approved cutover.
    if (pathname !== '/api/leads/assignments' && pathname !== '/api/leads/reconciliation-preview' && pathname !== '/api/leads/reconciliation-report' && (pathname === '/api/leads' || /^\/api\/leads\/[^/]+$/.test(pathname)) &&
        ['GET', 'POST', 'PATCH'].includes(req.method)) {
      const canonicalSession = await requireAuthenticatedSession(req, res);
      if (!canonicalSession) return;
      if (req.method === 'GET') {
        await canonicalLeadApi.handle({ method: req.method, body: {} }, res, canonicalSession, pathname, req.headers);
        return;
      }
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 32000) req.destroy();
      });
      req.on('end', async () => {
        let payload = {};
        try {
          if (body) payload = JSON.parse(body);
        } catch (error) {
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid JSON request body.' }));
          return;
        }
        await canonicalLeadApi.handle(
          { method: req.method, body: payload },
          res,
          canonicalSession,
          pathname,
          req.headers
        );
      });
      return;
    }

    // Central, private tombstones prevent deleted CRM records from reappearing across devices.
    if (pathname === '/api/deleted-records' && req.method === 'GET') {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      try {
        const supabaseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
        const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
        if (!supabaseUrl || !serviceKey) throw new Error('Deletion history storage is not configured.');
        const records = [];
        const pageSize = 1000;
        for (let offset = 0; ; offset += pageSize) {
          const response = await fetch(supabaseUrl + '/rest/v1/bnr_deleted_record_tombstones?select=record_type,record_id&order=deleted_at.asc&limit=' + pageSize + '&offset=' + offset, {
            method: 'GET',
            headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, Accept: 'application/json' }
          });
          const raw = await response.text();
          if (!response.ok) throw new Error('Supabase read failed (' + response.status + '): ' + raw.slice(0, 180));
          const page = raw ? JSON.parse(raw) : [];
          if (!Array.isArray(page)) throw new Error('Supabase returned an invalid deletion history page.');
          records.push(...page);
          if (page.length < pageSize) break;
        }
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true, records }));
      } catch (error) {
        console.warn('Central deletion history could not be loaded:', error.message);
        res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'Central deletion history is temporarily unavailable.' }));
      }
      return;
    }

    if (pathname === '/api/deleted-records' && req.method === 'POST') {
      const deleteSession = await requireAuthenticatedSession(req, res);
      if (!deleteSession) return;
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 256 * 1024) req.destroy(); });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const recordType = String(payload.recordType || '').trim().toLowerCase();
          const permissions = await bnrControl.get();
          const allowed = recordType === 'lead' ? bnrControl.can(deleteSession, permissions, 'leads', 'delete') : (['ADMIN','ROOT_ADMIN'].includes(String(deleteSession.role||'').toUpperCase().replace(/[\s-]+/g,'_')));
          if (!allowed) { res.writeHead(403, {'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify({ok:false,error:'Access denied: delete permission is not enabled for your account.'})); return; }
          const ids = Array.isArray(payload.ids) ? [...new Set(payload.ids.map(id => String(id || '').trim()).filter(Boolean))] : [];
          if (!['lead', 'property', 'team'].includes(recordType) || !ids.length || ids.length > 5000 || ids.some(id => id.length > 180)) {
            res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ ok: false, error: 'Provide a valid record type and between 1 and 5000 record IDs.' }));
            return;
          }
          const supabaseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
          const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
          if (!supabaseUrl || !serviceKey) throw new Error('Deletion history storage is not configured.');
          const actorId = String(deleteSession.agentId || deleteSession.user?.id || 'unknown').trim().slice(0, 120);
          const actorName = String(deleteSession.agentName || deleteSession.user?.name || 'Unknown user').trim().slice(0, 120);
          const rows = ids.map(recordId => ({ record_type: recordType, record_id: recordId, deleted_by: actorId, deleted_by_name: actorName }));
          const response = await fetch(supabaseUrl + '/rest/v1/bnr_deleted_record_tombstones?on_conflict=record_type,record_id', {
            method: 'POST',
            headers: {
              apikey: serviceKey,
              Authorization: 'Bearer ' + serviceKey,
              'Content-Type': 'application/json',
              Accept: 'application/json',
              Prefer: 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify(rows)
          });
          const raw = await response.text();
          if (!response.ok) throw new Error('Supabase write failed (' + response.status + '): ' + raw.slice(0, 180));
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, savedCount: ids.length }));
        } catch (error) {
          console.warn('Central deletion history write failed:', error.message);
          res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: 'Deletion history could not be saved centrally.' }));
        }
      });
      return;
    }

    // Schedule site-visit reminders centrally; recipients are resolved from trusted server-side accounts.
    if (pathname === '/api/notifications/site-visit' && req.method === 'POST') {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 12000) req.destroy(); });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const visitAt = new Date(payload.visitAt);
          const agentId = String(payload.agentId || '').trim();
          const leadId = String(payload.leadId || '').trim();
          if (!leadId || !agentId || !Number.isFinite(visitAt.getTime()) || visitAt.getTime() <= Date.now()) {
            res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ ok: false, error: 'Select an associate and a future visit date/time.' }));
            return;
          }
          const employees = await authStore.listEmployeeAccountsDurable();
          const actorId = String(session.agentId || session.user?.id || '').trim();
          const actorRole = String(session.role || session.user?.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
          const isManagement = ['ADMIN', 'ROOT_ADMIN', 'MANAGER'].includes(actorRole);
          const isAssociate = ['ASSOCIATE', 'SALES_AGENT', 'AGENT', 'STAFF'].includes(actorRole);

          // Associates may schedule only for themselves. Admin/Manager may
          // schedule for any active associate. Identity and role come solely
          // from the server-side session, never from request payload fields.
          if (!actorId || (!isManagement && (!isAssociate || agentId !== actorId))) {
            res.writeHead(403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ ok: false, error: 'You are not authorized to schedule a site visit for this associate.' }));
            return;
          }

          const associate = employees.find(x => {
            const targetRole = String(x.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
            const targetIsAssociate = ['ASSOCIATE', 'SALES_AGENT', 'AGENT', 'STAFF'].includes(targetRole);
            return String(x.id) === agentId &&
              String(x.status || 'ACTIVE').toUpperCase() === 'ACTIVE' &&
              targetIsAssociate;
          });
          if (!associate) {
            res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ ok: false, error: 'The selected associate is not an active associate account.' }));
            return;
          }
          // Deterministic lifecycle identity makes client retries/double-submits idempotent.
          // The same lead + associate + visit timestamp always maps to the same action/reminder keys.
          const lifecycleDigest = crypto.createHash('sha256').update([leadId, agentId, visitAt.toISOString()].join('|')).digest('hex').slice(0, 40);
          const lifecycleId = 'visit_' + lifecycleDigest;
          const actionId = 'la_' + lifecycleId;
          await notificationEngine.createLeadActionRecord({
            id: actionId, lead_id: leadId, activity_type: 'SITE_VISIT',
            title: String(payload.title || ('Site Visit: ' + String(payload.clientName || payload.leadId || 'Lead'))).slice(0, 240),
            assigned_to: agentId, assigned_name: String(associate.name || ''),
            created_by: actorId, created_by_name: String(session.user?.name || 'Team member'),
            due_at: visitAt.toISOString(), activity_data: { lifecycleId, clientName: String(payload.clientName || ''), notes: String(payload.notes || '') }
          });
          const management = employees.filter(x => {
            const role = String(x.role || '').toUpperCase().replace(/[\s-]+/g, '_');
            return ['ADMIN','ROOT_ADMIN','MANAGER'].includes(role) && String(x.status || 'ACTIVE').toUpperCase() === 'ACTIVE';
          });
          const associateRecipient = { id: associate.id, role: associate.role || 'ASSOCIATE' };
          const managerRecipients = management.map(x => ({ id: x.id, role: x.role }));
          const steps = [
            { key: '24h', offset: 24 * 60 * 60 * 1000, severity: 'REMINDER', title: 'Site visit tomorrow', body: 'Please review and confirm the scheduled site visit.' },
            { key: '3h', offset: 3 * 60 * 60 * 1000, severity: 'REMINDER', title: 'Site visit in 3 hours', body: 'Please confirm you are prepared for the site visit.' },
            { key: '1h', offset: 60 * 60 * 1000, severity: 'IMPORTANT', title: 'Site visit in 1 hour', body: 'Confirmation is required. Management will be notified if this remains pending.' },
            { key: 'visit', offset: 0, severity: 'CRITICAL', title: 'Site visit is due now', body: 'Update the visit status now. This reminder remains open until action is submitted.' }
          ];
          let scheduled = 0;
          for (const step of steps) {
            const scheduledAt = new Date(visitAt.getTime() - step.offset);
            if (scheduledAt.getTime() <= Date.now()) continue;
            const recipients = step.key === '1h' || step.key === 'visit'
              ? [associateRecipient, ...managerRecipients]
              : [associateRecipient];
            const uniqueRecipients = Array.from(new Map(recipients.map(x => [String(x.id), x])).values());
            const rows = await notificationEngine.createForRecipients({
              eventKey: lifecycleId + '.' + step.key,
              recipients: uniqueRecipients,
              title: step.title,
              body: step.body,
              category: 'SITE_VISIT',
              severity: step.severity,
              actionRequired: true,
              scheduledAt: scheduledAt.toISOString(),
              dueAt: visitAt.toISOString(),
              metadata: {
                lifecycleId,
                leadActionId: actionId,
                targetTab: 'leads',
                leadId,
                visitAt: visitAt.toISOString(),
                step: step.key,
                associateId: agentId,
                associateName: String(associate.name || '')
              }
            });
            scheduled += rows.length;
          }
          res.writeHead(201, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, lifecycleId, actionId, scheduled }));
        } catch (error) {
          console.warn('Site visit reminder scheduling failed:', error.message);
          res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: 'Reminder scheduling is unavailable until central notification storage is configured.' }));
        }
      });
      return;
    }

    // Central notification inbox. Identity and role always come from the server session.
    if (pathname === '/api/notifications/push-key' && req.method === 'GET') {
      try {
        const keys = notificationEngine.pushDelivery.vapidKeys();
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true, publicKey: keys.publicKey.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_') }));
      } catch (error) {
        console.warn('Phone push public key unavailable:', error.message);
        res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'Phone push is not configured on the server yet.' }));
      }
      return;
    }

    if (pathname === '/api/notifications/push-subscription' && req.method === 'POST') {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      const userId = String(session.agentId || session.user?.id || '').trim();
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 16000) req.destroy(); });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          await notificationEngine.savePushSubscription(userId, payload.subscription, payload.deviceLabel);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true }));
        } catch (error) {
          console.warn('Push subscription could not be saved:', error.message);
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: 'Phone notification registration could not be saved.' }));
        }
      });
      return;
    }

    if (pathname === '/api/notifications/push-subscription' && req.method === 'DELETE') {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      const userId = String(session.agentId || session.user?.id || '').trim();
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 4000) req.destroy(); });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          await notificationEngine.removePushSubscriptionForEmployee(userId, payload.endpoint);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true }));
        } catch (error) {
          console.warn('Push subscription could not be disabled:', error.message);
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: 'This device notification connection could not be disabled.' }));
        }
      });
      return;
    }

    if (pathname === '/api/notifications' && req.method === 'GET') {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      const userId = String(session.agentId || session.user?.id || '').trim();
      try {
        const notifications = await notificationEngine.listForUser(userId, parsedUrl.query.limit);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true, notifications }));
      } catch (error) {
        console.warn('Central notification inbox unavailable:', error.message);
        res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'Central notification storage is not ready.' }));
      }
      return;
    }

    // Persistent lead-action lifecycle: assignment, reminders and completion are server-authoritative.
    if (pathname === '/api/lead-actions' && (req.method === 'POST' || req.method === 'GET')) {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 16000) req.destroy(); });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const actorId = String(session.agentId || session.user?.id || '').trim();
          const actorName = String(session.agentName || session.user?.name || 'Team member').trim();
          const role = String(session.role || session.user?.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
          const isManagement = ['ADMIN','ROOT_ADMIN','MANAGER'].includes(role);
          const supabaseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
          const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
          if (!supabaseUrl || !serviceKey) throw new Error('Lead action storage is not configured.');
          const dbRequest = async (table, method, query, data) => {
            const response = await fetch(supabaseUrl + '/rest/v1/' + table + (query || ''), {
              method, headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey,
                'Content-Type': 'application/json', Accept: 'application/json', Prefer: 'return=representation' },
              ...(data ? { body: JSON.stringify(data) } : {})
            });
            const raw = await response.text();
            if (!response.ok) throw new Error('Lead action storage failed (' + response.status + '): ' + raw.slice(0, 220));
            return raw ? JSON.parse(raw) : [];
          };

          if (req.method === 'GET') {
            const query = isManagement
              ? '?select=*&order=created_at.desc&limit=200'
              : '?select=*&assigned_to=eq.' + encodeURIComponent(actorId) + '&order=created_at.desc&limit=200';
            const actions = await dbRequest('bnr_lead_actions', 'GET', query);
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ ok: true, actions }));
            return;
          }

          if (String(payload.action || '').toUpperCase() === 'CONFIRM_LEAD_UPDATE') {
            const leadId = String(payload.leadId || '').trim();
            const oldStage = String(payload.oldStage || '').trim().slice(0, 60);
            const newStage = String(payload.newStage || '').trim().slice(0, 60);
            const clientName = String(payload.clientName || '').trim().slice(0, 180);
            if (!leadId || !newStage) throw new Error('Lead and updated stage are required.');
            const leadAssignments = await dbRequest('lead_assignments', 'GET',
              '?select=assignee_id&lead_id=eq.' + encodeURIComponent(leadId) + '&limit=1');
            if (leadAssignments.length &&
                String(leadAssignments[0].assignee_id || '') !== actorId && !isManagement) {
              res.writeHead(403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
              res.end(JSON.stringify({ ok: false, error: 'Only the assigned associate or management can update this lead.' }));
              return;
            }
            const stageOrder = ['NEW', 'CONTACTED', 'INTERESTED', 'NEGOTIATION', 'SITE_VISIT', 'CONVERTED'];
            const normalizedNewStage = newStage.toUpperCase();
            const requestedStageIndex = stageOrder.indexOf(normalizedNewStage);
            if (requestedStageIndex < 0) throw new Error('Unsupported lead stage.');
            const latestStageRows = await dbRequest('bnr_lead_actions', 'GET',
              '?select=activity_type,activity_data,created_at&lead_id=eq.' + encodeURIComponent(leadId) +
              '&activity_type=in.(STAGE_UPDATE,STAGE_RESET)&order=created_at.desc&limit=1');
            const latestStageData = latestStageRows[0]?.activity_data || {};
            const canonicalCurrentStage = String(
              latestStageRows.length
                ? (latestStageRows[0].activity_type === 'STAGE_RESET' ? 'NEW' : (latestStageData.newStage || 'NEW'))
                : (oldStage || 'NEW')
            ).toUpperCase();
            const currentStageIndex = stageOrder.indexOf(canonicalCurrentStage);
            if (currentStageIndex < 0) throw new Error('Current lead stage is invalid. Ask management to review this lead.');
            if (requestedStageIndex <= currentStageIndex) {
              res.writeHead(409, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
              res.end(JSON.stringify({ ok: false, error: requestedStageIndex === currentStageIndex
                ? 'This lead is already at that stage.'
                : 'Lead stages can only move forward. Only Admin or Manager can reassign the lead to restart its cycle.' }));
              return;
            }
            const completedAt = new Date();
            let completedActions = 0;
            // First-contact is confirmed only by real progress beyond NEW. A stage reset or
            // an attempted return to NEW must never complete the first-contact reminder.
            if (normalizedNewStage !== 'NEW') {
              const assignedOwnerId = String(leadAssignments[0]?.assignee_id || actorId);
              const pending = await dbRequest('bnr_lead_actions', 'GET',
                '?select=*&lead_id=eq.' + encodeURIComponent(leadId) + '&activity_type=eq.FIRST_CONTACT&assigned_to=eq.' +
                encodeURIComponent(assignedOwnerId) + '&status=eq.PENDING&limit=100');
              for (const action of pending) {
                const updated = await dbRequest('bnr_lead_actions', 'PATCH',
                  '?id=eq.' + encodeURIComponent(action.id) + '&assigned_to=eq.' +
                  encodeURIComponent(assignedOwnerId) + '&status=eq.PENDING',
                  { status: 'COMPLETED',
                    completion_note: ('First contact confirmed by lead progress: ' + canonicalCurrentStage + ' → ' + normalizedNewStage).slice(0, 1000),
                    completed_at: completedAt.toISOString(), completed_by: actorId,
                    updated_at: completedAt.toISOString() });
                if (updated.length) {
                  completedActions++;
                  await notificationEngine.completeLeadActionLifecycle(action.id, completedAt);
                }
              }
            }
            const stageActionId = 'la_stage_' + crypto.randomUUID();
            const stageAction = {
              id: stageActionId, lead_id: leadId, activity_type: 'STAGE_UPDATE',
              title: 'Lead stage updated: ' + (oldStage || 'Previous stage') + ' → ' + newStage,
              assigned_to: actorId, assigned_name: actorName,
              created_by: actorId, created_by_name: actorName,
              due_at: completedAt.toISOString(), status: 'COMPLETED',
              completion_note: 'Lead Action Update confirmed by the assigned user.',
              completed_at: completedAt.toISOString(), completed_by: actorId,
              activity_data: { clientName, oldStage, newStage, source: 'LEAD_DOSSIER_STAGE_UPDATE' },
              created_at: completedAt.toISOString(), updated_at: completedAt.toISOString()
            };
            const savedStageAction = await dbRequest('bnr_lead_actions', 'POST', '', stageAction);
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({
              ok: true, action: savedStageAction[0] || stageAction,
              completedActions, notificationsCompleted: true
            }));
            return;
          }

          if (String(payload.action || '').toUpperCase() === 'COMPLETE') {
            const actionId = String(payload.id || '').trim();
            const note = String(payload.completionNote || '').trim().slice(0, 1000);
            if (!actionId || !note) throw new Error('A completion note is required.');
            const existing = await dbRequest('bnr_lead_actions', 'GET',
              '?select=*&id=eq.' + encodeURIComponent(actionId) + '&limit=1');
            if (!existing.length) throw new Error('Lead action was not found.');
            const action = existing[0];
            if (String(action.assigned_to) !== actorId) {
              res.writeHead(403, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'Only the assigned employee can complete this lead action.' }));
              return;
            }
            if (action.status === 'COMPLETED') {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: true, action, alreadyCompleted: true }));
              return;
            }
            const completedAt = new Date();
            const updated = await dbRequest('bnr_lead_actions', 'PATCH',
              '?id=eq.' + encodeURIComponent(actionId) + '&assigned_to=eq.' + encodeURIComponent(actorId) + '&status=eq.PENDING',
              { status: 'COMPLETED', completion_note: note, completed_at: completedAt.toISOString(),
                completed_by: actorId, updated_at: completedAt.toISOString() });
            if (!updated.length) throw new Error('Lead action could not be completed.');
            await notificationEngine.completeLeadActionLifecycle(actionId, completedAt);
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ ok: true, action: updated[0], notificationsCompleted: true }));
            return;
          }

          const leadId = String(payload.leadId || '').trim();
          const title = String(payload.title || '').trim().slice(0, 240);
          const activityType = String(payload.activityType || 'FOLLOW_UP').trim().toUpperCase().slice(0, 40);
          const assignedTo = String(payload.assignedTo || actorId).trim();
          const dueAt = payload.dueAt ? new Date(payload.dueAt) : new Date(Date.now() + 30 * 60 * 1000);
          if (!actorId || !leadId || !title || !assignedTo || !Number.isFinite(dueAt.getTime())) {
            throw new Error('Lead, action title, assignee and a valid due date are required.');
          }
          if (!isManagement && assignedTo !== actorId) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Associates can create lead actions only for themselves.' }));
            return;
          }
          const employees = await authStore.listEmployeeAccountsDurable();
          const assignee = employees.find(x => String(x.id) === assignedTo &&
            String(x.status || 'ACTIVE').toUpperCase() === 'ACTIVE');
          if (!assignee) throw new Error('The selected active employee account was not found.');
          const actionId = String(payload.id || ('la_' + crypto.randomUUID())).replace(/[^a-zA-Z0-9_.:-]/g, '').slice(0, 150);
          const now = new Date();
          const row = {
            id: actionId, lead_id: leadId, activity_type: activityType, title,
            assigned_to: assignedTo, assigned_name: String(assignee.name || ''),
            created_by: actorId, created_by_name: actorName,
            due_at: dueAt.toISOString(), status: 'PENDING',
            activity_data: payload.activityData && typeof payload.activityData === 'object' ? payload.activityData : {},
            created_at: now.toISOString(), updated_at: now.toISOString()
          };
          const existingRows = await dbRequest('bnr_lead_actions', 'GET',
            '?select=*&id=eq.' + encodeURIComponent(actionId) + '&limit=1');
          let saved = existingRows;
          if (!existingRows.length) saved = await dbRequest('bnr_lead_actions', 'POST', '', row);
          let notificationsCreated = 0;
          const notificationRows = await dbRequest('bnr_notifications', 'GET',
            '?select=id&metadata->>leadActionId=eq.' + encodeURIComponent(actionId) + '&limit=1');
          if (!notificationRows.length && String((saved[0] || row).status) === 'PENDING') {
            const recipients = [{ id: assignedTo, role: assignee.role || 'ASSOCIATE' }];
            const notifications = await notificationEngine.createForRecipients({
              eventKey: 'lead-action-' + actionId, recipients,
              title: 'Action Required: ' + title,
              body: 'Lead follow-up is due. Open the linked lead and record the completed activity.',
              category: 'LEAD_ACTION', severity: 'REMINDER', actionRequired: true,
              dueAt: dueAt.toISOString(), nextEscalationAt: dueAt.toISOString(),
              metadata: { lifecycleId: 'lead-action-' + actionId, leadActionId: actionId,
                leadId, targetTab: 'leads', assignedTo, assignedName: String(assignee.name || '') }
            });
            notificationsCreated = notifications.length;
          }
          res.writeHead(201, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, action: saved[0] || row, notificationsCreated }));
        } catch (error) {
          console.warn('Lead action workflow failed:', error.message);
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: error.message || 'Lead action could not be saved.' }));
        }
      });
      return;
    }

    if (pathname === '/api/notifications/action' && req.method === 'POST') {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      const userId = String(session.agentId || session.user?.id || '').trim();
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 6000) req.destroy(); });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const updated = await notificationEngine.updateForUser(payload.notificationId, userId, payload.action);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, notification: updated[0] || null }));
        } catch (error) {
          console.warn('Notification action rejected:', error.message);
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: 'Notification action could not be saved.' }));
        }
      });
      return;
    }

    // Backend permission enforcement for bulk-delete authorization/audit.
    // The authenticated server-side session is authoritative; never trust payload.role.
    // This endpoint does not delete records. The existing client workflow handles its
    // current local selection/deletion behavior separately.
    if (pathname === '/api/bulk-delete' && req.method === 'POST') {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      let permissionPayload = '';
      req.on('data', chunk => { permissionPayload += chunk; if (permissionPayload.length > 1024 * 1024) req.destroy(); });
      req.on('end', async () => {
      let payload;
      try { payload = JSON.parse(permissionPayload || '{}'); } catch (_) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'Invalid request payload'})); return; }
      const moduleName = String(payload.module || '').toLowerCase();
      let isAllowed = false;
      try { const permissions = await bnrControl.get(); isAllowed = bnrControl.can(session, permissions, moduleName === 'leads' ? 'leads' : moduleName, 'delete'); }
      catch (err) { console.error('Bulk-delete permission lookup failed:', err.message); }
      if (!isAllowed) {
        res.writeHead(403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({
          ok: false,
          error: 'FORBIDDEN: Delete permission is not enabled for your account. Ask Admin.'
        }));
        return;
      }

      let body = permissionPayload;
      /* request body was parsed above; do not read the stream twice */
      if (false) req.on('data', chunk => {
        body += chunk;
        if (body.length > 1024 * 1024) {
          res.writeHead(413, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Request payload too large' }));
          req.destroy();
        }
      });
      try {
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({
            ok: true,
            module: String(payload.module || 'unknown').slice(0, 80),
            requestedCount: Array.isArray(payload.ids) ? payload.ids.length : 0,
            authorization: 'approved'
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid request payload' }));
        }
      });
      return;
    }


    // ROOT ADMIN EMAIL-OTP RECOVERY — DEVELOPMENT ONLY
    if (pathname === '/root-admin-recovery' && req.method === 'GET') {
      if (process.env.RENDER_GIT_BRANCH !== 'DEVELOPMENT') { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
      res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BNR Root Admin Recovery</title><style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;background:#07152e;color:#fff;min-height:100vh;display:grid;place-items:center;margin:0;padding:20px}.panel{width:min(460px,100%);background:#102b50;border:1px solid #d9a441;border-radius:18px;padding:24px}h2{color:#f3c66a;margin-top:0}p{line-height:1.5;color:#dbe5f3}input,button{width:100%;padding:14px;margin-top:12px;border-radius:10px;font-size:16px}input{background:#fff;color:#111;border:1px solid #d9a441}button{background:#d9a441;color:#07152e;border:0;font-weight:bold;cursor:pointer}button:disabled{opacity:.6}#result{white-space:pre-wrap;min-height:24px;margin-top:16px}.note{font-size:13px;color:#b8c7da}</style></head><body><main class="panel"><h2>Bombay Nest Realities</h2><p><b>Root Admin password recovery</b><br>Development preview only. A one-time code will be sent to the registered admin mailbox. No employee or inventory data will be changed.</p><button id="send" type="button">Send OTP to admin mailbox</button><input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit email OTP"><input id="pw" type="password" autocomplete="new-password" placeholder="New password (minimum 12 characters)"><input id="pw2" type="password" autocomplete="new-password" placeholder="Confirm new password"><button id="verify" type="button">Verify OTP & set new password</button><p class="note">OTP expires in 10 minutes and allows up to 5 attempts. Choose a unique password and save it securely.</p><p id="result" role="status"></p></main><script>
const result=document.getElementById('result');
const sendButton=document.getElementById('send');
const verifyButton=document.getElementById('verify');
function showResult(message,kind='info'){result.textContent=message;result.style.color=kind==='error'?'#ffb4ab':kind==='success'?'#9be7b0':'#f3c66a';result.setAttribute('role','status');}
async function postJson(endpoint,payload){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),20000);
  try{
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:payload?JSON.stringify(payload):'{}',cache:'no-store',credentials:'same-origin',signal:controller.signal});
    const raw=await response.text();
    let data={};
    try{data=raw?JSON.parse(raw):{};}catch(_){throw new Error('Server returned a non-JSON response (HTTP '+response.status+'). Please contact support; do not keep retrying.');}
    if(!response.ok||data.ok===false)throw new Error((data.message||data.error||'Request failed')+' (HTTP '+response.status+').');
    return data;
  }catch(error){
    if(error.name==='AbortError')throw new Error('Server took longer than 20 seconds. Check the connection before retrying.');
    if(error instanceof TypeError)throw new Error('Could not connect to the recovery service. Check the network and try once.');
    throw error;
  }finally{clearTimeout(timeout);}
}
sendButton.addEventListener('click',async()=>{
  sendButton.disabled=true;showResult('Sending OTP request…');
  try{const data=await postJson('/api/dev/root-admin-recovery/request',null);showResult(data.message||'OTP email accepted by the mail provider. Check Inbox and Spam.','success');}
  catch(error){showResult(error.message,'error');}
  finally{sendButton.disabled=false;}
});
verifyButton.addEventListener('click',async()=>{
  const otp=document.getElementById('otp').value.trim();
  const password=document.getElementById('pw').value;
  const confirmation=document.getElementById('pw2').value;
  if(!/^\\d{6}$/.test(otp)){showResult('Enter all 6 digits of the email OTP.','error');return;}
  if(password.length<12||password.length>128){showResult('New password must be 12–128 characters.','error');return;}
  if(password!==confirmation){showResult('Passwords do not match.','error');return;}
  verifyButton.disabled=true;showResult('Verifying OTP and saving the new password…');
  try{
    const data=await postJson('/api/dev/root-admin-recovery/complete',{otp,newPassword:password});
    showResult(data.message||'Password update confirmed by the server.','success');
    document.getElementById('otp').value='';document.getElementById('pw').value='';document.getElementById('pw2').value='';
  }catch(error){showResult(error.message,'error');}
  finally{verifyButton.disabled=false;}
});
</script></body></html>`);
      return;
    }

    if (pathname === '/api/dev/root-admin-recovery/health' && req.method === 'GET') {
      if (process.env.RENDER_GIT_BRANCH !== 'DEVELOPMENT') { res.writeHead(404); res.end('Not found'); return; }
      const admin = await authStore.getAccountDurable('BNR-ADM-001');
      const adminVerified = !!(admin && String(admin.role).toUpperCase() === 'ADMIN' && admin.status === 'ACTIVE' && String(admin.email).toLowerCase() === 'admin@bombaynestrealities.com');
      const brevo = brevoEmailService.getStatus();
      res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify({
        ok: true,
        environment: 'DEVELOPMENT',
        adminAccountVerified: adminVerified,
        adminPasswordHashPresent: !!(admin && admin.passwordHash),
        mailProviders: {
          brevoConfigured: !!brevo.configured,
          selected: brevo.configured ? 'BREVO' : 'NONE'
        },
        otpActive: !!(global.__bnrRootAdminRecovery && Date.now() <= global.__bnrRootAdminRecovery.expiresAt),
        otpExpiresAt: global.__bnrRootAdminRecovery && Date.now() <= global.__bnrRootAdminRecovery.expiresAt ? new Date(global.__bnrRootAdminRecovery.expiresAt).toISOString() : null
      }));
      return;
    }

    if (pathname === '/api/dev/root-admin-recovery/request' && req.method === 'POST') {
      if (process.env.RENDER_GIT_BRANCH !== 'DEVELOPMENT') { res.writeHead(404); res.end(JSON.stringify({ok:false})); return; }
      const now = Date.now();
      const prior = global.__bnrRootAdminRecovery;
      if (prior && now - prior.lastSentAt < 60000) {
        res.writeHead(429, {'Content-Type':'application/json','Cache-Control':'no-store'});
        res.end(JSON.stringify({ok:false,message:'Please wait 60 seconds before requesting another OTP.'})); return;
      }
      const accounts = await authStore.listEmployeeAccountsDurable();
      const admin = accounts.find(a => a.id === 'BNR-ADM-001' && String(a.role).toUpperCase() === 'ADMIN' && a.status === 'ACTIVE');
      if (!admin || String(admin.email).toLowerCase() !== 'admin@bombaynestrealities.com') {
        res.writeHead(503, {'Content-Type':'application/json','Cache-Control':'no-store'});
        res.end(JSON.stringify({ok:false,message:'Registered Root Admin account could not be verified. No change made.'})); return;
      }
      const otp = String(crypto.randomInt(100000, 1000000));
      const salt = crypto.randomBytes(16).toString('hex');
      const otpHash = crypto.createHash('sha256').update(salt + ':' + otp).digest('hex');
      global.__bnrRootAdminRecovery = { salt, otpHash, expiresAt: now + 10*60*1000, attempts: 0, lastSentAt: now };
      const recoveryEmail = {
        to: 'admin@bombaynestrealities.com',
        subject: '[Bombay Nest Realities] Root Admin Recovery OTP',
        text: 'Your BNR DEVELOPMENT Root Admin recovery code is: ' + otp + '\\n\\nIt expires in 10 minutes and can be used for up to 5 attempts. If you did not request this, ignore this email. No password has been changed.'
      };
      // DEVELOPMENT uses one transactional email provider consistently: Brevo.
      // Brevo is the sole transactional email provider in Development.
      const mailProvider = 'BREVO';
      const mailPromise = brevoEmailService.sendEmail(recoveryEmail);
      mailPromise.then(() => {
        res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'});
        res.end(JSON.stringify({ok:true,message:'OTP email accepted by ' + mailProvider + ' for admin@bombaynestrealities.com. Check Inbox and Spam. The OTP expires in 10 minutes.',provider:mailProvider}));
      }).catch(e => {
        global.__bnrRootAdminRecovery = null;
        console.warn('Root Admin recovery OTP email failed via ' + mailProvider + ':', e.message);
        res.writeHead(502, {'Content-Type':'application/json','Cache-Control':'no-store'});
        res.end(JSON.stringify({ok:false,message:'OTP email could not be sent through ' + mailProvider + '. No password or account data was changed. Check DEVELOPMENT email configuration.'}));
      });
      return;
    }

    if (pathname === '/api/dev/root-admin-recovery/complete' && req.method === 'POST') {
      if (process.env.RENDER_GIT_BRANCH !== 'DEVELOPMENT') { res.writeHead(404); res.end(JSON.stringify({ok:false})); return; }
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 5000) req.destroy(); });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const otp = String(payload.otp || '').trim();
          const newPassword = String(payload.newPassword || '');
          const state = global.__bnrRootAdminRecovery;
          if (!state || Date.now() > state.expiresAt || state.attempts >= 5) {
            global.__bnrRootAdminRecovery = null;
            res.writeHead(410, {'Content-Type':'application/json','Cache-Control':'no-store'});
            res.end(JSON.stringify({ok:false,message:'OTP expired or unavailable. Request a new OTP.'})); return;
          }
          if (!/^\d{6}$/.test(otp) || newPassword.length < 12 || newPassword.length > 128) {
            res.writeHead(400, {'Content-Type':'application/json','Cache-Control':'no-store'});
            res.end(JSON.stringify({ok:false,message:'Enter the 6-digit OTP and a password between 12 and 128 characters.'})); return;
          }
          const suppliedHash = crypto.createHash('sha256').update(state.salt + ':' + otp).digest();
          const expectedHash = Buffer.from(state.otpHash, 'hex');
          if (!crypto.timingSafeEqual(suppliedHash, expectedHash)) {
            state.attempts += 1;
            res.writeHead(401, {'Content-Type':'application/json','Cache-Control':'no-store'});
            res.end(JSON.stringify({ok:false,message:'OTP is incorrect. Remaining attempts: ' + Math.max(0, 5-state.attempts)})); return;
          }
          const saved = await authStore.setPasswordAfterVerifiedRecoveryDurable('BNR-ADM-001', newPassword);
          if (!saved.success) {
            global.__bnrRootAdminRecovery = null;
            res.writeHead(503, {'Content-Type':'application/json','Cache-Control':'no-store'});
            res.end(JSON.stringify({ok:false,message:'Root Admin password could not be saved. Existing credential remains unchanged.'})); return;
          }
          global.__bnrRootAdminRecovery = null;
          const confirmationEmail = {
            to: 'admin@bombaynestrealities.com',
            subject: '[Bombay Nest Realities] Root Admin Password Changed',
            text: 'The Root Admin password for BNR DEVELOPMENT was changed successfully after email OTP verification. If this was not you, secure the mailbox and contact the system administrator.'
          };
          // Keep Root Admin recovery confirmation on the same Brevo transport.
          const confirmationSend = brevoEmailService.sendEmail(confirmationEmail);
          confirmationSend.catch(e => console.warn('Root Admin recovery confirmation email failed:', e.message));
          res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'});
          res.end(JSON.stringify({ok:true,message:'Root Admin DEVELOPMENT password updated successfully. You can now sign in with User ID BNR-ADM-001 and your new password.'}));
        } catch (e) {
          res.writeHead(400, {'Content-Type':'application/json','Cache-Control':'no-store'});
          res.end(JSON.stringify({ok:false,message:'Invalid recovery request. No password was changed.'}));
        }
      });
      return;
    }

    // DEVELOPMENT-ONLY BREVO ACCOUNT AUTH CHECK (no email is sent)
    if (pathname === '/brevo-account-check' && req.method === 'GET') {
      if (process.env.RENDER_GIT_BRANCH !== 'DEVELOPMENT') {
        res.writeHead(404); res.end('Not found'); return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
      res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>BNR Brevo Account Check</title><style>body{font-family:Arial,sans-serif;background:#071f43;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;box-sizing:border-box}.panel{width:min(440px,100%);background:#102d55;border:1px solid #d9a441;border-radius:18px;padding:24px;box-sizing:border-box}h2{color:#f3c66a}input,button{width:100%;box-sizing:border-box;padding:14px;border-radius:10px;margin-top:12px;font-size:16px}input{border:1px solid #d9a441}button{background:#d9a441;border:0;font-weight:bold;color:#071f43}#result{white-space:pre-wrap;line-height:1.5}</style></head><body><main class="panel"><h2>Bombay Nest Realities</h2><p>Brevo API account authentication check. This verifies the configured API key only. It does not send an email or change employee/CRM data.</p><input id="token" type="password" autocomplete="off" placeholder="Development verification code"><button id="check">Verify API key</button><p id="result" role="status"></p></main><script>document.getElementById('check').addEventListener('click',async()=>{const b=document.getElementById('check'),r=document.getElementById('result'),t=document.getElementById('token').value;b.disabled=true;r.textContent='Checking Brevo account authentication…';try{const x=await fetch('/api/dev/brevo-account-check',{method:'POST',headers:{'X-BNR-Test-Token':t}});const j=await x.json();r.textContent=j.message||j.category||'Verification failed';}catch(e){r.textContent='Could not reach the diagnostic service.';}finally{b.disabled=false;}});</script></body></html>`);
      return;
    }

    if (pathname === '/api/dev/brevo-account-check' && req.method === 'POST') {
      if (process.env.RENDER_GIT_BRANCH !== 'DEVELOPMENT') {
        res.writeHead(404); res.end(JSON.stringify({ ok: false, error: 'Not found' })); return;
      }
      const expected = String(process.env.BNR_BREVO_TEST_TOKEN || '');
      const supplied = String(req.headers['x-bnr-test-token'] || '');
      if (!expected || supplied.length !== expected.length || supplied !== expected) {
        res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid or expired verification code.' })); return;
      }
      brevoEmailService.verifyApiKey().then((result) => {
        const message = result.category === 'AUTHENTICATED'
          ? 'Brevo API key is valid. Account authentication passed; no email was sent.'
          : result.category === 'MISSING_KEY'
            ? 'BREVO_API_KEY is not configured on this Development service.'
            : result.category === 'UNAUTHORIZED_KEY'
              ? 'Brevo rejected the configured API key (HTTP 401). No email was sent.'
              : result.category === 'FORBIDDEN'
                ? 'Brevo authenticated the request but denied access (HTTP 403).'
                : 'Brevo account verification returned an unexpected HTTP status.';
        if (res.writableEnded) return;
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: result.valid, ...result, message }));
      }).catch((err) => {
        if (res.writableEnded) return;
        res.writeHead(502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, category: 'NETWORK_ERROR', message: err.message }));
      });
      return;
    }

    // TEMPORARY DEVELOPMENT-ONLY BREVO HTTPS VERIFICATION (single-use token; fixed recipient)
    if (pathname === '/brevo-email-check' && req.method === 'GET') {
      if (process.env.RENDER_GIT_BRANCH !== 'DEVELOPMENT') {
        res.writeHead(404); res.end('Not found'); return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
      res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>BNR Brevo Email Check</title><style>body{font-family:Arial,sans-serif;background:#071f43;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;box-sizing:border-box}.panel{width:min(440px,100%);background:#102d55;border:1px solid #d9a441;border-radius:18px;padding:24px;box-sizing:border-box}h2{color:#f3c66a}input,button{width:100%;box-sizing:border-box;padding:14px;border-radius:10px;margin-top:12px;font-size:16px}input{border:1px solid #d9a441}button{background:#d9a441;border:0;font-weight:bold;color:#071f43}#result{white-space:pre-wrap;line-height:1.5}</style></head><body><main class="panel"><h2>Bombay Nest Realities</h2><p>One-time Brevo HTTPS verification. Sends one test email only to the configured BNR mailbox. No password or employee workflow is triggered.</p><input id="token" type="password" autocomplete="off" placeholder="One-time verification code"><button id="send">Send test email</button><p id="result" role="status"></p></main><script>document.getElementById('send').addEventListener('click',async()=>{const b=document.getElementById('send'),r=document.getElementById('result'),t=document.getElementById('token').value;b.disabled=true;r.textContent='Sending…';try{const x=await fetch('/api/dev/brevo-email-test',{method:'POST',headers:{'X-BNR-Test-Token':t}});const j=await x.json();r.textContent=j.message||j.error||'Request failed';}catch(e){r.textContent='Could not reach the test service.';} });</script></body></html>`);
      return;
    }

    if (pathname === '/api/dev/brevo-email-test' && req.method === 'POST') {
      if (process.env.RENDER_GIT_BRANCH !== 'DEVELOPMENT') {
        res.writeHead(404); res.end(JSON.stringify({ ok: false, error: 'Not found' })); return;
      }
      const expected = String(process.env.BNR_BREVO_TEST_TOKEN || '');
      const supplied = String(req.headers['x-bnr-test-token'] || '');
      if (!expected || supplied.length !== expected.length || supplied !== expected) {
        res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid or expired verification code.' })); return;
      }
      if (global.__bnrBrevoTestUsed) {
        res.writeHead(410, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'This one-time test has already been used.' })); return;
      }
      global.__bnrBrevoTestUsed = true;
      brevoEmailService.sendTestEmail()
        .then(result => {
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, message: 'Brevo accepted the one-time test email for the configured BNR mailbox. Check Inbox and Spam.', result }));
        })
        .catch(err => {
          global.__bnrBrevoTestUsed = false;
          console.warn('Temporary Brevo HTTPS verification failed:', err.message);
          res.writeHead(502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        });
      return;
    }

    // ========================================================================
    // BREVO HTTPS API STATUS & CONTROLLED TEST EMAIL (ROOT ADMIN ONLY)
    // ========================================================================
    if (pathname === '/api/admin/brevo-email/status' && req.method === 'GET') {
      const adminSess = await requireAdminSession(req, res);
      if (!adminSess) return;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ...brevoEmailService.getStatus() }));
      return;
    }

    if (pathname === '/api/admin/brevo-email/test-send' && req.method === 'POST') {
      const adminSess = await requireAdminSession(req, res);
      if (!adminSess) return;
      brevoEmailService.sendTestEmail()
        .then(result => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            result,
            message: 'Brevo accepted the controlled test email for ' + brevoEmailService.SENDER_EMAIL + '. Check Inbox and Spam.'
          }));
        })
        .catch(err => {
          console.warn('Brevo API test failed:', err.message);
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        });
      return;
    }

    // ========================================================================
    // AUTHENTICATION & ADMIN-CONTROLLED CREDENTIALS MANAGEMENT (PHASES 2 - 6)
    // ========================================================================
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      // Password-free checkpoints let us distinguish a browser/network failure
      // from a durable credential lookup or session-persistence failure.
      console.info('[BNR_AUTH_TRACE] login_request_received');
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const identifier = String(payload.identifier || '').trim();
          const password = String(payload.password || '').trim();
          const device = String(payload.device || 'Mobile App / Web').trim();

          console.info('[BNR_AUTH_TRACE] credential_lookup_started');
          const authRes = await authStore.authenticateUserDurable(identifier, password);
          console.info('[BNR_AUTH_TRACE] credential_lookup_finished', JSON.stringify({
            success: Boolean(authRes && authRes.success),
            suspended: Boolean(authRes && authRes.suspended)
          }));
          if (!authRes.success) {
            res.writeHead(authRes.suspended ? 403 : 401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ ok: false, error: authRes.error, suspended: authRes.suspended || false }));
            return;
          }

          const user = authRes.user;
          console.info('[BNR_AUTH_TRACE] session_persistence_started');
          const sessionData = await authStore.createSessionToken(user, device);
          console.info('[BNR_AUTH_TRACE] session_persistence_finished', JSON.stringify({
            userId: String(user.id || ''),
            role: String(user.role || '')
          }));

          // Issue HttpOnly cookie for browser security
          const isHttps = req.headers['x-forwarded-proto'] === 'https';
          const cookieHeaderVal = `bnr_session=${sessionData.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${isHttps ? '; Secure' : ''}`;

          // Automatically record session login in team attendance store
          const nowMs = Date.now();
          sweepExpiredSessions(nowMs);
          const dateKey = formatISTDateKey(nowMs);
          const monthKey = dateKey.slice(0, 7);
          const timeIST = formatISTTime(nowMs);

          let activeSess = attendanceStore.sessions.find(
            s => s.agentId === user.id && s.dateKey === dateKey && s.status === 'ACTIVE'
          );

          if (activeSess) {
            activeSess.lastHeartbeatMs = nowMs;
            activeSess.device = device;
          } else {
            activeSess = {
              sessionId: `sess_${user.id}_${nowMs}`,
              agentId: user.id,
              agentName: user.name,
              role: user.role,
              dateKey,
              monthKey,
              loginAtMs: nowMs,
              loginTimeIST: timeIST,
              logoutAtMs: null,
              logoutTimeIST: null,
              lastHeartbeatMs: nowMs,
              durationMinutes: 0,
              status: 'ACTIVE',
              device,
              isAutoClosed: false
            };
            attendanceStore.sessions.push(activeSess);
          }

          saveAttendanceStore(attendanceStore);

          res.writeHead(200, {
            'Content-Type': 'application/json',
            'Set-Cookie': cookieHeaderVal
          });
          res.end(JSON.stringify({
            ok: true,
            user,
            token: sessionData.token,
            sessionId: activeSess.sessionId,
            mustChangePassword: user.mustChangePassword
          }));
          console.info('[BNR_AUTH_TRACE] login_response_sent', JSON.stringify({ status: 200, userId: String(user.id || '') }));
        } catch (err) {
          console.error('[BNR_AUTH_TRACE] login_route_error', String(err && err.message ? err.message : 'Unknown login error').slice(0, 240));
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const token = getAuthTokenFromReq(req);
      if (token) await authStore.destroySessionToken(token);
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Set-Cookie': 'bnr_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
      });
      res.end(JSON.stringify({ ok: true, message: 'Logged out successfully.' }));
      return;
    }

    // Public self-registration: no login, IP, device, fingerprint, or existing-device allowlist.
    // Keep the public role boundary; Root Admin creation remains protected.
    if (pathname === '/api/auth/register-employee' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 20000) req.destroy(); });
      req.on('end', async () => {
        let result;
        try {
          const payload = JSON.parse(body || '{}');
          const requestedRole = String(payload.role || '').trim().toUpperCase();
          if (!['MANAGER', 'SALES_AGENT'].includes(requestedRole)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Only Manager or Associate registration is permitted.' }));
            return;
          }
          result = await authStore.createEmployeeAccountDurable('PUBLIC_REGISTRATION', {
            name: String(payload.name || '').trim(),
            role: requestedRole,
            email: String(payload.email || '').trim(),
            phone: String(payload.phone || '').trim()
          });
          if (!result.success) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: result.error }));
            return;
          }

          const credentialEmail = employeeCredentialEmail.buildEmployeeCredentialEmail(
            result.employee, result.temporaryPassword, new Date()
          );
          try {
            // The only credential recipient is the Admin mailbox from auth_store.
            await brevoEmailService.sendEmail({
              to: authStore.ADMIN_EMAIL,
              subject: credentialEmail.subject,
              text: credentialEmail.text,
              html: credentialEmail.html
            });
          } catch (emailError) {
            console.warn('[BNR_EMPLOYEE_CREDENTIAL_EMAIL_FAILED] rolling back new account; provider:', String(emailError && emailError.message ? emailError.message : 'Unknown provider error').replace(/[^ ]+@[^ ]+/g, '[email]').slice(0, 240));
            const rollback = await rollbackEmployeeCreationSafely(result, 'BNR_EMPLOYEE_CREDENTIAL_EMAIL');
            res.writeHead(rollback.success ? 502 : 500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({
              ok: false,
              code: rollback.success ? 'EMAIL_DISPATCH_FAILED' : 'EMAIL_FAILED_ROLLBACK_FAILED',
              accountRolledBack: !!rollback.success,
              error: rollback.success
                ? 'Admin credential email could not be accepted. The new employee account and temporary credentials were removed; no account was retained. Please retry after email delivery is working.'
                : 'Admin credential email failed and CRM could not confirm removal of the temporary employee record. Do not retry until Admin verifies the Employee List.'
            }));
            return;
          }

          res.writeHead(201, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({
            ok: true,
            employee: result.employee,
            emailDispatch: { admin: 'ACCEPTED' },
            message: 'Employee ID created. Credentials were accepted by the Admin email provider.'
          }));
        } catch (err) {
          if (result && result.success && result.employee) {
            console.warn('[BNR_EMPLOYEE_REGISTRATION_POST_CREATE_ERROR] cleaning up unfinalized account:', String(err && err.message ? err.message : 'Unknown error').slice(0, 220));
            const rollback = await rollbackEmployeeCreationSafely(result, 'BNR_EMPLOYEE_REGISTRATION');
            res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({
              ok: false,
              code: rollback.success ? 'ACCOUNT_FINALIZATION_FAILED' : 'ACCOUNT_CLEANUP_UNCONFIRMED',
              accountRolledBack: !!rollback.success,
              error: rollback.success
                ? 'Employee registration could not be completed. The temporary account and credentials were removed; no account was retained.'
                : 'Employee registration failed and CRM could not confirm account cleanup. Do not retry until Admin verifies the Employee List.'
            }));
            return;
          }
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: err.message || 'Unable to register employee.' }));
        }
      });
      return;
    }

    // Administrative account creation remains Root-Admin-only.
    if (pathname === '/api/admin/create-employee' && req.method === 'POST') {
      const adminSession = await requireAdminSession(req, res);
      if (!adminSession) return;
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 20000) req.destroy(); });
      req.on('end', async () => {
        let result;
        try {
          const payload = JSON.parse(body || '{}');
          result = await authStore.createEmployeeAccountDurable(adminSession.role, {
            name: String(payload.name || '').trim(),
            role: String(payload.role || '').trim(),
            email: String(payload.email || '').trim(),
            phone: String(payload.phone || '').trim()
          });
          if (!result.success) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: result.error }));
            return;
          }

          const credentialEmail = employeeCredentialEmail.buildEmployeeCredentialEmail(
            result.employee, result.temporaryPassword, new Date()
          );
          try {
            await brevoEmailService.sendEmail({
              to: authStore.ADMIN_EMAIL,
              subject: credentialEmail.subject,
              text: credentialEmail.text,
              html: credentialEmail.html
            });
          } catch (emailError) {
            console.warn('[BNR_ADMIN_EMPLOYEE_CREDENTIAL_EMAIL_FAILED] rolling back new account; provider:', String(emailError && emailError.message ? emailError.message : 'Unknown provider error').replace(/[^ ]+@[^ ]+/g, '[email]').slice(0, 240));
            const rollback = await rollbackEmployeeCreationSafely(result, 'BNR_ADMIN_EMPLOYEE_CREDENTIAL_EMAIL');
            res.writeHead(rollback.success ? 502 : 500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({
              ok: false,
              code: rollback.success ? 'EMAIL_DISPATCH_FAILED' : 'EMAIL_FAILED_ROLLBACK_FAILED',
              accountRolledBack: !!rollback.success,
              error: rollback.success
                ? 'Admin credential email could not be accepted. The new employee account and temporary credentials were removed; no account was retained. Please retry after email delivery is working.'
                : 'Admin credential email failed and CRM could not confirm removal of the temporary employee record. Do not retry until Admin verifies the Employee List.'
            }));
            return;
          }

          res.writeHead(201, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({
            ok: true,
            employee: result.employee,
            emailDispatch: { admin: 'ACCEPTED' },
            message: 'Employee created. Credentials were accepted by the Admin email provider.'
          }));
        } catch (err) {
          if (result && result.success && result.employee) {
            console.warn('[BNR_ADMIN_EMPLOYEE_POST_CREATE_ERROR] cleaning up unfinalized account:', String(err && err.message ? err.message : 'Unknown error').slice(0, 220));
            const rollback = await rollbackEmployeeCreationSafely(result, 'BNR_ADMIN_EMPLOYEE');
            res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({
              ok: false,
              code: rollback.success ? 'ACCOUNT_FINALIZATION_FAILED' : 'ACCOUNT_CLEANUP_UNCONFIRMED',
              accountRolledBack: !!rollback.success,
              error: rollback.success
                ? 'Employee creation could not be completed. The temporary account and credentials were removed; no account was retained.'
                : 'Employee creation failed and CRM could not confirm account cleanup. Do not retry until Admin verifies the Employee List.'
            }));
            return;
          }
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: err.message || 'Unable to create employee account.' }));
        }
      });
      return;
    }

    if (pathname === '/api/auth/change-password' && req.method === 'POST') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const userId = String(payload.userId || '').trim();
          const currentPassword = String(payload.currentPassword || '').trim();
          const newPassword = String(payload.newPassword || '').trim();

          const isAdmin = ['ADMIN', 'ROOT_ADMIN', 'ROOT ADMIN'].includes(String(userSess.role || '').toUpperCase());
          if (!isAdmin && userSess.agentId !== userId) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Access Denied: You can only update your own password.' }));
            return;
          }

          const result = await authStore.changePasswordDurable(userId, currentPassword, newPassword);
          if (!result.success) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: result.error }));
            return;
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, ...result }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/auth/forgot-password-request' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 4096) req.destroy();
      });
      req.on('end', async () => {
        let issued;
        try {
          const payload = JSON.parse(body || '{}');
          const identifier = String(payload.identifier || '').trim();
          if (!allowPasswordResetRequest(req, identifier)) {
            res.writeHead(429, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Retry-After': '900' });
            res.end(JSON.stringify({ ok: false, error: 'Too many password reset attempts. Please wait 15 minutes before trying again.' }));
            return;
          }
          issued = await authStore.issuePasswordResetOtpDurable(identifier);
          // Security audit: never record OTPs, passwords, email bodies, or raw identifiers.
          console.info('[BNR_SECURITY_AUDIT]', JSON.stringify({
            event: 'PASSWORD_RESET_OTP_ISSUED',
            outcome: issued.success ? 'SUCCESS' : 'REJECTED',
            identifierHash: crypto.createHash('sha256').update(identifier.toLowerCase()).digest('hex'),
            requestIp: req.socket?.remoteAddress || null,
            userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
            occurredAt: new Date().toISOString()
          }));
          if (!issued.success) {
            const notFound = issued.error === 'Details doesn’t exist';
            res.writeHead(notFound ? 404 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ ok: false, error: issued.error || 'Could not send OTP. Please retry.' }));
            return;
          }
          const safeName = employeeCredentialEmail.escapeHtml(issued.user.name);
          const safeId = employeeCredentialEmail.escapeHtml(issued.user.id);
          const safeRole = employeeCredentialEmail.escapeHtml(issued.user.role);
          const safeOtp = employeeCredentialEmail.escapeHtml(issued.otp);
          const resetText = [
            'Dear Admin,',
            '',
            `A password reset was requested for ${issued.user.name} (${issued.user.id}, ${issued.user.role}).`,
            '',
            `Your 6-digit verification code is: ${issued.otp}`,
            '',
            'This code expires in 10 minutes and allows up to 5 attempts. Share this code only with the person whose reset you are authorizing.',
            '',
            'If you did not request this, ignore this email. No password has been changed.',
            '',
            'Regards,',
            'Bombay Nest Realities Security Dispatch',
            'Worli Sea Face, South Mumbai'
          ].join('\n');
          const resetHtml = `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#182230"><div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e4e7ec;border-radius:12px;overflow:hidden"><div style="padding:24px 28px;background:#071f43;color:#fff"><div style="font-size:12px;letter-spacing:2px;color:#e5bd69;font-weight:700">BOMBAY NEST REALITIES</div><h2 style="margin:12px 0 0;font-size:21px;line-height:1.35">Password Reset Verification</h2></div><div style="padding:26px 28px"><p>Dear Admin,</p><p>A password reset was requested for <strong>${safeName}</strong>.</p><table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px"><tr><td style="padding:10px 12px;border-bottom:1px solid #e8eaf0;color:#667085;width:38%">Employee ID</td><td style="padding:10px 12px;border-bottom:1px solid #e8eaf0;color:#182230;font-weight:600">${safeId}</td></tr><tr><td style="padding:10px 12px;border-bottom:1px solid #e8eaf0;color:#667085">Role</td><td style="padding:10px 12px;border-bottom:1px solid #e8eaf0;color:#182230;font-weight:600">${safeRole}</td></tr></table><div style="margin:22px 0;padding:22px 16px;text-align:center;background:#fff8e8;border:1px solid #ead39c;border-radius:8px"><div style="font-size:12px;letter-spacing:1.5px;color:#765b20;font-weight:700">YOUR 6-DIGIT VERIFICATION CODE</div><div style="margin-top:10px;font-size:32px;letter-spacing:8px;font-weight:700;color:#071f43">${safeOtp}</div><div style="margin-top:10px;font-size:13px;color:#667085">Expires in 10 minutes · Maximum 5 attempts</div></div><p style="font-size:14px;line-height:1.6">Share this code only with the person whose reset you are authorizing. If you did not request this, ignore this email. <strong>No password has been changed.</strong></p><p style="margin-top:28px">Regards,<br><strong>Bombay Nest Realities Security Dispatch</strong><br>Worli Sea Face, South Mumbai</p></div></div></body></html>`;
          const dispatch = await brevoEmailService.sendEmail({
            to: authStore.ADMIN_EMAIL,
            subject: '[Bombay Nest Realities] Password Reset OTP',
            text: resetText,
            html: resetHtml
          });
          // Safe diagnostic only: never log the OTP, employee identifier, or email body.
          console.info('[BNR_PASSWORD_RESET_EMAIL]', JSON.stringify({
            status: 'ACCEPTED_BY_BREVO',
            messageId: dispatch.messageId || null,
            provider: dispatch.provider || 'Brevo',
            dispatchedAt: dispatch.dispatchedAt || new Date().toISOString()
          }));
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({
            ok: true,
            message: 'Brevo accepted the OTP email request for the Admin mailbox, but inbox delivery is not yet confirmed. Check Inbox, Spam, and Brevo Transactional > Logs.',
            adminEmailDispatch: 'ACCEPTED_BY_BREVO',
            providerMessageId: dispatch.messageId || null
          }));
        } catch (err) {
          if (issued?.user?.id) await authStore.cancelPasswordResetOtpDurable(issued.user.id);
          console.warn('Password reset OTP dispatch failed:', err.message);
          res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: 'Could not send the OTP to the Admin mailbox. No password was changed. Please retry later.' }));
        }
      });
      return;
    }

    if (pathname === '/api/auth/verify-password-reset-otp' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const resetIdentifier = String(payload.identifier || '').trim();
          const result = await authStore.verifyPasswordResetOtpDurable(
            resetIdentifier,
            String(payload.otp || '').trim(),
            String(payload.newPassword || '')
          );
          let resetUserId = null;
          if (result.success) {
            const resetAccount = await authStore.getAccountDurable(resetIdentifier);
            resetUserId = resetAccount?.id || null;
          }
          // Security audit: record outcome and request context, never OTP/password values.
          console.info('[BNR_SECURITY_AUDIT]', JSON.stringify({
            event: 'PASSWORD_RESET_OTP_VERIFICATION',
            outcome: result.success ? 'SUCCESS' : 'REJECTED',
            userId: resetUserId,
            identifierHash: crypto.createHash('sha256').update(resetIdentifier.toLowerCase()).digest('hex'),
            requestIp: req.socket?.remoteAddress || null,
            userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
            occurredAt: new Date().toISOString()
          }));
          res.writeHead(result.success ? 200 : 400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: result.success, ...result }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid password reset request.' }));
        }
      });
      return;
    }

    if (pathname === '/api/admin/reset-requests' && req.method === 'GET') {
      const adminSess = await requireAdminSession(req, res);
      if (!adminSess) return;

      const result = authStore.getPendingResetRequests(adminSess.role);
      if (!result.success) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: result.error }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ...result }));
      return;
    }

    if (pathname === '/api/admin/review-reset-request' && req.method === 'POST') {
      const adminSess = await requireAdminSession(req, res);
      if (!adminSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const requestId = String(payload.requestId || '').trim();
          const action = String(payload.action || '').trim();

          const result = authStore.reviewResetRequest(adminSess.role, requestId, action);
          if (!result.success) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: result.error }));
            return;
          }

          if (result.action === 'APPROVED' && result.employee?.email && result.temporaryPassword) {
            try {
              await brevoEmailService.sendEmail({
                to: result.employee.email,
                subject: `[Bombay Nest Realities] Your Approved Temporary Password (${result.employee.id})`,
                text: `Namaste ${result.employee.name},\n\nYour password reset request has been approved.\nUser ID: ${result.employee.id}\nNew Temporary Password: ${result.temporaryPassword}\nThis temporary password expires in 72 hours and must be changed on your next login.\n\nIf you did not request this reset, contact the CRM administrator immediately.\nBombay Nest Realities`
              });
              result.emailDispatch = 'SENT_TO_EMPLOYEE';
            } catch (mailError) {
              result.emailDispatch = 'FAILED';
              result.emailDispatchError = mailError.message;
              console.warn('Approved reset temporary password email failed:', mailError.message);
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, ...result }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/admin/email-inbox' && req.method === 'GET') {
      const adminSess = await requireAdminSession(req, res);
      if (!adminSess) return;

      const result = authStore.getAdminEmailInbox(adminSess.role);
      if (!result.success) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: result.error }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ...result }));
      return;
    }

    if (pathname === '/api/admin/employees' && req.method === 'GET') {
      const adminSess = await requireAdminSession(req, res);
      if (!adminSess) return;

      const accounts = await authStore.listEmployeeAccountsDurable();
      const safeAccounts = accounts.map(a => ({
        id: a.id,
        name: a.name,
        role: a.role,
        email: a.email,
        phone: a.phone,
        status: a.status,
        avatar: a.avatar,
        mustChangePassword: a.mustChangePassword,
        createdAt: a.createdAt
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, employees: safeAccounts }));
      return;
    }

    if (pathname === '/api/admin/control-access' && req.method === 'GET') {
      const actor=await requireAdminSession(req,res); if(!actor)return;
      try{
        const [permissions,employees]=await Promise.all([bnrControl.get(),authStore.listEmployeeAccountsDurable()]);
        const safeEmployees=employees.filter(a=>bnrControl.role(a.role)!=='ADMIN').map(a=>({id:String(a.id||''),name:String(a.name||''),role:bnrControl.role(a.role),email:String(a.email||''),status:String(a.status||'ACTIVE'),avatar:String(a.avatar||'')}));
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
        res.end(JSON.stringify({ok:true,permissions,employees:safeEmployees,modules:bnrControl.MODULES,defaults:bnrControl.DEFAULTS,canManage:true}));
      }catch(err){console.error('Control Access read:',err.message);res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:'Control & Access is temporarily unavailable.'}));} return;
    }
    if (pathname === '/api/admin/control-access' && req.method === 'PATCH') {
      const actor=await requireAdminSession(req,res); if(!actor)return;
      let body='';req.on('data',chunk=>{body+=chunk;if(body.length>50000)req.destroy();});
      req.on('end',async()=>{try{
        const payload=JSON.parse(body||'{}');
        const employees=await authStore.listEmployeeAccountsDurable();
        const allowed=new Set(employees.filter(a=>bnrControl.role(a.role)!=='ADMIN').map(a=>String(a.id)));
        const changes=Array.isArray(payload.changes)?payload.changes:[];
        if(!changes.length||changes.some(c=>!allowed.has(String(c.userId||''))))throw new Error('Select a valid Manager or Associate account.');
        const enrichedChanges=changes.map(c=>{const employee=employees.find(a=>String(a.id)===String(c.userId));return Object.assign({},c,{targetName:String(employee&&employee.name||c.userId),targetRole:bnrControl.role(employee&&employee.role)});});
        const permissions=await bnrControl.saveIndividuals(enrichedChanges,actor);
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,permissions}));
      }catch(err){console.error('Control Access save:',err.message);res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:err.message||'Permissions could not be saved.'}));}});return;
    }
    if (pathname === '/api/admin/control-access/history' && req.method === 'GET') {
      const actor=await requireAdminSession(req,res);if(!actor)return;
      try{const history=await bnrControl.history();res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,history}));}catch(err){res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:'Access history unavailable.'}));}return;
    }
    // ========================================================================
    // TEAM ATTENDANCE, SESSION HEARTBEAT & ACTIVITY API ENDPOINTS
    // ========================================================================
    if (pathname === '/api/team/session/login' && req.method === 'POST') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          // Enforce identity from authenticated server session
          const agentId = userSess.agentId;
          const agentName = userSess.user.name;
          const role = String(userSess.role || 'ADMIN').toUpperCase().trim();
          const device = String(payload.device || userSess.device || 'Web Portal').trim();
          const nowMs = Number(payload.timestampMs) || Date.now();

          sweepExpiredSessions(nowMs);

          const dateKey = formatISTDateKey(nowMs);
          const monthKey = dateKey.slice(0, 7);
          const timeIST = formatISTTime(nowMs);

          let activeSess = attendanceStore.sessions.find(
            s => s.agentId === agentId && s.dateKey === dateKey && s.status === 'ACTIVE'
          );

          if (activeSess) {
            activeSess.lastHeartbeatMs = nowMs;
            activeSess.device = device;
          } else {
            activeSess = {
              sessionId: `sess_${agentId}_${nowMs}`,
              agentId,
              agentName,
              role,
              dateKey,
              monthKey,
              loginAtMs: nowMs,
              loginTimeIST: timeIST,
              logoutAtMs: null,
              logoutTimeIST: null,
              lastHeartbeatMs: nowMs,
              durationMinutes: 0,
              status: 'ACTIVE',
              device
            };
            attendanceStore.sessions.push(activeSess);

            attendanceStore.activities.unshift({
              id: `tl_${agentId}_${nowMs}`,
              agentId,
              agentName,
              role,
              category: 'LOGIN',
              title: 'Login',
              subtitle: `Today, ${timeIST} • From: ${device}`,
              badgeText: 'Active',
              badgeType: 'online',
              dateKey,
              timeIST,
              dateIST: formatISTDateLabel(nowMs),
              timestampMs: nowMs,
              device
            });
          }

          if (!attendanceStore.presence[agentId]) {
            attendanceStore.presence[agentId] = { agentId, monthlyBaseMinutes: 7200 };
          }
          attendanceStore.presence[agentId].online = true;
          attendanceStore.presence[agentId].currentSessionId = activeSess.sessionId;
          attendanceStore.presence[agentId].sinceTextIST = activeSess.loginTimeIST;
          attendanceStore.presence[agentId].lastLoginTextIST = `Today, ${activeSess.loginTimeIST}`;
          attendanceStore.presence[agentId].device = device;

          saveAttendanceStore(attendanceStore);

          const dayStats = calculateDayWorkingStats(
            attendanceStore.sessions.filter(s => s.agentId === agentId && s.dateKey === dateKey),
            nowMs
          );

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            session: activeSess,
            presence: attendanceStore.presence[agentId],
            todaySummary: dayStats
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/team/session/heartbeat' && req.method === 'POST') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          // Enforce agentId from server session
          const agentId = userSess.agentId;
          const nowMs = Number(payload.timestampMs) || Date.now();
          sweepExpiredSessions(nowMs);

          const activeSess = attendanceStore.sessions.find(
            s => s.agentId === agentId && s.status === 'ACTIVE'
          );
          if (activeSess) {
            activeSess.lastHeartbeatMs = nowMs;
            activeSess.durationMinutes = Math.max(0, Math.round((nowMs - activeSess.loginAtMs) / 60000));
            if (attendanceStore.presence[agentId]) {
              attendanceStore.presence[agentId].online = true;
            }
            saveAttendanceStore(attendanceStore);
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, activeSessionId: activeSess ? activeSess.sessionId : null }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/team/session/logout' && req.method === 'POST') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          // Enforce agentId from server session
          const agentId = userSess.agentId;
          const nowMs = Number(payload.timestampMs) || Date.now();
          const dateKey = formatISTDateKey(nowMs);
          const timeIST = formatISTTime(nowMs);

          let closedSessions = 0;
          let lastDurText = '0h 00m';

          attendanceStore.sessions.forEach(s => {
            if (s.agentId === agentId && s.status === 'ACTIVE') {
              const endMs = Math.max(s.loginAtMs, nowMs);
              s.logoutAtMs = endMs;
              s.logoutTimeIST = formatISTTime(endMs);
              s.lastHeartbeatMs = endMs;
              s.durationMinutes = Math.max(0, Math.round((endMs - s.loginAtMs) / 60000));
              s.status = 'COMPLETED';
              lastDurText = formatMinutesToHoursText(s.durationMinutes);
              closedSessions++;
            }
          });

          if (attendanceStore.presence[agentId]) {
            attendanceStore.presence[agentId].online = false;
            attendanceStore.presence[agentId].currentSessionId = null;
            attendanceStore.presence[agentId].lastLoginTextIST = `Today, ${timeIST}`;
            attendanceStore.presence[agentId].lastLogoutTextIST = timeIST;
          }

          if (agentId) {
            attendanceStore.activities.unshift({
              id: `tl_out_${agentId}_${nowMs}`,
              agentId,
              agentName: userSess.user.name,
              role: String(userSess.role || 'STAFF').toUpperCase(),
              category: 'LOGOUT',
              title: 'Logout',
              subtitle: `Today, ${timeIST} • Session: ${lastDurText}`,
              badgeText: 'Completed',
              badgeType: 'completed',
              dateKey,
              timeIST,
              dateIST: formatISTDateLabel(nowMs),
              timestampMs: nowMs,
              device: payload.device || 'Web Portal'
            });
          }

          saveAttendanceStore(attendanceStore);

          const dayStats = calculateDayWorkingStats(
            attendanceStore.sessions.filter(s => s.agentId === agentId && s.dateKey === dateKey),
            nowMs
          );

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            closedSessions,
            presence: attendanceStore.presence[agentId] || null,
            todaySummary: dayStats
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/team/activity/log' && req.method === 'POST') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          // Enforce agentId from server session
          const agentId = userSess.agentId;
          const nowMs = Number(payload.timestampMs) || Date.now();
          const dateKey = formatISTDateKey(nowMs);
          const timeIST = formatISTTime(nowMs);

          const entry = {
            id: `tl_act_${agentId}_${nowMs}`,
            agentId,
            agentName: userSess.user.name,
            role: String(userSess.role || 'ADMIN').toUpperCase(),
            category: 'CRM_ACTIVITY',
            title: payload.title || 'CRM Activity',
            subtitle: `Today, ${timeIST} • ${payload.detail || 'Updated CRM record'}`,
            badgeText: payload.badgeText || 'Updated',
            badgeType: 'gold',
            dateKey,
            timeIST,
            dateIST: formatISTDateLabel(nowMs),
            timestampMs: nowMs,
            device: payload.device || 'Web Portal'
          };
          attendanceStore.activities.unshift(entry);
          saveAttendanceStore(attendanceStore);

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, activity: entry }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    // BNR Broker Connect: CRM file-storage-backed directory with server-side role enforcement.
    const brokerStore = require('./broker_connect_supabase_store.js');
    if (pathname === '/api/brokers' && req.method === 'GET') {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      const controlPermissions = await bnrControl.get();
      if (!bnrControl.can(session, controlPermissions, 'brokers', 'view')) { res.writeHead(403, {'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'brokers view permission is disabled for your role. Ask Admin.'})); return; }
      try {
        const directory = await brokerStore.list();
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true, brokers: directory.brokers, recycleBin: directory.recycleBin, managerCanDelete: directory.managerCanDelete, managerCanEdit: directory.managerCanEdit, associateCanEdit: directory.associateCanEdit, role: session.role }));
      } catch (err) { console.error('Broker directory read failed:', err.message); res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: false, error: 'Broker directory is temporarily unavailable. Check the CRM broker storage file.' })); }
      return;
    }
    if (pathname === '/api/brokers' && req.method === 'POST') {
      const session = await requireAuthenticatedSession(req, res); if (!session) return;
      let body = ''; req.on('data', chunk => { body += chunk; if (body.length > 20000) req.destroy(); });
      req.on('end', async () => { try {
        const payload = JSON.parse(body || '{}');
        const isEdit = !!(payload.id && await brokerStore.exists(payload.id));
        const action = isEdit ? 'edit' : 'create';
        const controlPermissions = await bnrControl.get();
        if (!bnrControl.can(session, controlPermissions, 'brokers', action)) { res.writeHead(403, {'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'Broker '+action+' permission is disabled for your account. Ask Admin.'})); return; }
        const broker = await brokerStore.save(payload);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: true, broker }));
      } catch (err) { console.error('Broker save failed:', err.message); res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: false, error: err.message || 'Broker could not be saved.' })); } });
      return;
    }
    if (pathname === '/api/brokers/permissions' && req.method === 'PATCH') {
      const session = await requireAdminSession(req, res); if (!session) return;
      let body = ''; req.on('data', chunk => { body += chunk; if (body.length > 4096) req.destroy(); });
      req.on('end', async () => { try { const payload = JSON.parse(body || '{}'); const permissions = await brokerStore.setPermissions(payload); res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: true, permissions })); } catch (err) { console.error('Broker permissions update failed:', err.message); res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'Broker permissions could not be saved.' })); } });
      return;
    }
    if (pathname === '/api/brokers/settings' && req.method === 'PATCH') {
      const session = await requireAdminSession(req, res); if (!session) return;
      let body = ''; req.on('data', chunk => { body += chunk; if (body.length > 4096) req.destroy(); });
      req.on('end', async () => { try { const payload = JSON.parse(body || '{}'); const enabled = await brokerStore.setManagerDelete(payload.managerCanDelete === true); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, managerCanDelete: enabled })); } catch (err) { console.error('Broker permission update failed:', err.message); res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'Permission setting could not be saved.' })); } });
      return;
    }
    const brokerRestoreMatch = pathname.match(/^\/api\/brokers\/([^/]+)\/restore$/);
    const brokerDeleteMatch = pathname.match(/^\/api\/brokers\/([^/]+)$/);
    if ((brokerRestoreMatch && req.method === 'POST') || (brokerDeleteMatch && req.method === 'DELETE')) {
      const session = await getAuthenticatedSession(req);
      if (!session) { res.writeHead(401, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'Authentication required.' })); return; }
      const controlPermissions = await bnrControl.get();
      if (!bnrControl.can(session, controlPermissions, 'brokers', 'delete')) { res.writeHead(403, {'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'brokers delete permission is disabled for your role. Ask Admin.'})); return; }
      try {
        const id = decodeURIComponent((brokerRestoreMatch || brokerDeleteMatch)[1]);
        const broker = brokerRestoreMatch ? await brokerStore.restore(id) : await brokerStore.remove(id);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: true, broker }));
      } catch (err) { console.error('Broker delete/restore failed:', err.message); res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'Broker operation failed. Check the CRM broker storage file.' })); }
      return;
    }
    if (pathname === '/api/properties' && req.method === 'GET') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;
      const controlPermissions = await bnrControl.get();
      if (!bnrControl.can(userSess, controlPermissions, 'inventory', 'view')) { res.writeHead(403, {'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'inventory view permission is disabled for your role. Ask Admin.'})); return; }
      try {
        const properties = propertyInventoryStore.loadProperties();
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true, count: properties.length, properties }));
      } catch (err) {
        console.error('Property inventory read failed:', err.message);
        res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'Property inventory could not be safely loaded.' }));
      }
      return;
    }

    if (pathname === '/api/properties/bulk-delete' && req.method === 'POST') {
      const adminSess = await requireAdminSession(req, res);
      if (!adminSess) return;
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 1024 * 1024) req.destroy();
      });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const ids = payload && payload.ids;
          const result = propertyInventoryStore.deleteProperties(ids);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, deletedCount: result.deletedCount, count: result.count }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: err.message || 'Bulk deletion failed safely.' }));
        }
      });
      return;
    }

    if (pathname === '/api/properties/bulk-import' && req.method === 'POST') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;
      const controlPermissions = await bnrControl.get();
      if (!bnrControl.can(userSess, controlPermissions, 'inventory', 'create')) { res.writeHead(403, {'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'inventory create permission is disabled for your role. Ask Admin.'})); return; }
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 5 * 1024 * 1024) req.destroy();
      });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const records = payload && payload.properties;
          if (!Array.isArray(records) || records.length === 0 || records.length > 500) {
            res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ ok: false, error: 'Provide between 1 and 500 property records.' }));
            return;
          }
          const result = propertyInventoryStore.addProperties(records);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({
            ok: true,
            savedCount: result.savedProperties.length,
            skippedDuplicatesCount: result.skippedDuplicates.length,
            savedProperties: result.savedProperties,
            count: result.properties.length
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: err.message || 'Bulk import failed safely.' }));
        }
      });
      return;
    }

    if (pathname === '/api/properties' && req.method === 'POST') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;
      const controlPermissions = await bnrControl.get();
      if (!bnrControl.can(userSess, controlPermissions, 'inventory', 'create')) { res.writeHead(403, {'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'inventory create permission is disabled for your role. Ask Admin.'})); return; }
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const property = payload && payload.property;
          if (!property || typeof property !== 'object' || !property.id) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'A valid property record is required.' }));
            return;
          }
          const result = propertyInventoryStore.createProperty(property);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, property: result.property, count: result.count, created: result.created }));
        } catch (err) {
          console.error('Property create failed:', err.message);
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Property could not be saved safely.' }));
        }
      });
      return;
    }

    const propertyMutationMatch = pathname.match(/^\/api\/properties\/([^/]+)$/);
    if (propertyMutationMatch && (req.method === 'PUT' || req.method === 'DELETE')) {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;
      const propertyId = propertyMutationMatch[1];
      const controlPermissions = await bnrControl.get();
      const propertyAction = req.method === 'DELETE' ? 'delete' : 'edit';
      if (!bnrControl.can(userSess, controlPermissions, 'inventory', propertyAction)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Inventory ' + propertyAction + ' permission is disabled for your role. Ask Admin.' }));
        return;
      }
      if (req.method === 'DELETE') {
        try {
          const result = propertyInventoryStore.deleteProperty(propertyId);
          if (!result.deleted) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Property not found.' }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, deleted: true, count: result.count }));
        } catch (err) {
          console.error('Property delete failed:', err.message);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Property could not be deleted safely.' }));
        }
        return;
      }
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const property = payload && payload.property;
          if (!property || typeof property !== 'object' || String(property.id) !== String(propertyId)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Property ID mismatch or invalid record.' }));
            return;
          }
          const result = propertyInventoryStore.updateProperty(property);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, property: result.property, count: result.count }));
        } catch (err) {
          console.error('Property update failed:', err.message);
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Property could not be updated safely.' }));
        }
      });
      return;
    }

    if (pathname === '/api/ai/extract-property' && req.method === 'POST') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const rawText = String(payload.rawMessage || payload.text || '').trim();
          
          const parsedListings = bnrAiEngine.parseWhatsAppListings(rawText);
          const properties = parsedListings.map(listing => {
            const fields = listing.fields || {};
            return {
              title: fields.title || '',
              building: fields.title || '',
              category: fields.category || '',
              transactionType: fields.transactionType || '',
              location: fields.location || '',
              area: fields.area || '',
              price: fields.price || '',
              status: 'Available',
              furnishing: fields.furnishing || '',
              floor: fields.floor || '',
              carParks: fields.parking || '',
              source: fields.source || '',
              ownerName: '',
              ownerPhone: fields.phone || '',
              remarks: '',
              images: [],
              missingFields: listing.missingFields || [],
              needsReview: Boolean(listing.needsReview),
              extractionConfidence: listing.confidence || 0,
              rawChunk: listing.raw || '',
              index: listing.index
            };
          });

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            count: properties.length,
            properties,
            extracted: properties[0] || {},
            confidence: properties.length ? properties.reduce((sum, p) => sum + (p.extractionConfidence || 0), 0) / properties.length : 0,
            fieldsCount: properties.reduce((acc, p) => acc + Object.keys(p).length, 0)
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/ai/bulk-save-properties' && req.method === 'POST') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;
      const controlPermissions = await bnrControl.get();
      if (!bnrControl.can(userSess, controlPermissions, 'inventory', 'create')) { res.writeHead(403, {'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'Inventory create permission is disabled for your role. Ask Admin.'})); return; }

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const rawProperties = Array.isArray(payload.properties) ? payload.properties : [];
          const totalExtractedCount = Number(payload.totalExtractedCount || rawProperties.length);
          const activeUser = { agentName: userSess.user.name, agentId: userSess.agentId, role: userSess.role };
          const nowStr = `${formatISTDateLabel(Date.now())}, ${formatISTTime(Date.now())}`;

          const savedList = [];
          const skippedDuplicates = [];
          const failedList = [];

          rawProperties.forEach((p, idx) => {
            try {
              if (!p || typeof p !== 'object' || Array.isArray(p)) {
                failedList.push({ item: p, error: 'Invalid record format' });
                return;
              }

              const validation = bnrAiEngine.validatePropertyForSave(p);
              if (!validation.valid) {
                failedList.push({ item: p, error: 'Missing required fields: ' + validation.missingFields.join(', '), missingFields: validation.missingFields });
                return;
              }

              const cardTitle = String(p.title || p.building || '').trim();
              const cardBuilding = String(p.building || p.title || '').trim();
              const cardCategory = String(p.category).toUpperCase().includes('COMM') ? 'COMMERCIAL' : 'RESIDENTIAL';
              const cardTransType = String(p.transactionType).toUpperCase().includes('LEASE') ? 'LEASE' : 'OUTRIGHT';
              const cardLocation = String(p.location).trim();
              const cardArea = String(p.area).trim();
              const cardPrice = String(p.price).trim();
              const cardFurnishing = String(p.furnishing || '').trim();
              const cardSource = String(p.source || '').trim();
              const cardOwnerName = String(p.ownerName || '').trim();
              const cardPhone = String(p.ownerPhone || p.phone || '').trim();
              const cardRemarks = String(p.remarks || '').trim();
              const cardImages = Array.isArray(p.images) ? p.images : [];

              let prefix = 'BNR-RO-';
              if (cardCategory === 'COMMERCIAL' && cardTransType === 'LEASE') prefix = 'BNR-CL-';
              else if (cardCategory === 'COMMERCIAL' && cardTransType === 'OUTRIGHT') prefix = 'BNR-CO-';
              else if (cardCategory === 'RESIDENTIAL' && cardTransType === 'LEASE') prefix = 'BNR-RL-';

              const newId = `${prefix}${String(Date.now() % 100000).padStart(3, '0')}_${idx + 1}`;
              const newPropRecord = {
                id: newId,
                title: cardTitle,
                building: cardBuilding,
                category: cardCategory,
                transactionType: cardTransType,
                location: cardLocation,
                area: cardArea,
                price: cardPrice,
                status: 'Available',
                furnishing: cardFurnishing,
                floor: String(p.floor || '').trim(),
                carParks: String(p.carParks || p.parking || '').trim(),
                ownerName: cardOwnerName,
                ownerPhone: cardPhone,
                agentId: userSess.agentId,
                agentName: userSess.user.name,
                agentRole: userSess.role,
                images: cardImages,
                image: cardImages[0] || '',
                remarks: cardRemarks,
                createdAt: nowStr,
                createdBy: userSess.user.name,
                updatedAt: nowStr,
                updatedBy: userSess.user.name,
                activityHistory: [{ action: 'Bulk Imported via AI WhatsApp Extractor', user: userSess.user.name, time: nowStr }],
                source: cardSource
              };

              savedList.push(newPropRecord);
            } catch (errItem) {
              failedList.push({ item: p, error: errItem.message });
            }
          });

          const inventoryResult = propertyInventoryStore.addProperties(savedList);
          const persistedProperties = inventoryResult.savedProperties;
          const duplicateRecords = inventoryResult.skippedDuplicates;

          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({
            ok: true,
            totalExtracted: totalExtractedCount,
            totalSelected: rawProperties.length,
            savedCount: persistedProperties.length,
            skippedDuplicatesCount: duplicateRecords.length,
            failedCount: failedList.length,
            savedProperties: persistedProperties,
            savedIds: persistedProperties.map(p => p.id),
            failedProperties: failedList,
            skippedDuplicates: skippedDuplicates.concat(duplicateRecords)
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/team/employee-profile' && req.method === 'GET') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;
      const controlPermissions = await bnrControl.get();
      if (!bnrControl.can(userSess, controlPermissions, 'attendance', 'view')) { res.writeHead(403, {'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify({ok:false,error:'Attendance and activity access is disabled for your account. Ask Admin.'})); return; }

      const q = parsedUrl.query || {};
      const targetAgentId = String(q.targetAgentId || userSess.agentId).trim();
      const dateKey = String(q.dateKey || formatISTDateKey()).trim();

      if (!(await canViewPrivateEmployeeData(userSess.role, userSess.agentId, targetAgentId))) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          ok: false,
          error: 'FORBIDDEN: Managers and Associates cannot access other employees\' private attendance or activity records.'
        }));
        return;
      }

      const nowMs = Date.now();
      sweepExpiredSessions(nowMs);

      const agentSessions = attendanceStore.sessions.filter(s => s.agentId === targetAgentId);
      const dayStats = calculateDayWorkingStats(
        agentSessions.filter(s => s.dateKey === dateKey),
        nowMs
      );

      // Calculate monthly total across distinct days in current month
      const monthKey = dateKey.slice(0, 7);
      const monthDates = [...new Set(agentSessions.filter(s => s.monthKey === monthKey).map(s => s.dateKey))];
      let monthLoggedMins = 0;
      monthDates.forEach(dk => {
        monthLoggedMins += calculateDayWorkingStats(agentSessions.filter(s => s.dateKey === dk), nowMs).totalMinutes;
      });
      const baseMins = attendanceStore.presence[targetAgentId]?.monthlyBaseMinutes || 0;
      const totalMonthlyMinutes = baseMins + monthLoggedMins;

      const activities = attendanceStore.activities
        .filter(a => a.agentId === targetAgentId)
        .slice(0, 30);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        targetAgentId,
        dateKey,
        presence: attendanceStore.presence[targetAgentId] || null,
        dayAttendance: dayStats,
        monthlyWorkingMinutes: totalMonthlyMinutes,
        monthlyWorkingFormatted: formatMinutesToHoursText(totalMonthlyMinutes),
        activities
      }));
      return;
    }

    if (pathname === '/api/team/overview' && req.method === 'GET') {
      const userSess = await requireAuthenticatedSession(req, res);
      if (!userSess) return;
      const controlPermissions = await bnrControl.get();
      if (!bnrControl.can(userSess, controlPermissions, 'attendance', 'view')) { res.writeHead(403, {'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify({ok:false,error:'Attendance and activity access is disabled for your account. Ask Admin.'})); return; }

      const nowMs = Date.now();
      sweepExpiredSessions(nowMs);

      const rUpper = String(userSess.role || '').toUpperCase();
      const isAdmin = (rUpper === 'ADMIN' || rUpper === 'ROOT_ADMIN' || rUpper === 'ROOT ADMIN');
      const visibleSessions = isAdmin
        ? attendanceStore.sessions
        : attendanceStore.sessions.filter(s => s.agentId === userSess.agentId);
      const visibleActivities = isAdmin
        ? attendanceStore.activities.slice(0, 50)
        : attendanceStore.activities.filter(a => a.agentId === userSess.agentId).slice(0, 50);
      const visiblePresence = isAdmin
        ? attendanceStore.presence
        : { [userSess.agentId]: attendanceStore.presence[userSess.agentId] || null };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        timezone: 'Asia/Kolkata',
        todayDateKey: formatISTDateKey(nowMs),
        presence: visiblePresence,
        sessions: visibleSessions,
        activities: visibleActivities
      }));
      return;
    }

    // Handle manifest
    if (pathname === '/manifest.json') {
      const manifestPath = path.join(WEB_DIR, 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        safeServeFile(manifestPath, res, { 'Content-Type': 'application/manifest+json' });
        return;
      }
    }

    // Handle direct production signed release APK download
    const isApkDownload = pathname.endsWith('.apk') || pathname.startsWith('/download/');
    if (isApkDownload) {
      const candidatePaths = [
        path.resolve(PUBLIC_DIR, 'bombay-nest-crm-release.apk'),
        path.resolve(ROOT_DIR, 'app/build/outputs/apk/release/app-release.apk'),
        path.resolve(WEB_DIR, 'bombay-nest-crm-release.apk'),
        path.resolve(PUBLIC_DIR, 'bombay-nest-realities-crm-v1.apk'),
        path.resolve(ROOT_DIR, '.build-outputs/bombay-nest-crm-release.apk'),
        path.resolve(ROOT_DIR, 'app/build/outputs/apk/debug/app-debug.apk'),
        path.resolve(ROOT_DIR, '.build-outputs/app-debug.apk')
      ];

      let foundApk = candidatePaths.find(p => fs.existsSync(p));
      if (foundApk) {
        const stat = fs.statSync(foundApk);
        const filename = pathname.includes('debug') ? 'bombay-nest-realities-crm-v1-debug.apk' : 'bombay-nest-crm-release.apk';
        safeServeFile(foundApk, res, {
          'Content-Type': 'application/vnd.android.package-archive',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': stat.size,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        });
        return;
      }
    }


    // Lead assignment workflow — assignment metadata is stored separately from lead records.
    if (pathname === '/api/leads/assignments' && (req.method === 'GET' || req.method === 'POST')) {
      const session = await requireAuthenticatedSession(req, res);
      if (!session) return;
      const role = String(session.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
      const actorId = String(session.agentId || session.user?.id || '').trim();
      const actorName = String(session.agentName || session.user?.name || 'Team member').trim();
      const isAdmin = role === 'ADMIN' || role === 'ROOT_ADMIN';
      const isManager = role === 'MANAGER';
      const isAssociate = ['STAFF', 'SALES_AGENT', 'AGENT', 'ASSOCIATE'].includes(role);
      if (!isAdmin && !isManager && !isAssociate) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Your role cannot access lead assignments.' }));
        return;
      }
          const supabaseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
      const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      if (!supabaseUrl || !serviceKey) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Lead assignment storage is not configured.' }));
        return;
      }
      const dbRequest = async (table, method, query, payload) => {
        const response = await fetch(supabaseUrl + '/rest/v1/' + table + (query || ''), {
          method,
          headers: {
            apikey: serviceKey,
            Authorization: 'Bearer ' + serviceKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Prefer: method === 'POST' ? 'return=representation' : 'return=representation'
          },
          ...(payload ? { body: JSON.stringify(payload) } : {})
        });
        const raw = await response.text();
        if (!response.ok) throw new Error('Assignment storage failed (' + response.status + '): ' + raw.slice(0, 220));
        return raw ? JSON.parse(raw) : [];
      };
      try {
        if (req.method === 'GET') {
          const rows = await dbRequest('lead_assignments', 'GET', '?select=*&order=updated_at.desc');
          // Managers can work across the complete lead directory; no manager-team partition is used.
          const visible = (isAdmin || isManager) ? rows : rows.filter(x => x.assignee_id === actorId);
          const assignmentLeadIds = rows.map(row => String(row.lead_id || '')).filter(Boolean);
          // Return only fields required by the assignment picker; never expose employee contact details here.
          const employeeRows = (isAdmin || isManager) ? await authStore.listEmployeeAccountsDurable() : [];
          const employees = employeeRows.map(x => ({
            id: String(x.id || ''),
            name: String(x.name || ''),
            role: String(x.role || ''),
            status: String(x.status || 'ACTIVE')
          })).filter(x => x.id && x.name);
          let history = [];
          let historyAvailable = true;
          if (isAdmin) {
            try {
              history = await dbRequest('lead_assignment_history', 'GET', '?select=*&order=created_at.desc&limit=100');
            } catch (historyError) {
              historyAvailable = false;
              console.warn('Lead assignments loaded, but assignment history is unavailable:', historyError.message);
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, assignments: visible, assignmentLeadIds, employees, history, historyAvailable }));
          return;
        }
        let body = '';
        req.on('data', chunk => { body += chunk; if (body.length > 12000) req.destroy(); });
        req.on('end', async () => {
          try {
            const payload = JSON.parse(body || '{}');
            const leadId = String(payload.leadId || '').trim();
            const action = String(payload.action || '').toUpperCase();
            if (!leadId || !['ASSIGN', 'UNASSIGN'].includes(action)) throw new Error('Valid lead and action are required.');
            const existingRows = await dbRequest('lead_assignments', 'GET', '?lead_id=eq.' + encodeURIComponent(leadId) + '&select=*');
            const existing = existingRows[0] || null;
            const requestedReason = String(payload.reason || '').trim().slice(0, 500);
            if (action === 'ASSIGN' && existing?.assignee_id &&
                String(existing.assignee_id) !== String(payload.targetId || '') && !requestedReason) {
              throw new Error('A reassignment reason is required before changing lead ownership.');
            }
            // Managers may assign or unassign any lead; associate-to-manager team partitioning is intentionally disabled.
            let next = { lead_id: leadId, manager_id: null, assignee_id: null, assignee_name: null, assignee_role: null, updated_by: actorId, updated_by_name: actorName, updated_at: new Date().toISOString() };
            if (action === 'ASSIGN') {
              const targetId = String(payload.targetId || '').trim();
              if (!targetId) throw new Error('Choose a Manager or Associate.');
              const target = await authStore.getAccountDurable(targetId);
              if (!target) throw new Error('Selected employee account was not found.');
              const targetRole = String(target.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
              const targetIsManager = targetRole === 'MANAGER';
              const targetIsAssociate = ['STAFF', 'SALES_AGENT', 'AGENT', 'ASSOCIATE'].includes(targetRole);
              if (isAdmin && !targetIsManager && !targetIsAssociate) throw new Error('Admin can assign leads only to Managers or Associates.');
              if (isManager && !targetIsAssociate) throw new Error('Managers can assign leads only to Associates.');
              if (isAssociate) {
                res.writeHead(403, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: false, error: 'Associates cannot reassign leads.' }));
                return;
              }
              next.manager_id = isManager ? actorId : (targetIsManager ? target.id : null);
              next.assignee_id = target.id;
              next.assignee_name = target.name;
              next.assignee_role = targetRole;
            } else {
              if (isAssociate) {
                res.writeHead(403, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: false, error: 'Associates cannot unassign leads.' }));
                return;
              }
              // A true unassign clears the assignee for both Admin and Manager.
            }
            const history = {
              lead_id: leadId, action: action === 'ASSIGN' ? 'ASSIGNED' : 'UNASSIGNED',
              previous_manager_id: existing?.manager_id || null,
              previous_assignee_id: existing?.assignee_id || null,
              previous_assignee_name: existing?.assignee_name || null,
              new_manager_id: next.manager_id, new_assignee_id: next.assignee_id,
              new_assignee_name: next.assignee_name, actor_id: actorId, actor_name: actorName
            };
            if (existing) {
              await dbRequest('lead_assignments', 'PATCH', '?lead_id=eq.' + encodeURIComponent(leadId), next);
            } else if (next.assignee_id) {
              await dbRequest('lead_assignments', 'POST', '', next);
            } else {
              // Keep an explicit unassigned row for auditable Admin unassignments.
              await dbRequest('lead_assignments', 'POST', '', next);
            }
            let historySaved = true;
            try {
              await dbRequest('lead_assignment_history', 'POST', '', history);
            } catch (historyError) {
              historySaved = false;
              console.warn('Lead assignment saved, but history could not be recorded:', historyError.message);
            }

            // A lead assignment creates one server-authoritative first-action task.
            // Reassignment/unassignment cancels the previous assignee's open task
            // and closes every reminder tied to that task before a new lifecycle starts.
            let leadActionNotificationCreated = false;
            let leadActionWorkflowWarning = '';
            const assignmentChanged = action === 'UNASSIGN' ||
              String(existing?.assignee_id || '') !== String(next.assignee_id || '');
            let stageReset = false;
            if (assignmentChanged) {
              try {
                if (action === 'ASSIGN' && next.assignee_id) {
                  const latestStageRows = await dbRequest('bnr_lead_actions', 'GET',
                    '?select=activity_type,activity_data&lead_id=eq.' + encodeURIComponent(leadId) +
                    '&activity_type=in.(STAGE_UPDATE,STAGE_RESET)&order=created_at.desc&limit=1');
                  const previousStage = String(
                    latestStageRows.length
                      ? (latestStageRows[0].activity_type === 'STAGE_RESET' ? 'NEW' : (latestStageRows[0].activity_data?.newStage || 'NEW'))
                      : (payload.leadStage || 'NEW')
                  ).toUpperCase();
                  const resetAt = new Date();
                  const resetAction = {
                    id: 'la_reset_' + crypto.randomUUID(), lead_id: leadId, activity_type: 'STAGE_RESET',
                    title: 'Lead cycle restarted on reassignment: ' + previousStage + ' → NEW',
                    assigned_to: next.assignee_id, assigned_name: next.assignee_name || '',
                    created_by: actorId, created_by_name: actorName,
                    due_at: resetAt.toISOString(), status: 'COMPLETED',
                    completion_note: 'Management reassigned the lead; the new owner starts a fresh lead cycle.',
                    completed_at: resetAt.toISOString(), completed_by: actorId,
                    activity_data: { previousStage, newStage: 'NEW', previousAssigneeId: existing?.assignee_id || null,
                      previousAssigneeName: existing?.assignee_name || null, newAssigneeId: next.assignee_id,
                      newAssigneeName: next.assignee_name || '', reassignmentReason: requestedReason,
                      source: 'MANAGEMENT_REASSIGNMENT' },
                    created_at: resetAt.toISOString(), updated_at: resetAt.toISOString()
                  };
                  await dbRequest('bnr_lead_actions', 'POST', '', resetAction);
                  stageReset = true;
                }
                const pendingActions = await dbRequest('bnr_lead_actions', 'GET',
                  '?select=*&lead_id=eq.' + encodeURIComponent(leadId) + '&activity_type=eq.FIRST_CONTACT&status=eq.PENDING&limit=100');
                for (const pendingAction of pendingActions) {
                  const cancelledAt = new Date();
                  await dbRequest('bnr_lead_actions', 'PATCH',
                    '?id=eq.' + encodeURIComponent(pendingAction.id) + '&status=eq.PENDING',
                    { status: 'CANCELLED', completion_note: action === 'UNASSIGN'
                      ? 'Lead was unassigned by management.'
                      : 'Lead was reassigned by management.',
                      completed_at: cancelledAt.toISOString(), completed_by: actorId,
                      updated_at: cancelledAt.toISOString() });
                  await dbRequest('bnr_notifications', 'PATCH',
                    '?metadata->>leadActionId=eq.' + encodeURIComponent(pendingAction.id) +
                    '&status=not.in.(ACTION_COMPLETED,CLOSED)',
                    { status: 'CLOSED', next_escalation_at: null, updated_at: cancelledAt.toISOString() });
                }

                if (action === 'ASSIGN' && next.assignee_id) {
                  const actionId = 'la_assign_' + crypto.randomUUID();
                  const createdAt = new Date();
                  const dueAt = new Date(createdAt.getTime() + 30 * 60 * 1000);
                  const leadName = String(payload.leadName || 'Assigned lead').trim().slice(0, 180);
                  const leadAction = {
                    id: actionId, lead_id: leadId, activity_type: 'FIRST_CONTACT',
                    title: 'First contact required: ' + leadName,
                    assigned_to: next.assignee_id, assigned_name: next.assignee_name || '',
                    created_by: actorId, created_by_name: actorName,
                    due_at: dueAt.toISOString(), status: 'PENDING',
                    activity_data: { clientName: leadName, source: 'LEAD_ASSIGNMENT', assignedBy: actorName },
                    created_at: createdAt.toISOString(), updated_at: createdAt.toISOString()
                  };
                  await dbRequest('bnr_lead_actions', 'POST', '', leadAction);
                  const notifications = await notificationEngine.createForRecipients({
                    eventKey: 'lead-assigned-' + actionId,
                    recipients: [{ id: next.assignee_id, role: next.assignee_role || 'ASSOCIATE' }],
                    title: 'New Lead Assigned: ' + leadName,
                    body: 'Contact the client and update the lead stage in the CRM to confirm your action. Management will be notified if this remains pending.',
                    category: 'LEAD_ACTION', severity: 'REMINDER', actionRequired: true,
                    dueAt: dueAt.toISOString(), nextEscalationAt: dueAt.toISOString(),
                    metadata: { lifecycleId: 'lead-assignment-' + actionId,
                      leadActionId: actionId, leadId, targetTab: 'leads',
                      assignedTo: next.assignee_id, assignedName: next.assignee_name || '',
                      source: 'LEAD_ASSIGNMENT' }
                  });
                  leadActionNotificationCreated = notifications.length > 0;
                }
              } catch (workflowError) {
                leadActionWorkflowWarning = 'Assignment saved, but the automatic lead-action notification could not be created.';
                console.warn('Lead assignment notification workflow failed:', workflowError.message);
              }
            }
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({
              ok: true, assignment: next, historySaved, stageReset,
              leadActionNotificationCreated, leadActionWorkflowWarning
            }));
          } catch (error) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: error.message || 'Unable to update lead assignment.' }));
          }
        });
        return;
      } catch (error) {
        res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: error.message || 'Unable to load lead assignments.' }));
        return;
      }
    }

    // Handle assets from /assets/ or /public/assets/ (with HTTP Range support for iOS Safari video)
    if (pathname.startsWith('/assets/')) {
      const relativeAsset = pathname.replace(/^\/assets\//, '');
      const assetsRoot = path.resolve(PUBLIC_DIR, 'assets') + path.sep;
      const assetPath = path.resolve(PUBLIC_DIR, 'assets', relativeAsset);
      if (!assetPath.startsWith(assetsRoot)) {
        res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
        res.end('Not Found');
        return;
      }
      if (fs.existsSync(assetPath) && fs.statSync(assetPath).isFile()) {
        const stat = fs.statSync(assetPath);
        const ext = path.extname(assetPath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const range = req.headers.range;

        if (range && ext === '.mp4') {
          const parts = range.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
          const chunkSize = (end - start) + 1;
          const stream = fs.createReadStream(assetPath, { start, end });
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunkSize,
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=86400'
          });
          stream.pipe(res);
          return;
        }

        safeServeFile(assetPath, res, {
          'Content-Type': contentType,
          'Content-Length': stat.size,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=86400'
        });
        return;
      }
    }

    if (pathname === '/data_properties.js' && req.method === 'GET') {
      const propertySession = await requireAuthenticatedSession(req, res);
      if (!propertySession) return;
      const propertyPath = path.join(WEB_DIR, 'data_properties.js');
      if (!fs.existsSync(propertyPath)) { res.writeHead(404); res.end('Not Found'); return; }
      safeServeFile(propertyPath, res, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'private, no-store, max-age=0', 'Vary': 'Cookie, Authorization' });
      return;
    }

    // Check if requesting a direct file in web/
    if (pathname !== '/' && pathname.length > 1) {
      const relativeRequestPath = pathname.replace(/^\/+/, '');
      const directFile = path.resolve(WEB_DIR, relativeRequestPath);
      const webRoot = path.resolve(WEB_DIR) + path.sep;
      const blockedPrivateFile = /(^|\/)(?:employee_accounts_store|team_attendance_store|password_reset_requests|admin_email_inbox|active_sessions_store|broker_contacts_store|property_inventory_store|auth_store|supabase_session_store|broker_connect_supabase_store|persistence_adapter|brevo_email_service|test_bulk_ai_scraper)(?:\.[^/]*)?$|\.(?:bak|backup|jks|keystore|pem|key)$/i.test(relativeRequestPath) || /(?:^|\/)(?:backup|backups|staging)(?:\/|$)/i.test(relativeRequestPath);
      if (!directFile.startsWith(webRoot) || blockedPrivateFile) { res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end('Not Found'); return; }
      if (fs.existsSync(directFile) && fs.statSync(directFile).isFile()) {
        const ext = path.extname(directFile).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        safeServeFile(directFile, res, {
          'Content-Type': contentType,
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
        return;
      }
    }

    // Default SPA fallback: serve web/index.html
    const indexPath = path.join(WEB_DIR, 'index.html');
    if (fs.existsSync(indexPath)) {
      safeServeFile(indexPath, res, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      });
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
    }
  } catch (err) {
    console.warn('Request handler error:', err.message);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
    }
    res.end('Internal Server Error');
  }
});

process.on('uncaughtException', (err) => {
  console.warn('Uncaught exception handled safely:', err.message);
});

process.on('unhandledRejection', (err) => {
  console.warn('Unhandled rejection handled safely:', err);
});

let notificationSchedulerRunning = false;
async function processDueCentralNotifications() {
  if (notificationSchedulerRunning) return;
  notificationSchedulerRunning = true;
  try {
    const now = new Date();
    // Resolve management recipients from the trusted employee store on each
    // scheduler pass so role/status changes take effect without a redeploy.
    const employees = await authStore.listEmployeeAccountsDurable();
    const managementRecipients = employees
      .filter(employee => {
        const role = String(employee.role || '').toUpperCase().replace(/[\s-]+/g, '_');
        return ['ADMIN', 'ROOT_ADMIN', 'MANAGER'].includes(role) &&
          String(employee.status || 'ACTIVE').toUpperCase() === 'ACTIVE';
      })
      .map(employee => ({ id: employee.id, role: employee.role }));
    const activated = await notificationEngine.activateDue(now, managementRecipients);
    if (activated.length) console.log('Central notification scheduler processed', activated.length, 'due/escalated notification(s).');
  } catch (error) {
    // A missing migration/configuration must never interrupt CRM requests.
    console.warn('Central notification scheduler is waiting for database setup:', error.message);
  } finally {
    notificationSchedulerRunning = false;
  }
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Bombay Nest Realities Web Preview server running on http://0.0.0.0:${PORT}`);
  processDueCentralNotifications();
  setInterval(processDueCentralNotifications, 15 * 1000).unref();

  // One safe startup diagnostic: validates Brevo auth and Titan SMTP login only.
  // It never sends an email and never logs provider credentials or raw responses.
  setTimeout(() => {
    brevoEmailService.verifyProviders()
      .then(status => console.info('[BNR_EMAIL_PROVIDER_AUDIT]', JSON.stringify(status)))
      .catch(() => console.warn('[BNR_EMAIL_PROVIDER_AUDIT]', JSON.stringify({ category: 'DIAGNOSTIC_FAILED' })));
  }, 1500).unref();
});
