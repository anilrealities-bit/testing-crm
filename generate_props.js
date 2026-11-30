const fs = require('fs');

const imagesPool = [
  '/assets/aistudio/WhatsApp_Image_2026-10-29_at_1.01.14_AM__1__af70d4b0.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-10-29_at_1.01.15_AM_798ffd6e.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-10-29_at_1.01.14_AM__2__a7dbd83a.jpeg'
];

const agents = [
  { id: 'BNR-ADM-001', name: 'Anil Patil', role: 'Root Admin' },
  { id: 'BNR-MGR-002', name: 'Priya Desai', role: 'Branch Manager' },
  { id: 'BNR-STF-003', name: 'Sunil Kadam', role: 'Operations Staff' },
  { id: 'BNR-AGT-101', name: 'Rohan Mehta', role: 'Senior Luxury Associate' }
];

const commercialLeaseList = [
  { title: 'Maker Maxity Corporate Suite', loc: 'Bandra Kurla Complex', bld: 'Maker Maxity Tower 3', area: '4,500 sq.ft', price: '₹ 15.5 L/mo', status: 'Available' },
  { title: 'One BKC Finance Wing', loc: 'Bandra Kurla Complex', bld: 'One BKC C Wing', area: '6,200 sq.ft', price: '₹ 22.0 L/mo', status: 'Under Negotiation' },
  { title: 'Express Towers Sea View Office', loc: 'Nariman Point', bld: 'Express Towers', area: '3,800 sq.ft', price: '₹ 14.0 L/mo', status: 'Available' },
  { title: 'Maker Chambers VI Executive HQ', loc: 'Nariman Point', bld: 'Maker Chambers VI', area: '2,900 sq.ft', price: '₹ 10.5 L/mo', status: 'Available' },
  { title: 'One World Center Corporate Floor', loc: 'Lower Parel', bld: 'Tower 1 One World Center', area: '8,500 sq.ft', price: '₹ 28.0 L/mo', status: 'Available' },
  { title: 'Marathon Futurex IT Wing', loc: 'Lower Parel', bld: 'Marathon Futurex B Wing', area: '5,100 sq.ft', price: '₹ 17.5 L/mo', status: 'On Hold' },
  { title: 'Peninsula Corporate Park High Rise', loc: 'Lower Parel', bld: 'Peninsula Tower', area: '7,400 sq.ft', price: '₹ 24.5 L/mo', status: 'Available' },
  { title: 'Godrej BKC Private Penthouse Office', loc: 'Bandra Kurla Complex', bld: 'Godrej BKC G Block', area: '11,000 sq.ft', price: '₹ 42.0 L/mo', status: 'Available' },
  { title: 'Albatross Commercial Bay', loc: 'Worli Sea Face', bld: 'Albatross Business Tower', area: '3,600 sq.ft', price: '₹ 12.5 L/mo', status: 'Rented' },
  { title: 'Indiabulls Finance Centre Suite', loc: 'Lower Parel', bld: 'Indiabulls Tower 2', area: '4,200 sq.ft', price: '₹ 16.0 L/mo', status: 'Available' },
  { title: 'Mittal Towers Frontal Suite', loc: 'Nariman Point', bld: 'Mittal Towers B Wing', area: '2,400 sq.ft', price: '₹ 8.5 L/mo', status: 'Available' },
  { title: 'Free Press Journal House Floor', loc: 'Nariman Point', bld: 'Free Press House', area: '3,200 sq.ft', price: '₹ 11.0 L/mo', status: 'Available' },
  { title: 'The Capital Grade A Tech Floor', loc: 'Bandra Kurla Complex', bld: 'The Capital BKC', area: '9,200 sq.ft', price: '₹ 32.0 L/mo', status: 'Available' },
  { title: 'Parinee Crescenzo Executive Bay', loc: 'Bandra Kurla Complex', bld: 'Parinee Crescenzo', area: '5,800 sq.ft', price: '₹ 19.5 L/mo', status: 'Under Negotiation' },
  { title: 'Naman Midtown Boutique Office', loc: 'Prabhadevi', bld: 'Naman Midtown A', area: '2,600 sq.ft', price: '₹ 9.0 L/mo', status: 'Available' },
  { title: 'Urmi Estate Panoramic Floor', loc: 'Lower Parel', bld: 'Urmi Estate High Rise', area: '6,800 sq.ft', price: '₹ 23.0 L/mo', status: 'Available' },
  { title: 'Mafatlal Centre South Wing', loc: 'Nariman Point', bld: 'Mafatlal Centre', area: '4,100 sq.ft', price: '₹ 13.5 L/mo', status: 'Available' },
  { title: 'Raheja Platinum Business Suite', loc: 'Worli Sea Face', bld: 'Raheja Platinum', area: '3,400 sq.ft', price: '₹ 11.5 L/mo', status: 'Available' },
  { title: 'One International Center Mid Floor', loc: 'Prabhadevi', bld: 'Tower 4 One International', area: '7,100 sq.ft', price: '₹ 25.0 L/mo', status: 'Available' },
  { title: 'Kamla Mills Creative Loft', loc: 'Lower Parel', bld: 'Kamla Heritage Compound', area: '3,900 sq.ft', price: '₹ 14.5 L/mo', status: 'On Hold' },
  { title: 'Trade World Corporate Annex', loc: 'Lower Parel', bld: 'Trade World C Block', area: '5,400 sq.ft', price: '₹ 18.0 L/mo', status: 'Available' },
  { title: 'Piramal Tower Corporate Floor', loc: 'Lower Parel', bld: 'Piramal Tower Peninsula', area: '6,500 sq.ft', price: '₹ 21.0 L/mo', status: 'Available' },
  { title: 'Century Bhavan Boutique Suite', loc: 'Worli Sea Face', bld: 'Century Bhavan Worli', area: '2,800 sq.ft', price: '₹ 9.8 L/mo', status: 'Available' },
  { title: 'Nariman Bhavan Sea View Office', loc: 'Nariman Point', bld: 'Nariman Bhavan', area: '3,500 sq.ft', price: '₹ 12.0 L/mo', status: 'Available' },
  { title: 'Platina Business Bay', loc: 'Bandra Kurla Complex', bld: 'Platina G Block BKC', area: '4,800 sq.ft', price: '₹ 16.5 L/mo', status: 'Available' }
];

const commercialOutrightList = [
  { title: 'Signature Island Corporate Bare Shell', loc: 'Bandra Kurla Complex', bld: 'Signature Island BKC', area: '4,800 sq.ft', price: '₹ 32.0 Cr', status: 'Available' },
  { title: 'One BKC North Wing Bare Shell', loc: 'Bandra Kurla Complex', bld: 'One BKC A Wing', area: '7,500 sq.ft', price: '₹ 54.0 Cr', status: 'Available' },
  { title: 'One World Center High Floor', loc: 'Lower Parel', bld: 'One World Center', area: '6,200 sq.ft', price: '₹ 41.5 Cr', status: 'Under Negotiation' },
  { title: 'Express Towers Executive Suite', loc: 'Nariman Point', bld: 'Express Towers 22nd Fl', area: '3,400 sq.ft', price: '₹ 29.0 Cr', status: 'Available' },
  { title: 'Peninsula Business Park Tower B', loc: 'Lower Parel', bld: 'Peninsula Business Park', area: '8,000 sq.ft', price: '₹ 52.0 Cr', status: 'Available' },
  { title: 'Maker Chambers IV Corporate Outright', loc: 'Nariman Point', bld: 'Maker Chambers IV', area: '2,600 sq.ft', price: '₹ 22.0 Cr', status: 'Available' },
  { title: 'Marathon Futurex Platinum Wing', loc: 'Lower Parel', bld: 'Marathon Futurex', area: '5,900 sq.ft', price: '₹ 38.0 Cr', status: 'Available' },
  { title: 'The Capital Full Floor Office', loc: 'Bandra Kurla Complex', bld: 'The Capital', area: '10,500 sq.ft', price: '₹ 75.0 Cr', status: 'Sold' },
  { title: 'Parinee Crescenzo High Floor', loc: 'Bandra Kurla Complex', bld: 'Parinee Crescenzo', area: '4,900 sq.ft', price: '₹ 34.0 Cr', status: 'Available' },
  { title: 'Naman Midtown Outright Floor', loc: 'Prabhadevi', bld: 'Naman Midtown', area: '3,100 sq.ft', price: '₹ 21.5 Cr', status: 'Available' },
  { title: 'Indiabulls Dual Floor Office', loc: 'Lower Parel', bld: 'Indiabulls Finance Centre', area: '9,800 sq.ft', price: '₹ 68.0 Cr', status: 'Available' },
  { title: 'Mittal Court Corner Suite', loc: 'Nariman Point', bld: 'Mittal Court C Wing', area: '2,200 sq.ft', price: '₹ 18.0 Cr', status: 'On Hold' },
  { title: 'Urmi Estate Penthouse Office', loc: 'Lower Parel', bld: 'Urmi Estate', area: '7,200 sq.ft', price: '₹ 49.0 Cr', status: 'Available' },
  { title: 'Platina BKC Sole Mandate Outright', loc: 'Bandra Kurla Complex', bld: 'Platina BKC', area: '5,300 sq.ft', price: '₹ 36.5 Cr', status: 'Available' },
  { title: 'Mafatlal Centre Executive Outright', loc: 'Nariman Point', bld: 'Mafatlal Centre', area: '3,700 sq.ft', price: '₹ 26.0 Cr', status: 'Available' },
  { title: 'Century Bhavan Outright Floor', loc: 'Worli Sea Face', bld: 'Century Bhavan', area: '4,400 sq.ft', price: '₹ 31.0 Cr', status: 'Available' },
  { title: 'Free Press Tower Mid Floor', loc: 'Nariman Point', bld: 'Free Press Tower', area: '2,800 sq.ft', price: '₹ 20.0 Cr', status: 'Available' },
  { title: 'Trade Centre Penthouse Floor', loc: 'Bandra Kurla Complex', bld: 'Trade Centre G Block', area: '6,600 sq.ft', price: '₹ 46.0 Cr', status: 'Under Negotiation' },
  { title: 'Raheja Platinum Outright Bay', loc: 'Worli Sea Face', bld: 'Raheja Platinum Worli', area: '3,800 sq.ft', price: '₹ 27.5 Cr', status: 'Available' },
  { title: 'Trade World Outright Wing', loc: 'Lower Parel', bld: 'Trade World Tower B', area: '5,000 sq.ft', price: '₹ 35.0 Cr', status: 'Available' },
  { title: 'Maker Chambers V High Rise', loc: 'Nariman Point', bld: 'Maker Chambers V', area: '3,000 sq.ft', price: '₹ 24.0 Cr', status: 'Available' },
  { title: 'Kamla Executive Office', loc: 'Lower Parel', bld: 'Kamla Mills Annex', area: '2,500 sq.ft', price: '₹ 17.5 Cr', status: 'Withdrawn' },
  { title: 'Piramal Tower Outright Suite', loc: 'Lower Parel', bld: 'Piramal Tower Peninsula', area: '4,600 sq.ft', price: '₹ 33.0 Cr', status: 'Available' },
  { title: 'Godrej BKC Outright Corporate Office', loc: 'Bandra Kurla Complex', bld: 'Godrej BKC', area: '8,200 sq.ft', price: '₹ 62.0 Cr', status: 'Available' },
  { title: 'Nariman Bhavan Outright Bay', loc: 'Nariman Point', bld: 'Nariman Bhavan High Rise', area: '3,200 sq.ft', price: '₹ 23.5 Cr', status: 'Available' }
];

const residentialLeaseList = [
  { title: 'Samudra Mahal Sea Facing Lease Villa', loc: 'Worli Sea Face', bld: 'Samudra Mahal', area: '3,600 sq.ft', price: '₹ 6.5 L/mo', status: 'Available' },
  { title: 'The World Towers Luxury Furnished 3BHK', loc: 'Lower Parel', bld: 'World One', area: '2,800 sq.ft', price: '₹ 4.8 L/mo', status: 'Available' },
  { title: 'Vivarea Tower A High Floor 4BHK', loc: 'Mahalaxmi', bld: 'Vivarea Tower A', area: '3,400 sq.ft', price: '₹ 5.2 L/mo', status: 'Available' },
  { title: 'IL Palazzo Malabar Hill Sea View Lease', loc: 'Malabar Hill', bld: 'IL Palazzo', area: '4,500 sq.ft', price: '₹ 8.5 L/mo', status: 'Under Negotiation' },
  { title: 'Beaumonde Tower C Luxury 3BHK', loc: 'Prabhadevi', bld: 'Beaumonde Tower C', area: '2,900 sq.ft', price: '₹ 4.2 L/mo', status: 'Available' },
  { title: 'Lodha Altamount Designer 4BHK', loc: 'Malabar Hill', bld: 'Lodha Altamount', area: '4,800 sq.ft', price: '₹ 9.5 L/mo', status: 'Available' },
  { title: 'NCPA Apartments High Floor Sea View', loc: 'Nariman Point', bld: 'NCPA Apartments', area: '3,700 sq.ft', price: '₹ 7.0 L/mo', status: 'Rented' },
  { title: 'Usha Kiran Penthouse Residence', loc: 'Malabar Hill', bld: 'Usha Kiran', area: '5,000 sq.ft', price: '₹ 9.0 L/mo', status: 'Available' },
  { title: 'Raheja Legend 4BHK Sky Suite', loc: 'Worli Sea Face', bld: 'Raheja Legend', area: '4,200 sq.ft', price: '₹ 7.5 L/mo', status: 'Available' },
  { title: 'World One 3BHK South Tower', loc: 'Lower Parel', bld: 'World One', area: '2,600 sq.ft', price: '₹ 4.0 L/mo', status: 'Available' },
  { title: 'Vivarea Tower B Furnished 3BHK', loc: 'Mahalaxmi', bld: 'Vivarea Tower B', area: '2,800 sq.ft', price: '₹ 4.5 L/mo', status: 'On Hold' },
  { title: 'Samudra Mahal 3BHK Mid Floor', loc: 'Worli Sea Face', bld: 'Samudra Mahal', area: '2,900 sq.ft', price: '₹ 5.0 L/mo', status: 'Available' },
  { title: 'Sterling Seaface Penthouse', loc: 'Worli Sea Face', bld: 'Sterling Seaface', area: '4,600 sq.ft', price: '₹ 8.0 L/mo', status: 'Available' },
  { title: 'Ahuja Towers 4BHK Full Floor', loc: 'Prabhadevi', bld: 'Ahuja Towers', area: '5,200 sq.ft', price: '₹ 10.0 L/mo', status: 'Available' },
  { title: 'Rustomjee Crown 3BHK Luxury Residence', loc: 'Prabhadevi', bld: 'Rustomjee Crown', area: '2,400 sq.ft', price: '₹ 3.8 L/mo', status: 'Available' },
  { title: 'Kalpataru Avana 4BHK Sky Mansion', loc: 'Parel', bld: 'Kalpataru Avana', area: '3,900 sq.ft', price: '₹ 5.5 L/mo', status: 'Available' },
  { title: 'Lodha Bellissimo Sea View Duplex', loc: 'Mahalaxmi', bld: 'Lodha Bellissimo', area: '4,300 sq.ft', price: '₹ 6.8 L/mo', status: 'Under Negotiation' },
  { title: 'Beau Palais Designer 4BHK', loc: 'Malabar Hill', bld: 'Beau Palais', area: '3,800 sq.ft', price: '₹ 6.2 L/mo', status: 'Available' },
  { title: 'Sea Face Park Heritage Residence', loc: 'Worli Sea Face', bld: 'Sea Face Park', area: '3,200 sq.ft', price: '₹ 5.5 L/mo', status: 'Available' },
  { title: 'World Crest 3BHK Designer Suite', loc: 'Lower Parel', bld: 'World Crest', area: '2,500 sq.ft', price: '₹ 3.9 L/mo', status: 'Available' },
  { title: 'Vivarea Tower C 3BHK Furnished', loc: 'Mahalaxmi', bld: 'Vivarea Tower C', area: '2,700 sq.ft', price: '₹ 4.3 L/mo', status: 'Available' },
  { title: 'NCPA Tower 4BHK Panoramic Suite', loc: 'Marine Drive', bld: 'NCPA Tower', area: '4,100 sq.ft', price: '₹ 8.2 L/mo', status: 'Available' },
  { title: 'Lodha Altamount High Rise 3BHK', loc: 'Malabar Hill', bld: 'Lodha Altamount', area: '3,100 sq.ft', price: '₹ 6.0 L/mo', status: 'Available' },
  { title: 'Beaumonde Tower A 4BHK', loc: 'Prabhadevi', bld: 'Beaumonde Tower A', area: '3,600 sq.ft', price: '₹ 5.8 L/mo', status: 'Available' },
  { title: 'Tahnee Heights Sea View 4BHK', loc: 'Malabar Hill', bld: 'Tahnee Heights', area: '4,000 sq.ft', price: '₹ 7.2 L/mo', status: 'Available' },
  { title: 'Mehr-Naz Panoramic Marine Drive Flat', loc: 'Marine Drive', bld: 'Mehr-Naz Building', area: '3,300 sq.ft', price: '₹ 5.9 L/mo', status: 'Available' }
];

const residentialOutrightList = [
  { title: 'Samudra Mahal Sky Villa (Sole Mandate)', loc: 'Worli Sea Face', bld: 'Samudra Mahal', area: '3,800 sq.ft', price: '₹ 25.0 Cr', status: 'Available' },
  { title: 'The World Towers Signature Residence', loc: 'Lower Parel', bld: 'World One', area: '2,900 sq.ft', price: '₹ 18.0 Cr', status: 'Available' },
  { title: 'Vivarea Luxury Suite Tower B', loc: 'Mahalaxmi', bld: 'Vivarea Tower B', area: '3,200 sq.ft', price: '₹ 15.0 Cr', status: 'Available' },
  { title: 'IL Palazzo Panoramic Penthouse', loc: 'Malabar Hill', bld: 'IL Palazzo', area: '5,500 sq.ft', price: '₹ 45.0 Cr', status: 'Under Negotiation' },
  { title: 'Lodha Altamount Bilateral Villa', loc: 'Malabar Hill', bld: 'Lodha Altamount', area: '6,200 sq.ft', price: '₹ 65.0 Cr', status: 'Available' },
  { title: 'Beaumonde Sky Penthouse', loc: 'Prabhadevi', bld: 'Beaumonde Tower B', area: '5,800 sq.ft', price: '₹ 38.0 Cr', status: 'Available' },
  { title: 'NCPA Apartments Luxury Outright', loc: 'Nariman Point', bld: 'NCPA Apartments', area: '4,200 sq.ft', price: '₹ 34.0 Cr', status: 'Available' },
  { title: 'Ahuja Towers Penthouse Suite', loc: 'Prabhadevi', bld: 'Ahuja Towers', area: '6,900 sq.ft', price: '₹ 52.0 Cr', status: 'Sold' },
  { title: 'Kalpataru Avana Grand 4BHK', loc: 'Parel', bld: 'Kalpataru Avana', area: '4,600 sq.ft', price: '₹ 28.5 Cr', status: 'Available' },
  { title: 'Raheja Legend Ultra Luxury 5BHK', loc: 'Worli Sea Face', bld: 'Raheja Legend', area: '5,400 sq.ft', price: '₹ 42.0 Cr', status: 'Available' },
  { title: 'World One 4BHK Presidential Suite', loc: 'Lower Parel', bld: 'World One', area: '4,800 sq.ft', price: '₹ 35.0 Cr', status: 'Available' },
  { title: 'Vivarea Tower D Sky Suite', loc: 'Mahalaxmi', bld: 'Vivarea Tower D', area: '3,500 sq.ft', price: '₹ 19.0 Cr', status: 'Available' },
  { title: 'Usha Kiran Historic Penthouse', loc: 'Malabar Hill', bld: 'Usha Kiran', area: '6,000 sq.ft', price: '₹ 58.0 Cr', status: 'On Hold' },
  { title: 'Lodha Bellissimo High Rise Sky Villa', loc: 'Mahalaxmi', bld: 'Lodha Bellissimo', area: '5,100 sq.ft', price: '₹ 33.0 Cr', status: 'Available' },
  { title: 'Sterling Seaface Duplex', loc: 'Worli Sea Face', bld: 'Sterling Seaface', area: '4,900 sq.ft', price: '₹ 36.0 Cr', status: 'Available' },
  { title: 'Tahnee Heights Sea View 4BHK Outright', loc: 'Malabar Hill', bld: 'Tahnee Heights', area: '4,400 sq.ft', price: '₹ 31.0 Cr', status: 'Available' },
  { title: 'Rustomjee Crown 4BHK Outright', loc: 'Prabhadevi', bld: 'Rustomjee Crown', area: '3,800 sq.ft', price: '₹ 22.5 Cr', status: 'Available' },
  { title: 'Beau Palais Malabar Hill Outright', loc: 'Malabar Hill', bld: 'Beau Palais', area: '4,100 sq.ft', price: '₹ 29.0 Cr', status: 'Available' },
  { title: 'World Crest Penthouse 4BHK', loc: 'Lower Parel', bld: 'World Crest', area: '4,500 sq.ft', price: '₹ 29.5 Cr', status: 'Available' },
  { title: 'Vivarea Tower A 3BHK Outright', loc: 'Mahalaxmi', bld: 'Vivarea Tower A', area: '3,000 sq.ft', price: '₹ 16.5 Cr', status: 'Available' },
  { title: 'Sea Face Park Grand Residence', loc: 'Worli Sea Face', bld: 'Sea Face Park', area: '4,000 sq.ft', price: '₹ 27.0 Cr', status: 'Available' },
  { title: 'Lodha Altamount 4BHK Tower Villa', loc: 'Malabar Hill', bld: 'Lodha Altamount', area: '5,000 sq.ft', price: '₹ 48.0 Cr', status: 'Under Negotiation' },
  { title: 'Ahuja Towers 3BHK Sea View', loc: 'Prabhadevi', bld: 'Ahuja Towers', area: '3,100 sq.ft', price: '₹ 20.0 Cr', status: 'Available' },
  { title: 'Samudra Mahal 4BHK Sunset Residence', loc: 'Worli Sea Face', bld: 'Samudra Mahal', area: '4,200 sq.ft', price: '₹ 30.0 Cr', status: 'Available' },
  { title: 'NCPA Marine Drive Penthouse', loc: 'Marine Drive', bld: 'NCPA Penthouse Tower', area: '5,600 sq.ft', price: '₹ 46.0 Cr', status: 'Available' },
  { title: 'Beaumonde Tower B 3BHK Outright', loc: 'Prabhadevi', bld: 'Beaumonde Tower B', area: '3,200 sq.ft', price: '₹ 21.0 Cr', status: 'Available' },
  { title: 'Mehr-Naz Heritage 3BHK Outright', loc: 'Marine Drive', bld: 'Mehr-Naz', area: '3,500 sq.ft', price: '₹ 24.5 Cr', status: 'Available' },
  { title: 'Kalpataru Avana 5BHK Duplex', loc: 'Parel', bld: 'Kalpataru Avana', area: '5,800 sq.ft', price: '₹ 39.0 Cr', status: 'Available' }
];

function buildProps(list, category, transType, prefix) {
  return list.map((item, idx) => {
    const num = String(idx + 1).padStart(3, '0');
    const agent = agents[idx % agents.length];
    const img1 = imagesPool[idx % imagesPool.length];
    const img2 = imagesPool[(idx + 1) % imagesPool.length];
    const img3 = imagesPool[(idx + 2) % imagesPool.length];
    return {
      id: `BNR-${prefix}-${num}`,
      title: item.title,
      location: item.loc,
      building: item.bld,
      area: item.area,
      price: item.price,
      category: category,
      transactionType: transType,
      status: item.status,
      furnishing: category === 'COMMERCIAL' ? (transType === 'LEASE' ? 'Bare Shell' : 'Fully Furnished') : 'Fully Furnished',
      floor: `${10 + (idx % 35)}th of 50 Floors`,
      carParks: `${2 + (idx % 3)} Covered Basements`,
      ownerName: `Mandate Client ${prefix}-${num}`,
      ownerPhone: `+91 98200 ${String(10000 + idx * 317).slice(0, 5)}`,
      agentId: agent.id,
      agentName: agent.name,
      agentRole: agent.role,
      images: [img1, img2, img3],
      image: img1,
      remarks: `Exclusive South Mumbai portfolio listing. 100% verified legal clear title, private elevator lobby, and premium amenities.`,
      createdAt: `2026-11-01 09:30 AM`,
      createdBy: agent.name,
      updatedAt: `2026-11-03 04:15 PM`,
      updatedBy: 'Anil Patil',
      activityHistory: [
        { action: 'Listing Mandate Registered', user: agent.name, time: '2026-11-01 09:30 AM' }
      ]
    };
  });
}

const cl = buildProps(commercialLeaseList, 'COMMERCIAL', 'LEASE', 'CL');
const co = buildProps(commercialOutrightList, 'COMMERCIAL', 'OUTRIGHT', 'CO');
const rl = buildProps(residentialLeaseList, 'RESIDENTIAL', 'LEASE', 'RL');
const ro = buildProps(residentialOutrightList, 'RESIDENTIAL', 'OUTRIGHT', 'RO');

const allProperties = [...cl, ...co, ...rl, ...ro];

console.log('Commercial Lease count:', cl.length);
console.log('Commercial Outright count:', co.length);
console.log('Residential Lease count:', rl.length);
console.log('Residential Outright count:', ro.length);
console.log('Total verified properties:', allProperties.length);

fs.writeFileSync('generated_104_props.json', JSON.stringify(allProperties, null, 2));
fs.writeFileSync('generated_104_props_min.js', 'const BNR_INITIAL_104_PROPERTIES = ' + JSON.stringify(allProperties) + ';');
