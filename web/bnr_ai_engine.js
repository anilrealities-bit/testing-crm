'use strict';

// BNR Zero-Budget Assistant foundation.
// Deterministic, local processing only: no external AI provider, API key, or paid credits.

function clean(value) {
  return String(value == null ? '' : value).trim();
}

function firstMatch(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) return clean(match[1]);
  }
  return null;
}

function parseWhatsAppListing(rawText) {
  const raw = clean(rawText);
  if (!raw) {
    return { fields: {}, missingFields: ['title', 'location', 'area', 'price'], needsReview: true, confidence: 0, raw };
  }

  const lower = raw.toLowerCase();
  const lines = raw.split(/\r?\n/).map(clean).filter(Boolean);
  const title = clean(lines[0]).replace(/^(available|for sale|for rent|exclusive|direct owner)[:\s-]*/i, '') || null;
  const building = firstMatch(raw, [
    /(?:building|tower|society|project)\s*[:=-]\s*([^\n,;]+)/i,
    /\b(Samudra Mahal|Beaumonde|World One|Ahuja Towers|Imperial|Vivarea|Lodha Altamount|One Avighna|Omkar 1973|Three Sixty West|Palais Royale|Maker Maxity|One World Center|Express Towers|Godrej BKC|Raheja Artesia|Oberoi 360|Kanakia Paris|Shreepati Rise|Naman Midtown)\b/i
  ]) || title;
  const propertyType = firstMatch(raw, [
    /(?:property\s*type|type)\s*[:=-]\s*([^\n,;]+)/i,
    /\b(Apartment|Villa|Penthouse|Duplex|Office|Retail Shop|Showroom|Warehouse|Industrial)\b/i
  ]);
  const configuration = firstMatch(raw, [
    /(?:configuration|config|bhk)\s*[:=-]?\s*([1-6]\s*BHK|1\s*RK|Duplex|Penthouse|Bare Shell|Furnished Office)/i,
    /\b([1-6]\s*BHK|1\s*RK)\b/i
  ]);
  const brokerage = firstMatch(raw, [
    /(?:brokerage|commission)\s*[:=-]\s*([^\n,;]+)/i,
    /\b(1\s*month|15\s*days|1%|2%|As Agreed|No Brokerage)\b/i
  ]);
  const negotiable = /negotiable|neg\b/i.test(raw) ? 'Yes' : /fixed\b/i.test(raw) ? 'No' : null;
  const location = firstMatch(raw, [
    /(?:location|loc|area)\s*[:=-]\s*([^\n,;]+)/i,
    /\b(Worli Sea Face|Worli|Lower Parel|Prabhadevi|Bandra Kurla Complex|BKC|Marine Drive|Malabar Hill|Cuffe Parade|Mahalaxmi|Nariman Point|Parel|Colaba|Bandra West|Bandra East|Bandra|Juhu|Peddar Road|Altamount Road|Tardeo|Santacruz|Andheri West|Andheri East|Powai|Goregaon East|Goregaon West|Thane West|Navi Mumbai)\b/i
  ]);
  const area = firstMatch(raw, [
    /(?:carpet|area|size)\s*[:=-]?\s*([\d,]+\s*(?:sq\.?\s*ft|sqft|sq\s*feet))/i,
    /\b([\d,]+\s*(?:sq\.?\s*ft|sqft|sq\s*feet))\b/i
  ]);
  const price = firstMatch(raw, [
    /(?:demand|price|rent|quote|budget)\s*[:=-]\s*(₹?\s*[\d,.]+\s*(?:cr|crore|lakh|lac|l|k|\/mo|per month)?)/i,
    /(₹\s*[\d,.]+\s*(?:cr|crore|lakh|lac|l|k|\/mo)?)/i,
    /\b([\d,.]+\s*(?:cr|crore|lakh|lac|l|\/mo))\b/i
  ]);
  const phone = firstMatch(raw, [/(?:\+91[\s-]*)?([6-9]\d{9})/]);
  const floor = firstMatch(raw, [/(\d+(?:st|nd|rd|th)?\s*(?:floor|flr))/i]);
  const parking = firstMatch(raw, [/(\d+\s*(?:car parks?|parking|cp|covered))/i]);
  const furnishing = /bare shell/i.test(raw) ? 'Bare Shell'
    : /semi[- ]furnished/i.test(raw) ? 'Semi Furnished'
    : /fully furnished|furnished/i.test(raw) ? 'Fully Furnished'
    : /unfurnished/i.test(raw) ? 'Unfurnished'
    : null;
  const category = /commercial|office|retail|showroom|warehouse|industrial/i.test(lower) ? 'COMMERCIAL'
    : /residential|bhk|bedroom|apartment|flat|villa|penthouse/i.test(lower) ? 'RESIDENTIAL' : null;
  const transactionType = /rent|lease|per month|\/mo|monthly/i.test(lower) ? 'LEASE'
    : /sale|outright|for purchase/i.test(lower) ? 'OUTRIGHT' : null;
  const source = /co[- ]?broker|brokerage|broker side|broker|agent/i.test(lower) ? 'Broker'
    : /direct owner|owner direct|by owner|no brokerage/i.test(lower) ? 'Direct Owner' : null;

  const fields = { title, building, propertyType, configuration, brokerage, negotiable, location, area, price, phone, floor, parking, furnishing, category, transactionType, source };
  const required = ['title', 'location', 'area', 'price'];
  const missingFields = required.filter(key => !fields[key]);
  const extractedCount = Object.values(fields).filter(Boolean).length;
  const confidence = Math.round((extractedCount / Object.keys(fields).length) * 100) / 100;

  return { fields, missingFields, needsReview: missingFields.length > 0, confidence, raw };
}

function parseWhatsAppListings(rawText) {
  const raw = clean(rawText);
  if (!raw) return [];
  const blocks = raw.split(/\n\s*(?:-{3,}|\*{3,}|={3,})\s*\n|\n{2,}/).map(clean).filter(Boolean);
  return (blocks.length ? blocks : [raw]).map((block, index) => ({
    index: index + 1,
    ...parseWhatsAppListing(block)
  }));
}

function validatePropertyForSave(property) {
  const row = property && typeof property === 'object' ? property : {};
  const required = ['title', 'location', 'area', 'price', 'category', 'transactionType'];
  const missingFields = required.filter(key => !clean(row[key]));
  return { valid: missingFields.length === 0, missingFields };
}

function normalizeNumber(value) {
  const n = Number(String(value == null ? '' : value).replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function normalizePrice(value) {
  const raw = clean(value).toLowerCase().replace(/,/g, '');
  const amount = normalizeNumber(raw);
  if (!amount) return null;
  if (/\b(?:cr|crore|crores)\b/.test(raw)) return amount * 10000000;
  if (/\b(?:lakh|lakhs|lac|lacs|l)\b/.test(raw)) return amount * 100000;
  if (/\b(?:k|thousand)\b/.test(raw)) return amount * 1000;
  return amount;
}

function matchProperties(requirement, properties) {
  const req = typeof requirement === 'string' ? parseWhatsAppListing(requirement).fields : (requirement || {});
  const list = Array.isArray(properties) ? properties : [];
  const scored = list.map(property => {
    let score = 0;
    const reasons = [];
    const location = clean(property.location).toLowerCase();
    const wantedLocation = clean(req.location).toLowerCase();
    if (wantedLocation && location) {
      if (location === wantedLocation) { score += 40; reasons.push('Exact location'); }
      else if (location.includes(wantedLocation) || wantedLocation.includes(location)) { score += 25; reasons.push('Nearby/location match'); }
    }
    if (req.category && clean(property.category).toUpperCase() === clean(req.category).toUpperCase()) {
      score += 20; reasons.push('Property type match');
    }
    if (req.transactionType && clean(property.transactionType).toUpperCase() === clean(req.transactionType).toUpperCase()) {
      score += 15; reasons.push('Transaction match');
    }
    const wantedArea = normalizeNumber(req.area);
    const actualArea = normalizeNumber(property.area);
    if (wantedArea && actualArea) {
      const ratio = Math.abs(actualArea - wantedArea) / wantedArea;
      if (ratio <= 0.1) { score += 15; reasons.push('Area within 10%'); }
      else if (ratio <= 0.25) { score += 8; reasons.push('Area within 25%'); }
    }
    const wantedPrice = normalizePrice(req.price);
    const actualPrice = normalizePrice(property.price);
    if (wantedPrice && actualPrice && actualPrice <= wantedPrice) {
      score += 10; reasons.push('Within stated numeric budget');
    }
    return { property, score, reasons };
  });
  return scored.filter(item => item.score > 0).sort((a, b) => b.score - a.score);
}

function summarizeStaffActivity(activities) {
  const rows = Array.isArray(activities) ? activities : [];
  const byStaff = new Map();
  for (const item of rows) {
    const id = clean(item.agentId || item.staffId || item.userId || item.agentName || item.staffName || 'Unassigned');
    const name = clean(item.agentName || item.staffName || id);
    if (!byStaff.has(id)) byStaff.set(id, { staffId: id, staffName: name, totalActivities: 0, calls: 0, meetings: 0, followUps: 0, pending: 0, completed: 0 });
    const row = byStaff.get(id);
    row.totalActivities += 1;
    const type = clean(item.type || item.action || item.activityType).toLowerCase();
    const status = clean(item.status).toLowerCase();
    if (type.includes('call')) row.calls += 1;
    if (type.includes('meeting') || type.includes('visit')) row.meetings += 1;
    if (type.includes('follow')) row.followUps += 1;
    if (status.includes('pending') || status.includes('overdue')) row.pending += 1;
    if (status.includes('complete') || status.includes('done')) row.completed += 1;
  }
  return Array.from(byStaff.values()).sort((a, b) => b.totalActivities - a.totalActivities);
}

function buildAdminOverview({ properties, leads, activities, staff } = {}) {
  const propertyRows = Array.isArray(properties) ? properties : [];
  const leadRows = Array.isArray(leads) ? leads : [];
  const activityRows = Array.isArray(activities) ? activities : [];
  const staffRows = Array.isArray(staff) ? staff : [];
  return {
    inventory: { total: propertyRows.length, commercial: propertyRows.filter(p => clean(p.category).toUpperCase() === 'COMMERCIAL').length, residential: propertyRows.filter(p => clean(p.category).toUpperCase() === 'RESIDENTIAL').length },
    leads: { total: leadRows.length, pending: leadRows.filter(l => /pending|new|follow/i.test(clean(l.status))).length },
    activity: { total: activityRows.length, staffWithActivity: new Set(activityRows.map(a => clean(a.agentId || a.staffId || a.agentName)).filter(Boolean)).size },
    staff: { total: staffRows.length, active: staffRows.filter(s => clean(s.status).toUpperCase() === 'ACTIVE').length }
  };
}

module.exports = { parseWhatsAppListing, parseWhatsAppListings, validatePropertyForSave, matchProperties, summarizeStaffActivity, buildAdminOverview };
