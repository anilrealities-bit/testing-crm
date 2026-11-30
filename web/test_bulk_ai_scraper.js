const http = require('http');

function makePostRequest(path, postData, token = null) {
  return new Promise((resolve, reject) => {
    const dataString = JSON.stringify(postData);
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(dataString)
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const options = {
      hostname: '127.0.0.1',
      port: 3000,
      path: path,
      method: 'POST',
      headers: headers,
      timeout: 10000
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ statusCode: res.statusCode, body: JSON.parse(body) });
        } catch (e) {
          resolve({ statusCode: res.statusCode, body: body });
        }
      });
    });

    req.on('error', err => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out'));
    });

    req.write(dataString);
    req.end();
  });
}

async function runTests() {
  console.log("=== BNR CRM - AI BULK SCRAPER & WORKFLOW VERIFICATION ===\n");
  let passed = 0;
  let failed = 0;

  // Authenticate to get session token
  let authToken = null;
  try {
    const loginRes = await makePostRequest('/api/auth/login', { identifier: 'BNR-ADM-001', password: 'Admin@BombayNest2026' });
    if (loginRes.body && loginRes.body.token) {
      authToken = loginRes.body.token;
    }
  } catch (e) {
    console.warn("Login failed during test setup:", e.message);
  }

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      failed++;
    }
  }

  // 1. Test Single Property Extraction
  try {
    const singleText = `Available for Sale in South Mumbai
Location: Worli Sea Face
Building Name: Samudra Mahal
Configuration: 4 BHK Luxury Sky Villa
Carpet Area: 3,800 sq.ft
Demand: ₹ 25.0 Cr (Negotiable)
Furnishing: Fully Furnished Designer Interior
Source: Owner Direct Mandate
Contact Vault: 9820017925`;

    const res1 = await makePostRequest('/api/ai/extract-property', { rawMessage: singleText }, authToken);
    assert(res1.statusCode === 200 && res1.body.ok, "API /api/ai/extract-property responded 200 OK");
    assert(res1.body.count === 1, "Extracted exactly 1 property");
    assert(res1.body.properties[0].building === "Samudra Mahal", "Extracted building 'Samudra Mahal'");
    assert(res1.body.properties[0].source === "Direct Owner", "Auto-classified 'Direct Owner' based on 'Owner Direct Mandate'");
  } catch (err) {
    assert(false, "Single property extraction failed: " + err.message);
  }

  // 2. Test 5 Properties Extraction
  try {
    const text5 = `📍 SOUTH MUMBAI HOT LISTINGS 📍

1) Beaumonde Tower B, Prabhadevi
Resi Sale: 3 BHK Luxury Apartment
Carpet: 3,200 sq.ft | Demand: ₹ 21.0 Cr
Contact: +91 98200 17925 Direct Owner

-----------------------------------

2) Express Towers, Nariman Point
Comm Rent: Sea View Executive Office
Carpet: 3,800 sq.ft | Rent: ₹ 14.0 L/mo
Contact: +91 98200 10634 Co-Broker

-----------------------------------

3) Ahuja Towers, Worli
Resi Sale: 4 BHK High Rise Suite
Carpet: 4,200 sq.ft | Demand: ₹ 28.0 Cr
Contact: +91 98200 12536 Mandate Agent

-----------------------------------

4) Godrej BKC, Bandra Kurla Complex
Comm Sale: Outright Corporate Suite
Carpet: 8,200 sq.ft | Price: ₹ 62.0 Cr
Contact: +91 98200 17291 Direct Owner

-----------------------------------

5) Imperial Towers, Tardeo
Resi Rent: 5 BHK Penthouse Duplex
Carpet: 6,500 sq.ft | Rent: ₹ 12.5 L/mo
Contact: +91 98200 18559 Direct Owner`;

    const res5 = await makePostRequest('/api/ai/extract-property', { rawMessage: text5 }, authToken);
    assert(res5.statusCode === 200 && res5.body.ok, "API responded 200 OK for 5-property bulk import");
    assert(res5.body.count === 5, "Extracted exactly 5 properties from bulk text");
    assert(res5.body.properties[1].source === "Broker", "Auto-classified Item #2 as 'Broker' based on 'Co-Broker'");
    assert(res5.body.properties[0].source === "Direct Owner", "Auto-classified Item #1 as 'Direct Owner'");
    assert(res5.body.properties[1].category === "COMMERCIAL" && res5.body.properties[1].transactionType === "LEASE", "Correctly identified Commercial Lease category");
  } catch (err) {
    assert(false, "5 properties extraction failed: " + err.message);
  }

  // 3. Test 10 Properties Extraction
  try {
    const props10 = [];
    const locs = ['Worli Sea Face', 'Lower Parel', 'Prabhadevi', 'Bandra Kurla Complex', 'Marine Drive', 'Malabar Hill', 'Cuffe Parade', 'Nariman Point', 'Bandra West', 'Juhu'];
    const bldgs = ['Samudra Mahal', 'One World Center', 'Beaumonde', 'Godrej BKC', 'Imperial Towers', 'Lodha Altamount', 'Vivarea', 'Express Towers', 'Ahuja Towers', 'Maker Maxity'];
    for (let i = 1; i <= 10; i++) {
      const isComm = (i % 2 === 0);
      const isRent = (i % 3 === 0);
      const isBroker = (i % 4 === 0);
      const catStr = isComm ? (isRent ? 'Comm Rent' : 'Comm Sale') : (isRent ? 'Resi Rent' : 'Resi Sale');
      const areaVal = isComm ? `${2500 + i * 500} sq.ft` : `${1800 + i * 300} sq.ft`;
      const priceVal = isRent ? `₹ ${(4.5 + i * 1.2).toFixed(1)} L/mo` : `₹ ${(12.0 + i * 2.5).toFixed(1)} Cr`;
      const contactType = isBroker ? 'Co-Broker' : 'Direct Owner';
      const phone = `98200${10000 + i * 111}`;
      props10.push(`${i}) ${bldgs[i-1]}, ${locs[i-1]}\n${catStr}: ${isComm ? 'Corporate Space' : (3 + (i%2)) + ' BHK Luxury Suite'}\nCarpet: ${areaVal} | Price: ${priceVal}\nContact: +91 ${phone} (${contactType})`);
    }
    const text10 = props10.join('\n\n-----------------------------------\n\n');

    const res10 = await makePostRequest('/api/ai/extract-property', { rawMessage: text10 }, authToken);
    assert(res10.statusCode === 200 && res10.body.ok, "API responded 200 OK for 10-property bulk import");
    assert(res10.body.count === 10, "Extracted exactly 10 properties");
  } catch (err) {
    assert(false, "10 properties extraction failed: " + err.message);
  }

  // 4. Test 20 Properties Extraction
  try {
    const props20 = [];
    const locs20 = ['Worli Sea Face', 'Lower Parel', 'Prabhadevi', 'Bandra Kurla Complex', 'Marine Drive', 'Malabar Hill', 'Cuffe Parade', 'Nariman Point', 'Bandra West', 'Juhu', 'Peddar Road', 'Altamount Road', 'Tardeo', 'Mahalaxmi', 'Colaba', 'Parel', 'Santacruz', 'Bandra', 'Worli', 'BKC'];
    const bldgs20 = ['Samudra Mahal', 'One World Center', 'Beaumonde', 'Godrej BKC', 'Imperial Towers', 'Lodha Altamount', 'Vivarea', 'Express Towers', 'Ahuja Towers', 'Maker Maxity', 'World One', 'Omkar 1973', 'Three Sixty West', 'Palais Royale', 'Raheja Artesia', 'Oberoi 360', 'Kanakia Paris', 'Shreepati Rise', 'Naman Midtown', 'One Avighna'];
    for (let i = 1; i <= 20; i++) {
      const isComm = (i % 2 === 0);
      const isRent = (i % 3 === 0);
      const isBroker = (i % 5 === 0);
      const catStr = isComm ? (isRent ? 'Comm Rent' : 'Comm Sale') : (isRent ? 'Resi Rent' : 'Resi Sale');
      const areaVal = isComm ? `${2000 + i * 400} sq.ft` : `${1500 + i * 250} sq.ft`;
      const priceVal = isRent ? `₹ ${(3.5 + i * 0.8).toFixed(1)} L/mo` : `₹ ${(10.0 + i * 1.8).toFixed(1)} Cr`;
      const contactType = isBroker ? 'Co-Broker' : 'Direct Mandate Owner';
      const phone = `98200${20000 + i * 222}`;
      props20.push(`${i}) ${bldgs20[i-1]}, ${locs20[i-1]}\n${catStr}: ${isComm ? 'Executive Office' : (2 + (i%3)) + ' BHK Sky Suite'}\nCarpet: ${areaVal} | Price: ${priceVal}\nContact: +91 ${phone} (${contactType})`);
    }
    const text20 = props20.join('\n\n-----------------------------------\n\n');

    const res20 = await makePostRequest('/api/ai/extract-property', { rawMessage: text20 }, authToken);
    assert(res20.statusCode === 200 && res20.body.ok, "API responded 200 OK for 20-property bulk import");
    assert(res20.body.count === 20, "Extracted exactly 20 properties cleanly");

    // 5. Test Backend Bulk Save API Endpoint (/api/ai/bulk-save-properties)
    const saveRes = await makePostRequest('/api/ai/bulk-save-properties', {
      properties: res20.body.properties,
      totalExtractedCount: 20,
      activeUser: { agentName: 'Anil Patil', agentId: 'BNR-ADM-001', role: 'Root Admin' }
    }, authToken);

    assert(saveRes.statusCode === 200 && saveRes.body.ok, "API /api/ai/bulk-save-properties responded 200 OK");
    assert(saveRes.body.savedCount === 20, "Backend successfully saved all 20 properties in one bulk operation");
    assert(saveRes.body.totalExtracted === 20, "Returned totalExtracted = 20");
    assert(saveRes.body.totalSelected === 20, "Returned totalSelected = 20");
    assert(Array.isArray(saveRes.body.savedIds) && saveRes.body.savedIds.length === 20, "Returned 20 generated inventory IDs");
  } catch (err) {
    assert(false, "20 properties extraction or bulk save failed: " + err.message);
  }

  console.log(`\n=== SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) process.exit(1);
}

runTests();
