const fs = require('fs');
const assert = require('assert');

console.log("====================================================================");
console.log("BOMBAY NEST REALITIES CRM — AI WHATSAPP MULTI-PROPERTY EXTRACTOR TEST");
console.log("====================================================================");

// Load server multi-property parsing function or test endpoint via fetch / HTTP
const http = require('http');

async function testApiEndpoint(rawMessage) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({ rawMessage });
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path: '/api/ai/extract-property',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function runTests() {
  let passCount = 0;
  let failCount = 0;

  function logPass(msg) {
    console.log(`✅ PASS: ${msg}`);
    passCount++;
  }
  function logFail(msg) {
    console.error(`❌ FAIL: ${msg}`);
    failCount++;
  }

  try {
    // TEST 1: Single Property Message
    const singleMsg = `Available for Sale in South Mumbai
Location: Worli Sea Face
Building Name: Samudra Mahal
Configuration: 4 BHK Luxury Sky Villa
Carpet Area: 3,800 sq.ft
Demand: ₹ 25.0 Cr (Negotiable)
Contact: 9876543210 Owner Direct`;

    const res1 = await testApiEndpoint(singleMsg);
    if (res1.ok && res1.count === 1 && res1.properties.length === 1) {
      logPass("Single WhatsApp message correctly extracted 1 property card");
      const p1 = res1.properties[0];
      if (p1.location === 'Worli Sea Face' && p1.building.includes('Samudra Mahal')) {
        logPass("P1 correctly extracted building Samudra Mahal and location Worli Sea Face");
      } else {
        logFail("P1 fields missing or incorrect: " + JSON.stringify(p1));
      }
    } else {
      logFail("Single property test failed: " + JSON.stringify(res1));
    }

    // TEST 2: Three Properties Message
    const threeMsg = `1) Samudra Mahal, Worli Sea Face
For Sale: 4 BHK Sky Villa | Carpet: 3,800 sq.ft
Price: ₹ 25.0 Cr | Contact: +91 9876543210 (Direct Owner)
Fully Furnished, Sea Facing, 3 Parking

2) Maker Maxity Tower 3, Bandra Kurla Complex
For Rent: Commercial Office | Bare Shell | Area: 4,500 sq.ft
Rent: ₹ 15.5 L/mo | Contact: +91 98200 10000 (Broker)
Grade A Corporate Tower, 2 Covered Parkings

3) One World Center, Lower Parel
For Rent: Commercial Floor | Area: 8,500 sq.ft
Rent: ₹ 28.0 L/mo | Contact: +91 98200 11268 (Direct Owner)
High Floor, Glass Façade, Executive Suite`;

    const res2 = await testApiEndpoint(threeMsg);
    if (res2.ok && res2.count === 3 && res2.properties.length === 3) {
      logPass("Three-property WhatsApp message correctly extracted 3 distinct property cards");
      const [p1, p2, p3] = res2.properties;

      if (p1.category === 'RESIDENTIAL' && p1.transactionType === 'OUTRIGHT') {
        logPass("Property #1 correctly categorized as RESIDENTIAL OUTRIGHT");
      } else logFail("Property #1 categorization incorrect: " + p1.category + " " + p1.transactionType);

      if (p2.category === 'COMMERCIAL' && p2.transactionType === 'LEASE') {
        logPass("Property #2 correctly categorized as COMMERCIAL LEASE");
      } else logFail("Property #2 categorization incorrect: " + p2.category + " " + p2.transactionType);

      if (p3.category === 'COMMERCIAL' && p3.transactionType === 'LEASE') {
        logPass("Property #3 correctly categorized as COMMERCIAL LEASE");
      } else logFail("Property #3 categorization incorrect: " + p3.category + " " + p3.transactionType);

    } else {
      logFail("Three-property test failed: " + JSON.stringify(res2));
    }

    // TEST 3: Five Properties Message
    const fiveMsg = `📍 SOUTH MUMBAI HOT LISTINGS 📍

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

    const res3 = await testApiEndpoint(fiveMsg);
    if (res3.ok && res3.count === 5 && res3.properties.length === 5) {
      logPass("Five-property WhatsApp message correctly extracted 5 distinct property cards");
    } else {
      logFail("Five-property test failed: " + JSON.stringify(res3));
    }

  } catch (err) {
    console.error("Test execution exception:", err);
    failCount++;
  }

  console.log("====================================================================");
  console.log(`RESULTS: Passed: ${passCount} | Failed: ${failCount}`);
  console.log("====================================================================");

  if (failCount > 0) process.exit(1);
}

runTests();
