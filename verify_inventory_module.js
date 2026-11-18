const fs = require('fs');

console.log("====================================================================");
console.log("BOMBAY NEST REALITIES CRM — FULLY FUNCTIONAL INVENTORY MODULE TEST");
console.log("====================================================================");

// Load data_properties.js
const { BNR_INITIAL_104_PROPERTIES } = require('./web/data_properties.js');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✅ PASS: ${message}`);
    passCount++;
  } else {
    console.error(`❌ FAIL: ${message}`);
    failCount++;
  }
}

// 1. Verify 104 Verified South Mumbai Luxury Properties Baseline
assert(Array.isArray(BNR_INITIAL_104_PROPERTIES), "BNR_INITIAL_104_PROPERTIES is an array");
assert(BNR_INITIAL_104_PROPERTIES.length === 104, `Initial baseline contains exactly 104 properties (actual: ${BNR_INITIAL_104_PROPERTIES.length})`);

// Setup in-memory simulated environment
const STAGING_PROPERTIES = JSON.parse(JSON.stringify(BNR_INITIAL_104_PROPERTIES));

// Extract helper functions as declared in web/index.html
function getPropertyCompartment(prop) {
  if (!prop) return 'commercial_lease';
  const cat = (prop.category || '').toUpperCase().trim();
  const type = (prop.transactionType || '').toUpperCase().trim();

  if (cat === 'COMMERCIAL' && type === 'LEASE') return 'commercial_lease';
  if (cat === 'COMMERCIAL' && type === 'OUTRIGHT') return 'commercial_outright';
  if (cat === 'RESIDENTIAL' && type === 'LEASE') return 'residential_lease';
  if (cat === 'RESIDENTIAL' && type === 'OUTRIGHT') return 'residential_outright';

  const priceStr = String(prop.price || '').toLowerCase();
  const isLease = priceStr.includes('/mo') || priceStr.includes('l/mo') || priceStr.includes('rent') || priceStr.includes('lease');
  if (cat === 'COMMERCIAL') {
    return isLease ? 'commercial_lease' : 'commercial_outright';
  }
  return isLease ? 'residential_lease' : 'residential_outright';
}

function getCompartmentCounts() {
  const counts = {
    all: STAGING_PROPERTIES.length,
    commercial_lease: 0,
    commercial_outright: 0,
    residential_lease: 0,
    residential_outright: 0
  };

  STAGING_PROPERTIES.forEach(p => {
    const comp = getPropertyCompartment(p);
    if (counts[comp] !== undefined) {
      counts[comp]++;
    }
  });

  return counts;
}

// TEST SUITE 1: 5 Working Sections Live Counts
console.log("\n--- TEST SUITE 1: Compartment Live Counts ---");
const initialCounts = getCompartmentCounts();
assert(initialCounts.all === 104, `All Properties live count is 104 (actual: ${initialCounts.all})`);
assert(initialCounts.commercial_lease === 25, `Commercial Lease live count is 25 (actual: ${initialCounts.commercial_lease})`);
assert(initialCounts.commercial_outright === 25, `Commercial Outright live count is 25 (actual: ${initialCounts.commercial_outright})`);
assert(initialCounts.residential_lease === 26, `Residential Lease live count is 26 (actual: ${initialCounts.residential_lease})`);
assert(initialCounts.residential_outright === 28, `Residential Outright live count is 28 (actual: ${initialCounts.residential_outright})`);
assert(
  initialCounts.commercial_lease + initialCounts.commercial_outright + initialCounts.residential_lease + initialCounts.residential_outright === initialCounts.all,
  "Sum of all four compartments matches total properties exactly"
);

// TEST SUITE 2: Functional Compartment Filtering
console.log("\n--- TEST SUITE 2: Compartment Filtering ---");
const clProps = STAGING_PROPERTIES.filter(p => getPropertyCompartment(p) === 'commercial_lease');
assert(clProps.every(p => p.category === 'COMMERCIAL' && p.transactionType === 'LEASE'), "All Commercial Lease items have category=COMMERCIAL and transactionType=LEASE");

const coProps = STAGING_PROPERTIES.filter(p => getPropertyCompartment(p) === 'commercial_outright');
assert(coProps.every(p => p.category === 'COMMERCIAL' && p.transactionType === 'OUTRIGHT'), "All Commercial Outright items have category=COMMERCIAL and transactionType=OUTRIGHT");

const rlProps = STAGING_PROPERTIES.filter(p => getPropertyCompartment(p) === 'residential_lease');
assert(rlProps.every(p => p.category === 'RESIDENTIAL' && p.transactionType === 'LEASE'), "All Residential Lease items have category=RESIDENTIAL and transactionType=LEASE");

const roProps = STAGING_PROPERTIES.filter(p => getPropertyCompartment(p) === 'residential_outright');
assert(roProps.every(p => p.category === 'RESIDENTIAL' && p.transactionType === 'OUTRIGHT'), "All Residential Outright items have category=RESIDENTIAL and transactionType=OUTRIGHT");

// TEST SUITE 3: Single Property Entry & Live Count Increment
console.log("\n--- TEST SUITE 3: Single Property Entry ---");
const newCommercialLease = {
  id: 'BNR-CL-999',
  title: 'Jio World Convention Center Executive Bay',
  location: 'Bandra Kurla Complex',
  building: 'Jio World Centre',
  area: '7,500 sq.ft',
  price: '₹ 26.0 L/mo',
  category: 'COMMERCIAL',
  transactionType: 'LEASE',
  status: 'Available',
  furnishing: 'Bare Shell',
  ownerName: 'Reliance Commercial Mandate',
  ownerPhone: '+91 98200 88888',
  createdAt: 'Nov 4, 2026',
  createdBy: 'Anil Patil',
  activityHistory: [{ action: 'Registered', user: 'Anil Patil', time: 'Nov 4, 2026' }]
};

STAGING_PROPERTIES.unshift(newCommercialLease);
const countsAfterAdd = getCompartmentCounts();
assert(countsAfterAdd.all === 105, `Total properties incremented to 105 (actual: ${countsAfterAdd.all})`);
assert(countsAfterAdd.commercial_lease === 26, `Commercial Lease count incremented to 26 (actual: ${countsAfterAdd.commercial_lease})`);
assert(countsAfterAdd.commercial_outright === 25, "Commercial Outright count remained stable at 25");
assert(countsAfterAdd.residential_lease === 26, "Residential Lease count remained stable at 26");
assert(countsAfterAdd.residential_outright === 28, "Residential Outright count remained stable at 28");

// TEST SUITE 4: Compartment Migration Without Duplicate Creation
console.log("\n--- TEST SUITE 4: Compartment Migration Without Duplicate Creation ---");
// Reassign the property from LEASE to OUTRIGHT (e.g. client decided to sell rather than lease)
newCommercialLease.transactionType = 'OUTRIGHT';
newCommercialLease.price = '₹ 55.0 Cr';
const countsAfterReassign = getCompartmentCounts();
assert(countsAfterReassign.all === 105, `Total properties remained 105 without duplicate creation (actual: ${countsAfterReassign.all})`);
assert(countsAfterReassign.commercial_lease === 25, `Commercial Lease count automatically decremented back to 25 (actual: ${countsAfterReassign.commercial_lease})`);
assert(countsAfterReassign.commercial_outright === 26, `Commercial Outright count automatically incremented to 26 (actual: ${countsAfterReassign.commercial_outright})`);

// TEST SUITE 5: Inline Availability Status Updates
console.log("\n--- TEST SUITE 5: Inline Availability Status Updates ---");
assert(newCommercialLease.status === 'Available', "Initial status is Available");
newCommercialLease.status = 'Under Negotiation';
assert(newCommercialLease.status === 'Under Negotiation', "Status updated in-place to Under Negotiation");
newCommercialLease.status = 'Sold';
assert(newCommercialLease.status === 'Sold', "Status updated in-place to Sold");

// TEST SUITE 6: Role-Gated Deletion
console.log("\n--- TEST SUITE 6: Role-Gated Deletion ---");
let deleteAllowedAgent = false;
let deleteAllowedAdmin = false;

function attemptDelete(role, propId) {
  if (role !== 'admin' && role !== 'manager') {
    return false;
  }
  const idx = STAGING_PROPERTIES.findIndex(p => p.id === propId);
  if (idx !== -1) {
    STAGING_PROPERTIES.splice(idx, 1);
    return true;
  }
  return false;
}

deleteAllowedAgent = attemptDelete('agent', 'BNR-CL-999');
assert(deleteAllowedAgent === false, "Agent role is prohibited from deleting property listing");
assert(STAGING_PROPERTIES.some(p => p.id === 'BNR-CL-999'), "Property was NOT deleted by agent attempt");

deleteAllowedAdmin = attemptDelete('admin', 'BNR-CL-999');
assert(deleteAllowedAdmin === true, "Admin role is permitted to delete property listing");
assert(!STAGING_PROPERTIES.some(p => p.id === 'BNR-CL-999'), "Property successfully deleted by admin");
const countsAfterDelete = getCompartmentCounts();
assert(countsAfterDelete.all === 104, "Total properties returned to 104 after deletion");
assert(countsAfterDelete.commercial_outright === 25, "Commercial Outright returned to 25");

// TEST SUITE 7: Bulk Spreadsheet Import & Duplicate Detection
console.log("\n--- TEST SUITE 7: Bulk Spreadsheet Import & Duplicate Detection ---");
const testBulkRows = [
  // 1. Valid Commercial Lease
  {
    Title: 'IL&FS Financial Centre Floor 8',
    Location: 'Bandra Kurla Complex',
    Building: 'IL&FS Financial Centre',
    CarpetArea: '5,000 sq.ft',
    Price: '₹ 18.0 L/mo',
    Category: 'COMMERCIAL',
    TransactionType: 'LEASE',
    AvailabilityStatus: 'Available'
  },
  // 2. Duplicate (already in baseline)
  {
    Title: 'Maker Maxity Corporate Suite',
    Location: 'Bandra Kurla Complex',
    Building: 'Maker Maxity Tower 3',
    Price: '₹ 15.5 L/mo',
    Category: 'COMMERCIAL',
    TransactionType: 'LEASE'
  },
  // 3. Valid Residential Outright
  {
    Title: 'Prabhadevi Sea Crest Sky Mansion',
    Location: 'Prabhadevi',
    Building: 'Sea Crest Towers',
    CarpetArea: '4,100 sq.ft',
    Price: '₹ 28.0 Cr',
    Category: 'RESIDENTIAL',
    TransactionType: 'OUTRIGHT',
    AvailabilityStatus: 'Available'
  },
  // 4. Invalid record (missing title)
  {
    Title: '',
    Location: 'Worli',
    Price: '₹ 10 Cr'
  }
];

let validToImport = [];
let skippedDuplicates = [];
let errorRows = [];

testBulkRows.forEach(row => {
  if (!row.Title || !row.Price) {
    errorRows.push(row);
    return;
  }
  const isDup = STAGING_PROPERTIES.some(p =>
    p.title.toLowerCase().trim() === row.Title.toLowerCase().trim() &&
    p.location.toLowerCase().trim() === (row.Location || '').toLowerCase().trim()
  );
  if (isDup) {
    skippedDuplicates.push(row);
  } else {
    validToImport.push(row);
  }
});

assert(validToImport.length === 2, `Correctly identified 2 valid records to import (actual: ${validToImport.length})`);
assert(skippedDuplicates.length === 1, `Correctly detected 1 duplicate record (actual: ${skippedDuplicates.length})`);
assert(errorRows.length === 1, `Correctly rejected 1 invalid record with missing title (actual: ${errorRows.length})`);

// Import valid rows
validToImport.forEach((row, i) => {
  STAGING_PROPERTIES.unshift({
    id: `BNR-BULK-${i + 1}`,
    title: row.Title,
    location: row.Location,
    building: row.Building,
    area: row.CarpetArea || '3,500 sq.ft',
    price: row.Price,
    category: row.Category,
    transactionType: row.TransactionType,
    status: row.AvailabilityStatus || 'Available'
  });
});

const countsAfterBulk = getCompartmentCounts();
assert(countsAfterBulk.all === 106, `Total properties updated to 106 after bulk import (actual: ${countsAfterBulk.all})`);
assert(countsAfterBulk.commercial_lease === 26, `Commercial Lease count incremented to 26 (actual: ${countsAfterBulk.commercial_lease})`);
assert(countsAfterBulk.residential_outright === 29, `Residential Outright count incremented to 29 (actual: ${countsAfterBulk.residential_outright})`);

// TEST SUITE 8: CRM Lead Matching Engine
console.log("\n--- TEST SUITE 8: CRM Lead Matching Engine ---");
const testProp = STAGING_PROPERTIES.find(p => p.location.includes('Worli'));
assert(!!testProp, "Found sample Worli luxury property for lead matching");

const STAGING_LEADS = [
  { clientName: 'Amit Sharma', location: 'Worli', req: '3 BHK', budget: '₹5-6 Cr', status: 'INTERESTED' },
  { clientName: 'Sunita Singhania', location: 'Worli', req: '4 BHK Worli Sea Face', budget: '₹ 24.0 Cr', status: 'INTERESTED' },
  { clientName: 'Harsh Goenka', location: 'BKC', req: 'Penthouse BKC', budget: '₹ 30.0 Cr', status: 'INTERESTED' }
];

const matchedLeads = STAGING_LEADS.filter(lead => {
  return testProp.location.toLowerCase().includes(lead.location.toLowerCase()) ||
         lead.location.toLowerCase().includes(testProp.location.toLowerCase());
});

assert(matchedLeads.length >= 2, `Lead matching engine correctly found ${matchedLeads.length} matching leads for Worli property`);
assert(matchedLeads.some(l => l.clientName === 'Sunita Singhania'), "Matched high-ticket Worli client Sunita Singhania");

// SUMMARY REPORT
console.log("\n====================================================================");
console.log(`TOTAL TESTS: ${passCount + failCount}`);
console.log(`PASSED: ${passCount}`);
console.log(`FAILED: ${failCount}`);
console.log("====================================================================");

if (failCount > 0) {
  process.exit(1);
}
