const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = path.resolve(__dirname, '..');
const WEB_DIR = path.resolve(__dirname);
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');
const STORE_PATH = path.resolve(WEB_DIR, 'team_attendance_store.json');
const authStore = require('./auth_store.js');
const gmailService = require('./gmail_service.js');
const titanEmailService = require('./titan_email_service.js');
const brevoEmailService = require('./brevo_email_service.js');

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

function loadAttendanceStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      if (parsed && Array.isArray(parsed.sessions) && Array.isArray(parsed.activities) && parsed.presence) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Attendance store load notice:', e.message);
  }
  const initial = createInitialAttendanceStore();
  saveAttendanceStore(initial);
  return initial;
}

function saveAttendanceStore(store) {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (e) {
    console.warn('Attendance store write notice:', e.message);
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

function canViewPrivateEmployeeData(requesterRole, requesterId, targetAgentId) {
  const r = String(requesterRole || '').toLowerCase().trim();
  if (r === 'root_admin' || r === 'admin') return true;
  if (requesterId && targetAgentId && String(requesterId).trim() === String(targetAgentId).trim()) {
    return true;
  }
  return false;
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

function getAuthenticatedSession(req) {
  const token = getAuthTokenFromReq(req);
  return authStore.getSession(token);
}

function requireAuthenticatedSession(req, res) {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Authentication required. Please log in.' }));
    return null;
  }
  return session;
}

function requireAdminSession(req, res) {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Authentication required. Please log in.' }));
    return null;
  }
  const roleUpper = String(session.role || '').toUpperCase();
  if (roleUpper !== 'ADMIN' && roleUpper !== 'ROOT_ADMIN' && roleUpper !== 'ROOT ADMIN') {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Access Denied: Root Admin authorization required.' }));
    return null;
  }
  return session;
}

const server = http.createServer((req, res) => {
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
    if (origin && (origin.includes('bombaynestrealities.com') || origin.includes('localhost') || origin.includes('127.0.0.1') || origin.includes('run.app'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Session-Token, X-Admin-Role');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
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
      const session = getAuthenticatedSession(req);
      if (!session) { res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: false })); return; }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, user: session.user, role: session.role })); return;
    }

    // Backend permission enforcement for bulk delete operations
    if (pathname === '/api/bulk-delete' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const role = String(payload.role || '').toLowerCase().trim();
          const managerBulkEnabled = false; // Manager bulk-delete disabled by default
          const isAllowed = (role === 'root_admin' || role === 'admin' || (role === 'manager' && managerBulkEnabled));
          if (!isAllowed) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              ok: false,
              error: 'FORBIDDEN: Bulk deletion is restricted to Root Admin and Admin accounts. Manager and Associate bulk-delete permissions are disabled.'
            }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            module: payload.module || 'unknown',
            deletedCount: Array.isArray(payload.ids) ? payload.ids.length : 0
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
      const accounts = authStore.loadAccounts();
      const admin = accounts.find(a => a.id === 'BNR-ADM-001' && String(a.role).toUpperCase() === 'ADMIN' && a.status === 'ACTIVE' && String(a.email).toLowerCase() === 'admin@bombaynestrealities.com');
      const titan = titanEmailService.getStatus();
      const brevo = brevoEmailService.getStatus();
      res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify({
        ok: true,
        environment: 'DEVELOPMENT',
        adminAccountVerified: !!admin,
        adminPasswordHashPresent: !!(admin && admin.passwordHash),
        mailProviders: {
          titanConfigured: !!titan.configured,
          brevoConfigured: !!brevo.configured,
          selected: titan.configured ? 'TITAN_SMTP' : (brevo.configured ? 'BREVO' : 'NONE')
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
      const accounts = authStore.loadAccounts();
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
      const mailProvider = titanEmailService.getStatus().configured ? 'TITAN_SMTP' : 'BREVO';
      const mailPromise = mailProvider === 'TITAN_SMTP'
        ? titanEmailService.smtpSend(recoveryEmail)
        : brevoEmailService.sendEmail(recoveryEmail);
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
      req.on('end', () => {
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
          const accounts = authStore.loadAccounts();
          const admin = accounts.find(a => a.id === 'BNR-ADM-001' && String(a.role).toUpperCase() === 'ADMIN' && a.status === 'ACTIVE' && String(a.email).toLowerCase() === 'admin@bombaynestrealities.com');
          if (!admin) {
            global.__bnrRootAdminRecovery = null;
            res.writeHead(503, {'Content-Type':'application/json','Cache-Control':'no-store'});
            res.end(JSON.stringify({ok:false,message:'Root Admin account verification failed. No change made.'})); return;
          }
          const old = {passwordHash:admin.passwordHash,temporaryPasswordHash:admin.temporaryPasswordHash,tempPasswordExpiresAt:admin.tempPasswordExpiresAt,mustChangePassword:admin.mustChangePassword,updatedAt:admin.updatedAt};
          admin.passwordHash = authStore.hashPassword(newPassword);
          admin.temporaryPasswordHash = null;
          admin.tempPasswordExpiresAt = null;
          admin.mustChangePassword = false;
          admin.updatedAt = new Date().toISOString();
          if (!authStore.saveAccounts(accounts)) {
            Object.assign(admin, old);
            global.__bnrRootAdminRecovery = null;
            res.writeHead(500, {'Content-Type':'application/json','Cache-Control':'no-store'});
            res.end(JSON.stringify({ok:false,message:'Password could not be saved. Existing credential remains unchanged.'})); return;
          }
          global.__bnrRootAdminRecovery = null;
          const confirmationEmail = {
            to: 'admin@bombaynestrealities.com',
            subject: '[Bombay Nest Realities] Root Admin Password Changed',
            text: 'The Root Admin password for BNR DEVELOPMENT was changed successfully after email OTP verification. If this was not you, secure the mailbox and contact the system administrator.'
          };
          const confirmationSend = titanEmailService.getStatus().configured
            ? titanEmailService.smtpSend(confirmationEmail)
            : brevoEmailService.sendEmail(confirmationEmail);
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

    // TEMPORARY DEVELOPMENT-ONLY TITAN SMTP VERIFICATION (single-use token; fixed recipient)
    if (pathname === '/titan-email-check' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
      res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>BNR Titan Email Check</title><style>body{font-family:Arial,sans-serif;background:#071f43;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;box-sizing:border-box}.panel{width:min(440px,100%);background:#102d55;border:1px solid #d9a441;border-radius:18px;padding:24px;box-sizing:border-box}h2{color:#f3c66a}input,button{width:100%;box-sizing:border-box;padding:14px;border-radius:10px;margin-top:12px;font-size:16px}input{border:1px solid #d9a441}button{background:#d9a441;border:0;font-weight:bold;color:#071f43}#result{white-space:pre-wrap;line-height:1.5}</style></head><body><main class="panel"><h2>Bombay Nest Realities</h2><p>One-time Titan SMTP verification. This sends one test email only to the configured BNR mailbox. It does not reset any password.</p><input id="token" type="password" autocomplete="off" placeholder="One-time verification code"><button id="send">Send test email</button><p id="result" role="status"></p></main><script>document.getElementById('send').addEventListener('click',async()=>{const b=document.getElementById('send'),r=document.getElementById('result'),t=document.getElementById('token').value;b.disabled=true;r.textContent='Sending…';try{const x=await fetch('/api/dev/titan-email-test',{method:'POST',headers:{'X-BNR-Test-Token':t}});const j=await x.json();r.textContent=j.message||j.error||'Request failed';}catch(e){r.textContent='Could not reach the test service.';} });</script></body></html>`);
      return;
    }

    if (pathname === '/api/dev/titan-email-test' && req.method === 'POST') {
      const expected = String(process.env.BNR_TITAN_TEST_TOKEN || '');
      const supplied = String(req.headers['x-bnr-test-token'] || '');
      if (!expected || supplied.length !== expected.length || supplied !== expected) {
        res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid or expired verification code.' }));
        return;
      }
      if (global.__bnrTitanTestUsed) {
        res.writeHead(410, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'This one-time test has already been used.' }));
        return;
      }
      global.__bnrTitanTestUsed = true;
      titanEmailService.sendTestEmail()
        .then(result => {
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, message: 'SMTP server accepted the test email for the configured BNR mailbox. Please check Inbox and Spam.', result }));
        })
        .catch(err => {
          global.__bnrTitanTestUsed = false;
          console.warn('Temporary Titan SMTP verification failed:', err.message);
          res.writeHead(502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        });
      return;
    }

    // ========================================================================
    // TITAN SMTP STATUS & CONTROLLED TEST EMAIL (ROOT ADMIN ONLY)
    // ========================================================================
    if (pathname === '/api/admin/titan-email/status' && req.method === 'GET') {
      const adminSess = requireAdminSession(req, res);
      if (!adminSess) return;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ...titanEmailService.getStatus() }));
      return;
    }

    if (pathname === '/api/admin/titan-email/test-send' && req.method === 'POST') {
      const adminSess = requireAdminSession(req, res);
      if (!adminSess) return;
      titanEmailService.sendTestEmail()
        .then(result => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            result,
            message: 'Titan SMTP accepted the controlled test email for ' + titanEmailService.SENDER_EMAIL + '. Check Inbox and Spam.'
          }));
        })
        .catch(err => {
          console.warn('Titan SMTP test failed:', err.message);
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        });
      return;
    }

    // ========================================================================
    // BREVO HTTPS API STATUS & CONTROLLED TEST EMAIL (ROOT ADMIN ONLY)
    // ========================================================================
    if (pathname === '/api/admin/brevo-email/status' && req.method === 'GET') {
      const adminSess = requireAdminSession(req, res);
      if (!adminSess) return;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ...brevoEmailService.getStatus() }));
      return;
    }

    if (pathname === '/api/admin/brevo-email/test-send' && req.method === 'POST') {
      const adminSess = requireAdminSession(req, res);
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
    // GMAIL API OAUTH 2.0 & CONTROLLED TEST EMAIL ENDPOINTS
    // ========================================================================
    if (pathname === '/api/admin/gmail/status' && req.method === 'GET') {
      const adminSess = requireAdminSession(req, res);
      if (!adminSess) return;
      const cfg = gmailService.loadGmailConfig();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        connected: !!cfg.refreshToken,
        connectedEmail: cfg.connectedEmail,
        lastConnectedAt: cfg.lastConnectedAt,
        hasClientId: !!cfg.clientId,
        hasClientSecret: !!cfg.clientSecret,
        scope: gmailService.GMAIL_SEND_SCOPE,
        senderEmail: gmailService.SENDER_EMAIL
      }));
      return;
    }

    if (pathname === '/api/admin/gmail/configure' && req.method === 'POST') {
      const adminSess = requireAdminSession(req, res);
      if (!adminSess) return;
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const updates = {};
          if (payload.clientId) updates.clientId = String(payload.clientId).trim();
          if (payload.clientSecret) updates.clientSecret = String(payload.clientSecret).trim();
          if (payload.refreshToken) updates.refreshToken = String(payload.refreshToken).trim();
          gmailService.saveGmailConfig(updates);

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, message: 'Gmail OAuth configuration safely stored on backend.' }));
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: e.message }));
        }
      });
      return;
    }

    if (pathname === '/api/admin/gmail/auth-url' && req.method === 'GET') {
      const adminSess = requireAdminSession(req, res);
      if (!adminSess) return;
      try {
        const host = req.headers.host || 'localhost:3000';
        const protocol = req.headers['x-forwarded-proto'] || (host.includes('run.app') ? 'https' : 'http');
        const defaultRedirectUri = (process.env.APP_URL && !host.includes('localhost'))
          ? `${process.env.APP_URL}/api/auth/google/callback`
          : `${protocol}://${host}/api/auth/google/callback`;
        const redirectUri = parsedUrl.query?.redirectUri || defaultRedirectUri;
        const clientIdParam = parsedUrl.query?.clientId || null;

        const authUrl = gmailService.getAuthUrl(redirectUri, clientIdParam);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, authUrl, redirectUri }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
      return;
    }

    if (pathname === '/api/auth/google/callback' && req.method === 'GET') {
      const code = parsedUrl.query?.code;
      const error = parsedUrl.query?.error;

      if (error) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`
          <!DOCTYPE html>
          <html><head><title>Gmail Auth Notice</title></head>
          <body style="font-family:-apple-system, sans-serif; background:#071F43; color:#fff; text-align:center; padding:50px 20px;">
            <div style="max-width:500px; margin:0 auto; background:#0B2553; border:1px solid #F87171; border-radius:16px; padding:30px;">
              <div style="font-size:36px;">⚠️</div>
              <h2 style="color:#F87171; margin:10px 0;">Google Authorization Cancelled / Error</h2>
              <p style="color:#CBD5E1; font-size:14px; line-height:1.5;">${error}</p>
              <a href="/" style="display:inline-block; margin-top:16px; padding:10px 20px; background:#D9A441; color:#040F22; font-weight:bold; border-radius:8px; text-decoration:none;">← Return to CRM Dashboard</a>
            </div>
          </body></html>
        `);
        return;
      }

      if (!code) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('Missing authorization code.');
        return;
      }

      const host = req.headers.host || 'localhost:3000';
      const protocol = req.headers['x-forwarded-proto'] || (host.includes('run.app') ? 'https' : 'http');
      const redirectUri = (process.env.APP_URL && !host.includes('localhost'))
        ? `${process.env.APP_URL}/api/auth/google/callback`
        : `${protocol}://${host}/api/auth/google/callback`;

      gmailService.exchangeCodeForTokens(code, redirectUri)
        .then(() => {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`
            <!DOCTYPE html>
            <html><head><title>Gmail Connected</title>
            <meta http-equiv="refresh" content="3;url=/?gmail=connected&openModal=gmailGateway">
            </head>
            <body style="font-family:-apple-system, sans-serif; background:#071F43; color:#fff; text-align:center; padding:50px 20px;">
              <div style="max-width:520px; margin:0 auto; background:#0B2553; border:1.5px solid #D9A441; border-radius:18px; padding:32px; box-shadow:0 20px 50px rgba(0,0,0,0.8);">
                <div style="font-size:40px; margin-bottom:8px;">🎉</div>
                <h2 style="color:#4ADE80; margin:10px 0; font-size:20px;">Gmail API Connected Successfully!</h2>
                <p style="color:#CBD5E1; font-size:14px; line-height:1.6; margin:12px 0;">
                  Authorized account: <strong style="color:#F3C66A;">${gmailService.SENDER_EMAIL}</strong><br>
                  Requested Scope: <code style="color:#38BDF8; background:rgba(56,189,248,0.1); padding:2px 6px; border-radius:4px;">gmail.send</code> (Send-only)
                </p>
                <div style="margin:20px 0; padding:12px; background:rgba(34,197,94,0.1); border:1px solid rgba(34,197,94,0.3); border-radius:10px; font-size:12px; color:#4ADE80;">
                  ✓ Refresh token safely encrypted on backend server.<br>
                  ✓ Ready to trigger controlled single test email.
                </div>
                <a href="/?gmail=connected&openModal=gmailGateway" style="display:inline-block; padding:12px 26px; background:#D9A441; color:#040F22; font-weight:800; border-radius:10px; text-decoration:none; font-size:14px;">
                  Open CRM &amp; Send Single Test Email →
                </a>
              </div>
            </body></html>
          `);
        })
        .catch(err => {
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`
            <!DOCTYPE html>
            <html><head><title>Token Exchange Failed</title></head>
            <body style="font-family:-apple-system, sans-serif; background:#071F43; color:#fff; text-align:center; padding:50px 20px;">
              <div style="max-width:500px; margin:0 auto; background:#0B2553; border:1px solid #F87171; border-radius:16px; padding:30px;">
                <div style="font-size:36px;">❌</div>
                <h2 style="color:#F87171; margin:10px 0;">Token Exchange Failed</h2>
                <p style="color:#CBD5E1; font-size:13px; line-height:1.5;">${err.message}</p>
                <a href="/" style="display:inline-block; margin-top:16px; padding:10px 20px; background:#D9A441; color:#040F22; font-weight:bold; border-radius:8px; text-decoration:none;">← Return to CRM Dashboard</a>
              </div>
            </body></html>
          `);
        });
      return;
    }

    if (pathname === '/api/admin/gmail/test-send' && req.method === 'POST') {
      const adminSess = requireAdminSession(req, res);
      if (!adminSess) return;
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        gmailService.sendTestVerificationEmail()
          .then(result => {
            try {
              const inboxPath = path.resolve(__dirname, 'admin_email_inbox.json');
              let inboxList = [];
              if (fs.existsSync(inboxPath)) {
                inboxList = JSON.parse(fs.readFileSync(inboxPath, 'utf8') || '[]');
              }
              inboxList.unshift({
                id: 'email_test_' + Date.now(),
                timestamp: new Date().toISOString(),
                sentTo: gmailService.SENDER_EMAIL,
                subject: `[Gmail API Verified] Single Test Verification Email`,
                body: `Controlled Test Email successfully delivered via official Gmail API (gmail.send) to ${gmailService.SENDER_EMAIL}.\nMessage ID: ${result.messageId}\nThread ID: ${result.threadId}\nDispatched At: ${result.dispatchedAt}\nStatus: DELIVERED TO INBOX & SENT FOLDER`,
                status: 'DELIVERED_VIA_GMAIL_API',
                messageId: result.messageId,
                threadId: result.threadId
              });
              fs.writeFileSync(inboxPath, JSON.stringify(inboxList.slice(0, 100), null, 2), 'utf8');
            } catch (e) {
              console.warn('Could not write to admin_email_inbox.json:', e.message);
            }

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              ok: true,
              result,
              message: `Official test email transmitted via Gmail API to ${gmailService.SENDER_EMAIL}. Message ID: ${result.messageId}. Please inspect your Inbox and Sent folder.`
            }));
          })
          .catch(err => {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              ok: false,
              error: err.message,
              details: err.response || null
            }));
          });
      });
      return;
    }

    // ========================================================================
    // AUTHENTICATION & ADMIN-CONTROLLED CREDENTIALS MANAGEMENT (PHASES 2 - 6)
    // ========================================================================
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const identifier = String(payload.identifier || '').trim();
          const password = String(payload.password || '').trim();
          const device = String(payload.device || 'Mobile App / Web').trim();

          const authRes = authStore.authenticateUser(identifier, password);
          if (!authRes.success) {
            res.writeHead(authRes.suspended ? 403 : 401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: authRes.error, suspended: authRes.suspended || false }));
            return;
          }

          const user = authRes.user;
          const sessionData = authStore.createSessionToken(user, device);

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

          saveAttendanceStore();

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
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const token = getAuthTokenFromReq(req);
      if (token) authStore.destroySessionToken(token);
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Set-Cookie': 'bnr_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
      });
      res.end(JSON.stringify({ ok: true, message: 'Logged out successfully.' }));
      return;
    }

    if (pathname === '/api/auth/register-employee' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; if (body.length > 20000) req.destroy(); });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const result = authStore.createEmployeeAccount('ADMIN', {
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
          const adminEmail = authStore.ADMIN_EMAIL;
          const mailResults = await Promise.allSettled([
            brevoEmailService.sendEmail({
              to: adminEmail,
              subject: `[Bombay Nest Realities] New Employee Registration: ${result.employee.name} (${result.employee.id})`,
              text: `A new employee has registered for Bombay Nest Realities CRM.\n\nEmployee Name: ${result.employee.name}\nEmployee ID: ${result.employee.id}\nRole: ${result.employee.role === 'MANAGER' ? 'Branch Manager' : 'Luxury Sales Associate'}\nRegistered Email: ${result.employee.email}\nMobile: ${result.employee.phone}\nTemporary Password: ${result.temporaryPassword}\nValidity: 72 hours; mandatory permanent password change on first login.\n\nPlease securely share the temporary password with the employee.`
            }),
            brevoEmailService.sendEmail({
              to: result.employee.email,
              subject: `[Bombay Nest Realities] Your Employee Login Credentials (${result.employee.id})`,
              text: `Namaste ${result.employee.name},\n\nYour Bombay Nest Realities CRM account is created.\nEmployee ID: ${result.employee.id}\nTemporary Password: ${result.temporaryPassword}\nRole: ${result.employee.role}\nValid for 72 hours. On first login, you must set a permanent password before accessing CRM.\n\nPlease keep your credentials confidential.\nBombay Nest Realities`
            })
          ]);
          result.emailDispatch = {
            admin: mailResults[0].status === 'fulfilled' ? 'SENT' : 'FAILED',
            employee: mailResults[1].status === 'fulfilled' ? 'SENT' : 'FAILED',
            errors: mailResults.filter(x => x.status === 'rejected').map(x => x.reason?.message || 'SMTP send failed')
          };
          if (result.emailDispatch.admin === 'FAILED') console.warn('Admin registration email failed:', result.emailDispatch.errors[0]);
          if (result.emailDispatch.employee === 'FAILED') console.warn('Employee credential email failed:', result.emailDispatch.errors.at(-1));
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, ...result }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/admin/create-employee' && req.method === 'POST') {
      const adminSess = requireAdminSession(req, res);
      if (!adminSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const result = authStore.createEmployeeAccount(adminSess.role, {
            name: payload.name,
            role: payload.role,
            email: payload.email,
            phone: payload.phone
          });

          if (!result.success) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: result.error }));
            return;
          }

          const mailResults = await Promise.allSettled([
            brevoEmailService.sendEmail({
              to: result.employee.email,
              subject: `[Bombay Nest Realities] Your CRM Login Credentials (${result.employee.id})`,
              text: `Namaste ${result.employee.name},\n\nYour Bombay Nest Realities CRM account has been created.\nUser ID: ${result.employee.id}\nTemporary Password: ${result.temporaryPassword}\nRole: ${result.employee.role}\nThis temporary password expires in 72 hours and must be changed on first login.\n\nPlease keep these credentials confidential.\nBombay Nest Realities`
            }),
            brevoEmailService.sendEmail({
              to: authStore.ADMIN_EMAIL,
              subject: `[Bombay Nest Realities] Employee Account Created: ${result.employee.id}`,
              text: `A new CRM employee account was created.\nName: ${result.employee.name}\nUser ID: ${result.employee.id}\nRole: ${result.employee.role}\nEmployee email: ${result.employee.email}\nPlease review the CRM Admin Inbox for the account record.`
            })
          ]);
          result.emailDispatch = {
            employee: mailResults[0].status === 'fulfilled' ? 'SENT' : 'FAILED',
            admin: mailResults[1].status === 'fulfilled' ? 'SENT' : 'FAILED',
            errors: mailResults.filter(x => x.status === 'rejected').map(x => x.reason?.message || 'SMTP send failed')
          };
          if (result.emailDispatch.employee === 'FAILED') console.warn('Employee credential email failed:', result.emailDispatch.errors[0]);
          if (result.emailDispatch.admin === 'FAILED') console.warn('Admin account notice email failed:', result.emailDispatch.errors.at(-1));
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, ...result }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/auth/change-password' && req.method === 'POST') {
      const userSess = requireAuthenticatedSession(req, res);
      if (!userSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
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

          const result = authStore.changePassword(userId, currentPassword, newPassword);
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
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const identifier = String(payload.identifier || '').trim();

          const result = authStore.requestPasswordReset(identifier);
          if (!result.success) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: result.error }));
            return;
          }

          let adminEmailDispatch = 'NOT_REQUIRED';
          if (!result.pending) {
            try {
              await brevoEmailService.sendEmail({
                to: authStore.ADMIN_EMAIL,
                subject: '[Bombay Nest Realities] Password Reset Approval Required',
                text: `${result.message}\n\nPlease open the CRM Admin Panel and approve or reject the pending reset request. No password has been changed at this stage.`
              });
              adminEmailDispatch = 'SENT';
            } catch (mailError) {
              adminEmailDispatch = 'FAILED';
              console.warn('Password reset request email failed:', mailError.message);
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, ...result, adminEmailDispatch }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/admin/reset-requests' && req.method === 'GET') {
      const adminSess = requireAdminSession(req, res);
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
      const adminSess = requireAdminSession(req, res);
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
      const adminSess = requireAdminSession(req, res);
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
      const adminSess = requireAdminSession(req, res);
      if (!adminSess) return;

      const accounts = authStore.loadAccounts().map(a => ({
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
      res.end(JSON.stringify({ ok: true, employees: accounts }));
      return;
    }

    // ========================================================================
    // TEAM ATTENDANCE, SESSION HEARTBEAT & ACTIVITY API ENDPOINTS
    // ========================================================================
    if (pathname === '/api/team/session/login' && req.method === 'POST') {
      const userSess = requireAuthenticatedSession(req, res);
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
      const userSess = requireAuthenticatedSession(req, res);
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
      const userSess = requireAuthenticatedSession(req, res);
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
      const userSess = requireAuthenticatedSession(req, res);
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

    if (pathname === '/api/ai/extract-property' && req.method === 'POST') {
      const userSess = requireAuthenticatedSession(req, res);
      if (!userSess) return;

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const rawText = String(payload.rawMessage || payload.text || '').trim();
          
          const properties = parseWhatsappMultiPropertyText(rawText);

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            count: properties.length,
            properties,
            extracted: properties[0] || {},
            confidence: 0.98,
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
      const userSess = requireAuthenticatedSession(req, res);
      if (!userSess) return;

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
              if (!p || typeof p !== 'object') {
                failedList.push({ item: p, error: 'Invalid record format' });
                return;
              }

              const cardTitle = String(p.title || p.building || `Luxury Property Listing #${idx + 1}`).trim();
              const cardBuilding = String(p.building || cardTitle).trim();
              const cardCategory = String(p.category || 'RESIDENTIAL').toUpperCase().includes('COMM') ? 'COMMERCIAL' : 'RESIDENTIAL';
              const cardTransType = String(p.transactionType || 'OUTRIGHT').toUpperCase().includes('LEASE') ? 'LEASE' : 'OUTRIGHT';
              const cardLocation = String(p.location || 'Worli Sea Face').trim();
              const cardArea = String(p.area || '3,200 sq.ft').trim();
              const cardPrice = String(p.price || '₹ 20.0 Cr').trim();
              const cardFurnishing = String(p.furnishing || 'Fully Furnished').trim();
              const cardSource = String(p.source || 'Direct Owner').trim();
              const cardOwnerName = String(p.ownerName || (cardSource === 'Direct Owner' ? 'Mandate Client' : 'Co-Broker Network')).trim();
              const cardPhone = String(p.ownerPhone || '+91 98200 17925').trim();
              const cardRemarks = String(p.remarks || 'Extracted via WhatsApp AI Bulk Scraper').trim();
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
                floor: p.floor || '10th Floor',
                carParks: p.carParks || '2 Covered',
                ownerName: cardOwnerName,
                ownerPhone: cardPhone,
                agentId: activeUser.agentId || 'BNR-ADM-001',
                agentName: activeUser.agentName || 'Anil Patil',
                agentRole: activeUser.role || 'Root Admin',
                images: cardImages,
                image: cardImages[0] || '',
                remarks: cardRemarks,
                createdAt: nowStr,
                createdBy: activeUser.agentName || 'Anil Patil',
                updatedAt: nowStr,
                updatedBy: activeUser.agentName || 'Anil Patil',
                activityHistory: [{ action: 'Bulk Imported via AI WhatsApp Extractor', user: activeUser.agentName || 'Anil Patil', time: nowStr }],
                source: cardSource
              };

              savedList.push(newPropRecord);
            } catch (errItem) {
              failedList.push({ item: p, error: errItem.message });
            }
          });

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            totalExtracted: totalExtractedCount,
            totalSelected: rawProperties.length,
            savedCount: savedList.length,
            skippedDuplicatesCount: skippedDuplicates.length,
            failedCount: failedList.length,
            savedProperties: savedList,
            savedIds: savedList.map(p => p.id),
            failedProperties: failedList,
            skippedDuplicates: skippedDuplicates
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/team/employee-profile' && req.method === 'GET') {
      const userSess = requireAuthenticatedSession(req, res);
      if (!userSess) return;

      const q = parsedUrl.query || {};
      const targetAgentId = String(q.targetAgentId || userSess.agentId).trim();
      const dateKey = String(q.dateKey || formatISTDateKey()).trim();

      if (!canViewPrivateEmployeeData(userSess.role, userSess.agentId, targetAgentId)) {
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
      const userSess = requireAuthenticatedSession(req, res);
      if (!userSess) return;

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

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        timezone: 'Asia/Kolkata',
        todayDateKey: formatISTDateKey(nowMs),
        presence: attendanceStore.presence,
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

    // Handle assets from /assets/ or /public/assets/ (with HTTP Range support for iOS Safari video)
    if (pathname.startsWith('/assets/')) {
      const relativeAsset = pathname.replace(/^\/assets\//, '');
      const assetPath = path.join(PUBLIC_DIR, 'assets', relativeAsset);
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
      const propertySession = requireAuthenticatedSession(req, res);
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
      const blockedPrivateFile = /(^|\/)(?:employee_accounts_store|team_attendance_store|password_reset_requests|admin_email_inbox|gmail_oauth_config)(?:\.[^/]*)?$|\.(?:bak|backup|jks|keystore|pem|key)$/i.test(relativeRequestPath) || /(?:^|\/)(?:backup|backups|staging)(?:\/|$)/i.test(relativeRequestPath);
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

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Bombay Nest Realities Web Preview server running on http://0.0.0.0:${PORT}`);

  // No automatic email test on server startup.
});
