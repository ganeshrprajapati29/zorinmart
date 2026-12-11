// Starter catalogue for launch: fictional supplier businesses + realistic product listings.
// Every record is flagged `isDemo` internally (never shown in the UI) so the whole set can be
// removed with `node src/scripts/seed-catalog.js --remove`. Sellers are never marked verified, and
// buyer enquiries on these listings are routed to the ZorinMart team (see forms.routes.js).

/** [name, city, stateSlug, businessType, categorySlugs, yearEstablished, employeeRange] */
export const CATALOG_SELLERS = [
  ['Shree Ganesh E-Mobility', 'Ghaziabad', 'uttar-pradesh', 'manufacturer', ['e-rickshaws'], 2014, '51–100'],
  ['Vardhman EV Components', 'Ludhiana', 'punjab', 'manufacturer', ['ev-spare-parts'], 2011, '101–250'],
  ['Sunrise Battery Technologies', 'Noida', 'uttar-pradesh', 'manufacturer', ['ev-batteries'], 2017, '51–100'],
  ['Pratham Electric Vehicles', 'Pune', 'maharashtra', 'oem', ['electric-scooters'], 2019, '101–250'],
  ['Kaveri Auto Electricals', 'Coimbatore', 'tamil-nadu', 'manufacturer', ['ev-spare-parts'], 2009, '51–100'],
  ['Northstar Charging Systems', 'Gurugram', 'haryana', 'manufacturer', ['ev-chargers'], 2018, '26–50'],
  ['Ganga E-Rickshaw Works', 'Patna', 'bihar', 'manufacturer', ['e-rickshaws'], 2015, '26–50'],
  ['Om Sai Motors & EV', 'Nashik', 'maharashtra', 'dealer', ['electric-scooters', 'ev-accessories'], 2016, '11–25'],
  ['Aarav Green Mobility', 'Bengaluru', 'karnataka', 'oem', ['electric-scooters', 'oem-ckd-kits'], 2020, '51–100'],
  ['Bharat Power Cells', 'Hyderabad', 'telangana', 'manufacturer', ['ev-batteries'], 2016, '101–250'],
  ['Rudra Cargo EV', 'Jaipur', 'rajasthan', 'oem', ['l5-cargo-vehicles'], 2021, '26–50'],
  ['Saarthi E-Loaders', 'Lucknow', 'uttar-pradesh', 'manufacturer', ['e-rickshaws', 'l5-cargo-vehicles'], 2017, '51–100'],
  ['Trident Motor Controls', 'Chennai', 'tamil-nadu', 'manufacturer', ['ev-spare-parts'], 2013, '51–100'],
  ['Navkar EV Traders', 'Ahmedabad', 'gujarat', 'trader', ['ev-accessories', 'ev-spare-parts'], 2018, '11–25'],
  ['Jyoti Lithium Packs', 'Rajkot', 'gujarat', 'manufacturer', ['ev-batteries'], 2019, '26–50'],
  ['Pioneer EV Chargers', 'Mumbai', 'maharashtra', 'distributor', ['ev-chargers'], 2017, '26–50'],
  ['Shubh Laxmi E-Vehicles', 'Kolkata', 'west-bengal', 'manufacturer', ['e-rickshaws'], 2012, '101–250'],
  ['Apex Hub Motors', 'Faridabad', 'haryana', 'manufacturer', ['ev-spare-parts'], 2015, '51–100'],
  ['Greenline Mobility Solutions', 'Indore', 'madhya-pradesh', 'dealer', ['electric-scooters', 'e-rickshaws'], 2019, '11–25'],
  ['Vayu E-Bikes', 'Kochi', 'kerala', 'dealer', ['electric-scooters', 'ev-accessories'], 2020, '11–25'],
  ['Mahalaxmi Battery House', 'Kanpur', 'uttar-pradesh', 'distributor', ['ev-batteries'], 2008, '26–50'],
  ['Sanjivani Rider Gear', 'New Delhi', 'delhi', 'trader', ['ev-accessories'], 2016, '11–25'],
  ['Deccan CKD Imports', 'Hyderabad', 'telangana', 'importer', ['oem-ckd-kits'], 2018, '26–50'],
  ['Sahyadri Chassis Works', 'Pune', 'maharashtra', 'manufacturer', ['oem-ckd-kits'], 2010, '101–250'],
  ['Kohinoor Auto Parts', 'New Delhi', 'delhi', 'distributor', ['ev-spare-parts'], 2007, '26–50'],
  ['Ujjwal Lighting & Electricals', 'New Delhi', 'delhi', 'manufacturer', ['ev-spare-parts'], 2014, '51–100'],
  ['Tirupati EV Spares', 'Surat', 'gujarat', 'distributor', ['ev-spare-parts', 'ev-accessories'], 2017, '11–25'],
  ['Shakti Swap Energy', 'Bengaluru', 'karnataka', 'manufacturer', ['ev-chargers', 'ev-batteries'], 2021, '26–50'],
  ['Nandi Fleet Vehicles', 'Mysuru', 'karnataka', 'dealer', ['l5-cargo-vehicles'], 2019, '11–25'],
  ['Aadhya Electric Carts', 'Chennai', 'tamil-nadu', 'manufacturer', ['e-rickshaws'], 2016, '26–50'],
  ['Vindhya EV Industries', 'Bhopal', 'madhya-pradesh', 'manufacturer', ['e-rickshaws', 'l5-cargo-vehicles'], 2018, '51–100'],
  ['Malwa Battery Solutions', 'Indore', 'madhya-pradesh', 'manufacturer', ['ev-batteries'], 2015, '26–50'],
  ['Prakash Tyres & Wheels', 'Kolkata', 'west-bengal', 'trader', ['ev-spare-parts'], 2006, '11–25'],
  ['Doaba E-Cargo', 'Jalandhar', 'punjab', 'oem', ['l5-cargo-vehicles'], 2020, '26–50'],
  ['Swastik Motor Works', 'Ahmedabad', 'gujarat', 'oem', ['electric-scooters'], 2017, '51–100'],
  ['Arjun Contract Manufacturing', 'Chakan', 'maharashtra', 'service', ['oem-ckd-kits'], 2012, '251–500'],
  ['Neelkanth Charging Cables', 'New Delhi', 'delhi', 'manufacturer', ['ev-chargers'], 2019, '26–50'],
  ['Sagar Cold Chain EV', 'Mumbai', 'maharashtra', 'oem', ['l5-cargo-vehicles'], 2022, '11–25'],
  ['Gomti Waste-Tech Vehicles', 'Lucknow', 'uttar-pradesh', 'manufacturer', ['l5-cargo-vehicles'], 2018, '26–50'],
  ['Kesari BMS Electronics', 'Pune', 'maharashtra', 'manufacturer', ['ev-batteries', 'ev-spare-parts'], 2016, '26–50'],
  ['Ambika Helmets & Gear', 'New Delhi', 'delhi', 'manufacturer', ['ev-accessories'], 2011, '51–100'],
  ['Patliputra EV Motors', 'Patna', 'bihar', 'dealer', ['e-rickshaws', 'electric-scooters'], 2018, '11–25'],
];

const ABOUT = {
  manufacturer: (n, c, what) => `${n} is a ${c}-based manufacturer of ${what}. We supply dealers, distributors and fleet operators across India with consistent quality, GST invoicing and dependable after-sales support.`,
  oem: (n, c, what) => `${n} designs and assembles ${what} at its facility in ${c}. We work with dealers and fleet buyers across India and offer dealership opportunities in several states.`,
  dealer: (n, c, what) => `${n} is a multi-brand dealer of ${what} in ${c}, serving retail, fleet and institutional buyers with financing support, registration help and service.`,
  distributor: (n, c, what) => `${n} distributes ${what} from ${c} to workshops, dealers and OEMs, with ready stock and fast dispatch across India.`,
  trader: (n, c, what) => `${n} is a ${c}-based trader of ${what}, supplying EV dealerships and retailers with competitive bulk pricing.`,
  importer: (n, c, what) => `${n} imports and supplies ${what} to new EV brands and assemblers, with documentation, customs and assembly-line guidance from ${c}.`,
  service: (n, c, what) => `${n} offers ${what} from ${c}, from prototype to volume production for EV start-ups and established brands.`,
};
const WHAT = {
  'electric-scooters': 'electric scooters and motorcycles',
  'e-rickshaws': 'e-rickshaws, e-loaders and e-carts',
  'l5-cargo-vehicles': 'L5 electric cargo three-wheelers',
  'ev-batteries': 'EV batteries and battery management systems',
  'ev-chargers': 'EV chargers and charging accessories',
  'ev-spare-parts': 'EV spare parts and components',
  'ev-accessories': 'EV rider accessories',
  'oem-ckd-kits': 'CKD/SKD kits, chassis and contract manufacturing',
};
export const sellerAbout = (name, city, type, cats) => ABOUT[type](name, city, cats.map((c) => WHAT[c]).join(' and '));

// ---------------- Product templates ----------------
// Each subcategory lists templates; every combination of `v` values is one listing.
// title/specs/desc receive the chosen values. price: [min, max] rupees (rounded) or null (on request).

const km = (ah, v) => Math.round((ah * v) / 1000 * 18); // rough range per kWh for light EVs

export const TEMPLATES = {
  // -------- Electric scooters --------
  'high-speed-scooters': [{
    v: { w: [1500, 2000, 2500, 3000], bat: [['60V', 30], ['60V', 40], ['72V', 40], ['72V', 50]] },
    title: ({ w, bat }) => `${w}W High Speed Electric Scooter with ${bat[0]} ${bat[1]}Ah Lithium Battery`,
    price: ({ w, bat }) => [52000 + w * 9 + bat[1] * 650, 62000 + w * 11 + bat[1] * 750], unit: 'Piece', moq: 5,
    specs: ({ w, bat }) => [['Motor', `${w}W BLDC hub motor`], ['Battery', `${bat[0]} ${bat[1]}Ah Li-ion (NMC)`], ['Top speed', `${Math.min(85, 45 + w / 80)} km/h`], ['Range', `${km(bat[1], parseInt(bat[0], 10))}–${km(bat[1], parseInt(bat[0], 10)) + 20} km per charge`], ['Charging time', '4–5 hours'], ['Brakes', 'Front disc / rear drum, CBS'], ['Registration', 'RTO registration required']],
    tags: ['high speed scooter', 'lithium scooter', 'rto registered'],
  }],
  'low-speed-scooters': [{
    v: { bat: ['48V 24Ah Lithium', '60V 26Ah Lithium', '48V 32Ah Lead-acid', '60V 30Ah Lithium'], body: ['Classic', 'Sporty', 'Family'] },
    title: ({ bat, body }) => `${body} Low Speed Electric Scooter 250W – ${bat} Battery (No Licence Required)`,
    price: ({ bat }) => (bat.includes('Lead') ? [34000, 41000] : [41000, 56000]), unit: 'Piece', moq: 10,
    specs: ({ bat }) => [['Motor', '250W BLDC hub motor'], ['Battery', bat], ['Top speed', '25 km/h'], ['Range', bat.includes('60V') ? '75–90 km' : '55–70 km'], ['Loading capacity', '150 kg'], ['Licence / registration', 'Not required (low speed)'], ['Warranty', '1 year motor & controller']],
    tags: ['low speed scooter', 'no licence scooter', 'electric scooty'],
  }],
  'electric-motorcycles': [{
    v: { w: [3000, 4000, 5000], bat: ['72V 40Ah', '72V 50Ah', '72V 60Ah'], style: ['Street', 'Commuter'] },
    title: ({ w, bat, style }) => `${style} Electric Motorcycle ${w}W with ${bat} Lithium Battery`,
    price: ({ w, bat }) => [98000 + w * 10 + parseInt(bat.split(' ')[1], 10) * 600, 115000 + w * 12 + parseInt(bat.split(' ')[1], 10) * 700], unit: 'Piece', moq: 3,
    specs: ({ w, bat }) => [['Motor', `${w}W mid-drive / hub motor`], ['Battery', `${bat} Li-ion with smart BMS`], ['Top speed', `${70 + w / 250} km/h`], ['Range', `${80 + parseInt(bat.split(' ')[1], 10)} km (eco mode)`], ['Charging', '5 hours (standard), fast-charge ready'], ['Brakes', 'Dual disc with CBS'], ['Features', 'Digital cluster, reverse mode, USB charging']],
    tags: ['electric bike', 'electric motorcycle', 'ev bike'],
  }],
  'electric-mopeds': [{
    v: { bat: ['48V 24Ah', '48V 30Ah', '60V 24Ah'], use: ['Delivery', 'Commuter', 'Ladies'], basket: ['with front basket', 'with rear carrier'] },
    title: ({ bat, use, basket }) => `${use} Electric Moped ${bat} ${basket}`,
    price: ({ bat }) => [29000 + parseInt(bat.split(' ')[1], 10) * 300, 36000 + parseInt(bat.split(' ')[1], 10) * 350], unit: 'Piece', moq: 10,
    specs: ({ bat }) => [['Motor', '250W hub motor'], ['Battery', `${bat} lithium-ion, removable`], ['Top speed', '25 km/h'], ['Range', '50–70 km'], ['Pedal assist', 'Yes'], ['Frame', 'High-tensile steel'], ['Licence', 'Not required']],
    tags: ['electric moped', 'e-cycle', 'delivery moped'],
  }],
  'delivery-scooters': [{
    v: { load: [150, 200, 250], bat: ['60V 30Ah', '60V 40Ah', '72V 40Ah'], box: ['top box', 'rear carrier'] },
    title: ({ load, bat, box }) => `Cargo Delivery E-Scooter ${load} kg Payload, ${bat} Battery with ${box}`,
    price: ({ load, bat }) => [56000 + load * 60 + parseInt(bat.split(' ')[1], 10) * 500, 66000 + load * 70 + parseInt(bat.split(' ')[1], 10) * 600], unit: 'Piece', moq: 5,
    specs: ({ load, bat, box }) => [['Payload', `${load} kg`], ['Battery', `${bat} Li-ion, swappable`], ['Motor', '1500W BLDC'], ['Range', `${parseInt(bat.split(' ')[1], 10) * 2 + 20} km`], ['Storage', box === 'top box' ? '90 L weatherproof top box' : 'Heavy-duty rear carrier'], ['Use', 'Food, grocery and e-commerce delivery'], ['Fleet', 'GPS/IoT telematics optional']],
    tags: ['delivery scooter', 'fleet scooter', 'cargo scooter'],
  }],

  // -------- E-rickshaws --------
  'passenger-e-rickshaws': [{
    v: { seat: ['4+1 Seater', '5+1 Seater', '6+1 Seater'], bat: ['Lead-acid 4×12V 120Ah', 'Lead-acid 4×12V 140Ah', 'Lithium 51V 105Ah', 'Lithium 51V 130Ah'], body: ['MS body', 'Fibre roof'] },
    title: ({ seat, bat, body }) => `${seat} Passenger E-Rickshaw, ${bat} Battery, ${body}`,
    price: ({ bat, seat }) => (bat.startsWith('Lithium') ? [158000, 192000] : [118000, 148000]).map((p) => p + (seat.startsWith('6') ? 9000 : 0)), unit: 'Piece', moq: 1,
    specs: ({ seat, bat }) => [['Seating', seat.replace(' Seater', ' (passengers + driver)')], ['Motor', '1000W–1200W BLDC'], ['Battery', bat], ['Range', bat.startsWith('Lithium') ? '120–140 km' : '90–110 km'], ['Top speed', '25 km/h'], ['Approval', 'ICAT/ARAI approved model'], ['Brakes', 'Drum brakes with hand brake']],
    tags: ['e rickshaw', 'battery rickshaw', 'toto'],
  }],
  'e-loaders': [{
    v: { load: [500, 700, 1000], bat: ['Lead-acid 4×12V 130Ah', 'Lithium 51V 105Ah', 'Lithium 60V 120Ah'], deck: ['open deck', 'box body', 'tipper deck'] },
    title: ({ load, bat, deck }) => `E-Loader ${load} kg with ${deck}, ${bat} Battery`,
    price: ({ load, bat }) => [112000 + load * 40 + (bat.startsWith('Lithium') ? 32000 : 0), 132000 + load * 45 + (bat.startsWith('Lithium') ? 38000 : 0)], unit: 'Piece', moq: 1,
    specs: ({ load, bat, deck }) => [['Payload', `${load} kg`], ['Body', deck], ['Battery', bat], ['Motor', '1200W–1500W BLDC with differential'], ['Range', '80–110 km'], ['Gradeability', '12°'], ['Approval', 'ICAT approved']],
    tags: ['e loader', 'cargo e rickshaw', 'battery loader'],
  }],
  'e-carts': [{
    v: { type: ['4-Seater Golf Cart', '6-Seater Golf Cart', '8-Seater Shuttle Cart', 'Vegetable Vending E-Cart', 'Garbage Collection E-Cart'], bat: ['48V Lead-acid', '48V Lithium'] },
    title: ({ type, bat }) => `${type} – ${bat} Battery`,
    price: ({ type, bat }) => {
      const base = type.includes('Golf') ? (type.startsWith('6') ? 290000 : 235000) : type.includes('Shuttle') ? 360000 : 98000;
      return [base + (bat.includes('Lithium') ? 40000 : 0), base * 1.15 + (bat.includes('Lithium') ? 48000 : 0)];
    },
    unit: 'Piece', moq: 1,
    specs: ({ type, bat }) => [['Type', type], ['Battery', `${bat}, ${bat.includes('Lithium') ? '105Ah' : '8×6V 200Ah'}`], ['Motor', type.includes('Golf') || type.includes('Shuttle') ? '4 kW AC motor' : '1000W BLDC'], ['Range', '60–80 km'], ['Use', type.includes('Golf') || type.includes('Shuttle') ? 'Resorts, campuses, hospitals, townships' : 'Municipal and street vending'], ['Charging', '6–8 hours'], ['Warranty', '1 year']],
    tags: ['golf cart', 'electric cart', 'e cart'],
  }],
  'e-auto-l5m': [{
    v: { seat: ['3+1 Seater', '4+1 Seater'], bat: ['7.4 kWh Lithium', '8.9 kWh Lithium', '10.2 kWh Lithium'], color: ['Green-Yellow', 'Blue-White', 'Black-Yellow'] },
    title: ({ seat, bat, color }) => `L5M Electric Auto Rickshaw ${seat}, ${bat} Battery (${color})`,
    price: ({ bat }) => [268000 + parseFloat(bat) * 9000, 298000 + parseFloat(bat) * 10000], unit: 'Piece', moq: 1,
    specs: ({ seat, bat }) => [['Category', 'L5M passenger three-wheeler'], ['Seating', seat], ['Battery', `${bat} LFP`], ['Range', `${Math.round(parseFloat(bat) * 15)} km (certified)`], ['Top speed', '50 km/h'], ['Charging', '3.5–4 hours'], ['Registration', 'RTO registered, commercial permit']],
    tags: ['electric auto', 'e auto', 'l5m'],
  }],

  // -------- L5 cargo --------
  'container-body-cargo': [{
    v: { load: [500, 650, 750], bat: ['8 kWh', '10 kWh', '12 kWh'], body: ['closed container', 'container with roller shutter'] },
    title: ({ load, bat, body }) => `L5N Electric Cargo Three-Wheeler ${load} kg, ${body}, ${bat} LFP`,
    price: ({ bat }) => [318000 + parseInt(bat, 10) * 8000, 352000 + parseInt(bat, 10) * 9000], unit: 'Piece', moq: 1,
    specs: ({ load, bat, body }) => [['Payload', `${load} kg`], ['Body', `${body}, 6.5 ft deck`], ['Battery', `${bat} LFP with active BMS`], ['Range', `${parseInt(bat, 10) * 13} km`], ['Top speed', '50 km/h'], ['Gradeability', '21%'], ['Use', 'E-commerce, FMCG and parcel logistics']],
    tags: ['electric cargo', 'l5n', 'cargo three wheeler'],
  }],
  'open-deck-cargo': [{
    v: { load: [500, 700, 800], bat: ['8 kWh', '10 kWh', '12 kWh'], deck: ['6 ft deck', '7 ft deck'] },
    title: ({ load, bat, deck }) => `Open Deck L5 Electric Cargo Loader ${load} kg, ${deck}, ${bat} Battery`,
    price: ({ bat }) => [298000 + parseInt(bat, 10) * 8000, 334000 + parseInt(bat, 10) * 9000], unit: 'Piece', moq: 1,
    specs: ({ load, bat, deck }) => [['Payload', `${load} kg`], ['Deck', `${deck}, drop-side`], ['Battery', `${bat} LFP`], ['Range', `${parseInt(bat, 10) * 12 + 10} km`], ['Motor', '9 kW peak PMSM'], ['Top speed', '50 km/h'], ['Warranty', '3 years / 80,000 km battery']],
    tags: ['open body cargo', 'electric loader', 'l5 cargo'],
  }],
  'waste-collection-vehicles': [{
    v: { type: ['Hydraulic Tipper', 'Twin-Bin', 'Four-Bin Segregated', 'Hopper'], cap: ['1.2 cu m', '1.6 cu m', '2 cu m'] },
    title: ({ type, cap }) => `Electric ${type} Waste Collection Vehicle ${cap}`,
    price: ({ type }) => (type === 'Hydraulic Tipper' ? [338000, 392000] : [262000, 318000]), unit: 'Piece', moq: 2,
    specs: ({ type, cap }) => [['Type', type], ['Capacity', cap], ['Battery', '8–10 kWh LFP'], ['Range', '90–110 km'], ['Tipping', type === 'Hydraulic Tipper' ? 'Electro-hydraulic' : 'Manual tilt bins'], ['Use', 'Municipal door-to-door collection'], ['Compliance', 'Swachh Bharat tender specs']],
    tags: ['garbage vehicle', 'waste collection', 'municipal ev'],
  }],
  'refrigerated-cargo': [{
    v: { temp: ['+2 to +8 °C', '-18 °C frozen', '0 to +4 °C'], box: ['1.5 cu m', '2 cu m', '2.5 cu m'] },
    title: ({ temp, box }) => `Refrigerated Electric Cargo Vehicle ${box} Box (${temp})`,
    price: ({ temp, box }) => [438000 + parseFloat(box) * 30000 + (temp.startsWith('-') ? 45000 : 0), 492000 + parseFloat(box) * 34000 + (temp.startsWith('-') ? 50000 : 0)], unit: 'Piece', moq: 1,
    specs: ({ temp, box }) => [['Box volume', box], ['Temperature', temp], ['Insulation', '80 mm PUF panels'], ['Refrigeration', 'Battery-driven DC compressor'], ['Battery', '12 kWh LFP'], ['Range', '90 km with reefer on'], ['Use', 'Dairy, pharma, frozen food, seafood']],
    tags: ['reefer', 'cold chain ev', 'refrigerated vehicle'],
  }],

  // -------- Batteries --------
  'lithium-ion-battery-packs': [{
    v: { v: [48, 60, 72], ah: [24, 30, 40, 50, 60] },
    title: ({ v, ah }) => `${v}V ${ah}Ah Lithium-ion Battery Pack for Electric Scooter (NMC)`,
    price: ({ v, ah }) => [Math.round(v * ah * 9.5), Math.round(v * ah * 11.5)], unit: 'Piece', moq: 10,
    specs: ({ v, ah }) => [['Nominal voltage', `${v}V`], ['Capacity', `${ah}Ah (${((v * ah) / 1000).toFixed(2)} kWh)`], ['Chemistry', 'NMC, Grade-A 18650/21700 cells'], ['BMS', 'Smart BMS, CAN/UART'], ['Cycle life', '1,200+ cycles @ 80% DoD'], ['Casing', 'IP67 aluminium'], ['Certification', 'AIS-156 compliant']],
    tags: ['lithium battery', 'scooter battery', 'li-ion pack'],
  }],
  'lfp-batteries': [{
    v: { v: ['51.2V', '60.8V', '64V'], ah: [80, 105, 120, 150] },
    title: ({ v, ah }) => `${v} ${ah}Ah LFP Battery for E-Rickshaw / Loader`,
    price: ({ v, ah }) => [Math.round(parseFloat(v) * ah * 10.5), Math.round(parseFloat(v) * ah * 12.5)], unit: 'Piece', moq: 5,
    specs: ({ v, ah }) => [['Nominal voltage', v], ['Capacity', `${ah}Ah (${((parseFloat(v) * ah) / 1000).toFixed(1)} kWh)`], ['Chemistry', 'LiFePO4 prismatic cells'], ['Cycle life', '2,500+ cycles'], ['BMS', '100A continuous, Bluetooth app'], ['Weight', `${Math.round(ah * 0.27)} kg`], ['Warranty', '3 years']],
    tags: ['lfp battery', 'e rickshaw lithium battery', 'lifepo4'],
  }],
  'lead-acid-batteries': [{
    v: { ah: [100, 120, 130, 140, 150], type: ['Tubular deep-cycle', 'Flat-plate SMF'] },
    title: ({ ah, type }) => `12V ${ah}Ah ${type} E-Rickshaw Battery (Set of 4)`,
    price: ({ ah, type }) => [Math.round(ah * 4 * (type.startsWith('Tubular') ? 92 : 78)), Math.round(ah * 4 * (type.startsWith('Tubular') ? 105 : 90))], unit: 'Set', moq: 5,
    specs: ({ ah, type }) => [['Voltage', '12V per battery, 48V set'], ['Capacity', `${ah}Ah @ C20`], ['Type', type], ['Cycle life', type.startsWith('Tubular') ? '600–800 cycles' : '350–450 cycles'], ['Maintenance', type.startsWith('Tubular') ? 'Low (top-up every 3 months)' : 'Maintenance-free'], ['Warranty', '12 months'], ['Exchange', 'Old battery buy-back available']],
    tags: ['e rickshaw battery', 'tubular battery', 'lead acid'],
  }],
  'battery-cells': [{
    v: { cell: ['18650 3.6V 2600mAh NMC', '18650 3.6V 3000mAh NMC', '21700 3.6V 4800mAh NMC', '32700 3.2V 6000mAh LFP', 'Prismatic 3.2V 100Ah LFP', 'Prismatic 3.2V 280Ah LFP'], grade: ['Grade A', 'Grade A (matched)'] },
    title: ({ cell, grade }) => `${cell} Lithium Cell – ${grade}`,
    price: ({ cell }) => (cell.startsWith('Prismatic') ? (cell.includes('280') ? [7800, 9800] : [3100, 3900]) : cell.startsWith('32700') ? [210, 280] : cell.startsWith('21700') ? [240, 320] : [125, 175]), unit: 'Piece', moq: 200,
    specs: ({ cell }) => [['Cell', cell], ['Format', cell.split(' ')[0]], ['Max discharge', cell.startsWith('Prismatic') ? '1C continuous' : '3C continuous'], ['Cycle life', cell.includes('LFP') ? '3,000+ cycles' : '800+ cycles'], ['IR', '≤ 20 mΩ (cylindrical) / ≤ 0.3 mΩ (prismatic)'], ['Documents', 'MSDS, UN38.3, test report'], ['Packing', 'Tray / carton, sea-worthy']],
    tags: ['lithium cells', 'battery cells', 'lfp cells'],
  }],
  bms: [{
    v: { s: ['13S 48V', '16S 60V', '20S 72V', '16S 48V LFP', '20S 60V LFP'], a: [30, 60, 100] },
    title: ({ s, a }) => `${s} ${a}A Smart BMS with Bluetooth for EV Battery`,
    price: ({ a }) => [900 + a * 28, 1300 + a * 34], unit: 'Piece', moq: 20,
    specs: ({ s, a }) => [['Configuration', s], ['Continuous current', `${a}A`], ['Balancing', 'Passive, 60 mA'], ['Protection', 'Over-charge, over-discharge, short circuit, temperature'], ['Communication', 'Bluetooth app + UART/CAN'], ['Waterproofing', 'Potted, IP65'], ['Warranty', '1 year']],
    tags: ['bms', 'battery management system', 'smart bms'],
  }],

  // -------- Chargers --------
  'ac-chargers': [{
    v: { kw: ['3.3 kW', '7.4 kW', '11 kW', '22 kW'], mount: ['wall-mounted', 'pedestal'], conn: ['Type 2 socket', 'Type 2 tethered cable'] },
    title: ({ kw, mount, conn }) => `${kw} AC EV Charger, ${mount}, ${conn}`,
    price: ({ kw, mount }) => [12000 + parseFloat(kw) * 1800 + (mount === 'pedestal' ? 9000 : 0), 16000 + parseFloat(kw) * 2200 + (mount === 'pedestal' ? 11000 : 0)], unit: 'Piece', moq: 2,
    specs: ({ kw, conn }) => [['Output', kw], ['Connector', conn], ['Input', parseFloat(kw) > 7.4 ? '415V AC, 3-phase' : '230V AC, single phase'], ['Protection', 'RCD Type A + 6 mA DC, IP55'], ['Connectivity', 'OCPP 1.6J, Wi-Fi/4G, RFID'], ['Display', 'LED status + app'], ['Certification', 'BIS / IEC 61851']],
    tags: ['ac charger', 'ev charger', 'wallbox'],
  }],
  'dc-fast-chargers': [{
    v: { kw: [15, 30, 60, 120], guns: ['single gun CCS2', 'dual gun CCS2', 'CCS2 + Type 6 (LEV)'] },
    title: ({ kw, guns }) => `${kw} kW DC Fast EV Charger – ${guns}`,
    price: ({ kw }) => [Math.round(150000 + kw * 9500), Math.round(190000 + kw * 11500)], unit: 'Piece', moq: 1,
    specs: ({ kw, guns }) => [['Output power', `${kw} kW`], ['Connectors', guns], ['Output voltage', '200–1000V DC'], ['Efficiency', '≥ 95%'], ['Protocol', 'OCPP 1.6J / 2.0.1'], ['Payments', 'App, RFID, UPI QR'], ['Ingress', 'IP54, -20 °C to +55 °C']],
    tags: ['dc fast charger', 'ccs2 charger', 'charging station'],
  }],
  'portable-chargers': [{
    v: { v: ['48V', '60V', '72V'], a: ['5A', '10A', '15A'], chem: ['Lithium', 'Lead-acid'] },
    title: ({ v, a, chem }) => `${v} ${a} Smart Charger for ${chem} EV Battery`,
    price: ({ a, chem }) => [1200 + parseInt(a, 10) * 220 + (chem === 'Lithium' ? 300 : 0), 1700 + parseInt(a, 10) * 260 + (chem === 'Lithium' ? 400 : 0)], unit: 'Piece', moq: 20,
    specs: ({ v, a, chem }) => [['Output', `${v} ${a}`], ['Battery type', chem], ['Charging stages', 'CC/CV, auto cut-off'], ['Input', '170–270V AC'], ['Protection', 'Short circuit, reverse polarity, overheat'], ['Cooling', 'Aluminium body with fan'], ['Connector', 'XLR / Anderson / custom on request']],
    tags: ['ev battery charger', 'e rickshaw charger', 'scooter charger'],
  }],
  'connectors-cables': [{
    v: { item: ['Type 2 to Type 2 Charging Cable 32A', 'Type 2 to Type 2 Charging Cable 16A', 'CCS2 Charging Gun 200A', 'Type 2 Socket Outlet 32A', 'Industrial Socket 16A IP67', 'Type 6 LEV Charging Connector'], len: ['5 m', '7.5 m'] },
    title: ({ item, len }) => (item.includes('Cable') ? `${item}, ${len}` : `${item}${len === '7.5 m' ? ' – Bulk Pack' : ''}`),
    price: ({ item }) => (item.includes('CCS2') ? [17000, 24000] : item.includes('Cable 32A') ? [11000, 15500] : item.includes('Cable 16A') ? [8200, 11800] : item.includes('Socket Outlet') ? [3200, 4800] : item.includes('Industrial') ? [650, 1100] : [2400, 3600]), unit: 'Piece', moq: 10,
    specs: ({ item, len }) => [['Product', item], ['Length', item.includes('Cable') || item.includes('Gun') ? len : 'N/A'], ['Standard', 'IEC 62196'], ['Insulation', 'TPU, UV resistant'], ['Ingress', 'IP54 (mated IP55)'], ['Temperature', '-30 °C to +50 °C'], ['Mating cycles', '10,000+']],
    tags: ['ev cable', 'type 2', 'charging connector'],
  }],
  'battery-swapping-stations': [{
    v: { docks: [8, 12, 16, 20], bat: ['2W packs (48–60V)', '3W packs (51V LFP)'] },
    title: ({ docks, bat }) => `${docks}-Dock Battery Swapping Station for ${bat}`,
    price: ({ docks }) => [180000 + docks * 26000, 220000 + docks * 31000], unit: 'Piece', moq: 1,
    specs: ({ docks, bat }) => [['Docks', String(docks)], ['Compatible packs', bat], ['Charging per dock', 'Up to 1.5 kW'], ['Safety', 'Per-slot thermal monitoring and fire suppression'], ['Access', 'App / QR / RFID'], ['Software', 'Fleet & inventory dashboard, OCPP'], ['Enclosure', 'Outdoor, IP54']],
    tags: ['battery swapping', 'swap station', 'battery as a service'],
  }],

  // -------- Spare parts --------
  'bldc-hub-motors': [{
    v: { w: [250, 1000, 1500, 2000, 3000], rim: ['10-inch', '12-inch', '13-inch'], v: ['48V', '60V', '72V'] },
    skip: ({ w, v }) => (w <= 250 && v !== '48V') || (w >= 3000 && v === '48V'),
    title: ({ w, rim, v }) => `${w}W ${v} BLDC Hub Motor ${rim} for Electric Scooter`,
    price: ({ w, rim }) => [3800 + w * 3.2 + (rim === '13-inch' ? 900 : 0), 4900 + w * 3.9 + (rim === '13-inch' ? 1100 : 0)], unit: 'Piece', moq: 10,
    specs: ({ w, rim, v }) => [['Rated power', `${w}W`], ['Voltage', v], ['Rim', `${rim} alloy`], ['Magnets', 'N42SH neodymium'], ['Brake', 'Disc compatible'], ['Hall sensors', '3 × 120°'], ['Efficiency', '≥ 88%']],
    tags: ['hub motor', 'bldc motor', 'scooter motor'],
  }],
  'motor-controllers': [{
    v: { v: ['48V', '60V', '72V'], a: [25, 35, 45, 60, 80], wave: ['Sine wave', 'Square wave'] },
    skip: ({ a, wave }) => wave === 'Square wave' && a > 45,
    title: ({ v, a, wave }) => `${v} ${a}A ${wave} BLDC Motor Controller`,
    price: ({ a, wave }) => [1500 + a * 52 + (wave === 'Sine wave' ? 600 : 0), 2100 + a * 62 + (wave === 'Sine wave' ? 800 : 0)], unit: 'Piece', moq: 20,
    specs: ({ v, a, wave }) => [['Voltage', v], ['Max current', `${a}A`], ['Waveform', wave], ['Modes', '3-speed, reverse, cruise'], ['Regen braking', wave === 'Sine wave' ? 'Yes' : 'No'], ['Programming', wave === 'Sine wave' ? 'Bluetooth / PC' : 'Fixed'], ['Housing', 'Aluminium, IP65']],
    tags: ['motor controller', 'bldc controller', 'ev controller'],
  }],
  'tyres-wheels': [{
    v: { size: ['90/90-12', '90/100-10', '3.00-10', '3.75-12', '4.00-8', '100/80-14'], type: ['Tubeless', 'Tube-type'], ply: ['4 PR', '6 PR'] },
    skip: ({ size, type }) => (size === '4.00-8' || size === '3.75-12') && type === 'Tubeless',
    title: ({ size, type, ply }) => `${size} ${type} Tyre ${ply} for ${size.startsWith('3.75') || size.startsWith('4.00') ? 'E-Rickshaw' : 'Electric Scooter'}`,
    price: ({ ply, size }) => [850 + (ply === '6 PR' ? 250 : 0) + (size.includes('14') ? 400 : 0), 1250 + (ply === '6 PR' ? 300 : 0) + (size.includes('14') ? 500 : 0)], unit: 'Piece', moq: 50,
    specs: ({ size, type, ply }) => [['Size', size], ['Construction', type], ['Ply rating', ply], ['Load index', ply === '6 PR' ? '58' : '51'], ['Tread', 'All-weather city pattern'], ['Compound', 'Low rolling resistance'], ['Warranty', 'Against manufacturing defects']],
    tags: ['scooter tyre', 'e rickshaw tyre', 'tubeless tyre'],
  }],
  'lights-electricals': [{
    v: { item: ['LED Headlight Assembly', 'LED Tail Light with Indicators', 'Digital Speedometer Cluster', 'DC-DC Converter 72V to 12V 15A', 'DC-DC Converter 48V to 12V 10A', 'Complete Wiring Harness', 'Throttle with Battery Indicator', 'Ignition Key Switch Set'], fit: ['for Electric Scooter', 'for E-Rickshaw'] },
    title: ({ item, fit }) => `${item} ${fit}`,
    price: ({ item }) => (item.includes('Headlight') ? [650, 1300] : item.includes('Tail') ? [380, 750] : item.includes('Speedometer') ? [900, 1800] : item.includes('Converter') ? [550, 1100] : item.includes('Harness') ? [700, 1500] : item.includes('Throttle') ? [260, 520] : [220, 450]), unit: 'Piece', moq: 25,
    specs: ({ item, fit }) => [['Product', item], ['Fitment', fit.replace('for ', '')], ['Voltage', '48–72V input (12V lighting)'], ['Ingress', 'IP65'], ['Connectors', 'Plug-and-play, OEM pin-out'], ['Testing', '100% function tested'], ['Warranty', '6 months']],
    tags: ['ev spare parts', 'headlight', 'dc converter'],
  }],
  'brakes-suspension': [{
    v: { item: ['Front Disc Brake Assembly 220 mm', 'Rear Disc Brake Kit 190 mm', 'Drum Brake Shoe Set', 'Front Telescopic Fork Pair', 'Rear Shock Absorber Pair (Adjustable)', 'E-Rickshaw Leaf Spring Set', 'Hydraulic Brake Lever Set', 'Brake Pads (Set of 10)'], fit: ['for Electric Scooter', 'for E-Rickshaw'] },
    skip: ({ item, fit }) => (item.includes('Leaf Spring') && fit.includes('Scooter')) || (item.includes('Telescopic') && fit.includes('Rickshaw')),
    title: ({ item, fit }) => `${item} ${fit}`,
    price: ({ item }) => (item.includes('Front Disc') ? [1700, 2900] : item.includes('Rear Disc') ? [1400, 2400] : item.includes('Drum') ? [180, 380] : item.includes('Fork') ? [2600, 4600] : item.includes('Shock') ? [1500, 3200] : item.includes('Leaf') ? [1800, 3100] : item.includes('Lever') ? [900, 1700] : [700, 1300]), unit: 'Set', moq: 20,
    specs: ({ item, fit }) => [['Product', item], ['Fitment', fit.replace('for ', '')], ['Material', item.includes('Disc') ? 'Stainless steel rotor, aluminium caliper' : 'Heat-treated steel'], ['Finish', 'Powder coated / zinc plated'], ['Testing', 'Fatigue and salt-spray tested'], ['Packing', 'Individual box'], ['Warranty', '6 months']],
    tags: ['brake', 'shock absorber', 'suspension'],
  }],

  // -------- Accessories --------
  helmets: [{
    v: { type: ['Full Face', 'Open Face', 'Half Face', 'Flip-Up Modular'], cert: ['ISI certified', 'ISI + DOT certified'], color: ['Matt Black', 'Glossy White', 'Red', 'Blue'] },
    skip: ({ type, color }) => type === 'Half Face' && color === 'Blue',
    title: ({ type, cert, color }) => `${type} Riding Helmet ${color} – ${cert}`,
    price: ({ type, cert }) => [(type === 'Half Face' ? 520 : type === 'Open Face' ? 780 : type.startsWith('Flip') ? 1650 : 1150) + (cert.includes('DOT') ? 350 : 0), (type === 'Half Face' ? 820 : type === 'Open Face' ? 1150 : type.startsWith('Flip') ? 2400 : 1750) + (cert.includes('DOT') ? 450 : 0)], unit: 'Piece', moq: 20,
    specs: ({ type, cert, color }) => [['Type', type], ['Certification', cert.replace(' certified', '')], ['Shell', 'ABS high-impact'], ['Visor', 'Scratch-resistant, UV protected'], ['Liner', 'Removable, washable'], ['Sizes', 'M / L / XL'], ['Colour', color]],
    tags: ['helmet', 'isi helmet', 'riding gear'],
  }],
  'mobile-holders': [{
    v: { type: ['Handlebar Mobile Holder', 'Waterproof Mobile Holder Pouch', 'Mirror-Mount Mobile Holder', 'Mobile Holder with USB Fast Charger'], grip: ['quick-release clamp', 'spring grip'] },
    title: ({ type, grip }) => `${type} with ${grip} for Scooters & Bikes`,
    price: ({ type }) => (type.includes('USB') ? [520, 890] : type.includes('Pouch') ? [280, 520] : [240, 480]), unit: 'Piece', moq: 50,
    specs: ({ type, grip }) => [['Product', type], ['Mount', grip], ['Phone size', '4.7"–6.9"'], ['Rotation', '360°'], ['Material', 'ABS + aluminium alloy'], ['Water resistance', type.includes('Pouch') ? 'IPX6 with touch window' : 'Splash resistant'], ['Packing', 'Retail box']],
    tags: ['mobile holder', 'phone mount', 'bike accessories'],
  }],
  'seat-covers': [{
    v: { type: ['Waterproof Scooter Seat Cover', 'Mesh Cushion Seat Cover', 'Leatherette Seat Cover', 'E-Rickshaw Seat Cushion Set', 'Full Scooter Body Cover'], color: ['Black', 'Brown', 'Black-Red'] },
    skip: ({ type, color }) => type.includes('Body Cover') && color !== 'Black',
    title: ({ type, color }) => `${type} – ${color}`,
    price: ({ type }) => (type.includes('Rickshaw') ? [1400, 2600] : type.includes('Body Cover') ? [320, 650] : type.includes('Leatherette') ? [380, 720] : [180, 420]), unit: 'Piece', moq: 50,
    specs: ({ type, color }) => [['Product', type], ['Colour', color], ['Material', type.includes('Mesh') ? '3D air mesh' : type.includes('Leatherette') ? 'PU leatherette' : '190T polyester, PU coated'], ['Fit', 'Universal with elastic edge'], ['Care', 'Hand wash'], ['Branding', 'Dealer logo printing on bulk orders'], ['Packing', 'Poly pack']],
    tags: ['seat cover', 'scooter cover', 'rickshaw seat'],
  }],
  toolkits: [{
    v: { kit: ['EV Service Toolkit 32 pcs', 'Insulated 1000V Tool Set 18 pcs', 'Socket & Spanner Set 46 pcs', 'Tyre Puncture Repair Kit', 'Battery Testing Kit with Digital Multimeter', 'Bike Roadside Toolkit 12 pcs'], box: ['blow-moulded case', 'canvas roll'] },
    skip: ({ kit, box }) => box === 'canvas roll' && (kit.includes('Insulated') || kit.includes('Battery')),
    title: ({ kit, box }) => `${kit} in ${box}`,
    price: ({ kit }) => (kit.includes('Insulated') ? [3800, 6400] : kit.includes('Battery') ? [2400, 4200] : kit.includes('46') ? [1500, 2700] : kit.includes('32') ? [2100, 3500] : kit.includes('Puncture') ? [350, 750] : [450, 900]), unit: 'Set', moq: 10,
    specs: ({ kit, box }) => [['Kit', kit], ['Case', box], ['Material', 'Chrome vanadium steel'], ['Insulation', kit.includes('Insulated') ? 'IEC 60900, 1000V AC' : 'N/A'], ['Use', 'EV workshops and service vans'], ['Warranty', 'Lifetime on hand tools (manufacturing defects)'], ['Packing', 'Carton of 10']],
    tags: ['toolkit', 'ev service tools', 'workshop tools'],
  }],

  // -------- OEM / CKD --------
  'ckd-scooter-kits': [{
    v: { model: ['Low Speed Scooter', 'High Speed Scooter', 'Electric Moped', 'Electric Motorcycle'], bat: ['without battery', 'with lithium battery'], lot: ['20 sets', '50 sets'] },
    title: ({ model, bat, lot }) => `CKD Kit for ${model} ${bat} – MOQ ${lot}`,
    price: ({ model, bat }) => {
      const base = model.includes('Motorcycle') ? 62000 : model.startsWith('High') ? 44000 : model.includes('Moped') ? 19500 : 26000;
      return [base + (bat.startsWith('with') ? 14000 : 0), base * 1.18 + (bat.startsWith('with') ? 17000 : 0)];
    },
    unit: 'Set', moq: 20,
    specs: ({ model, bat, lot }) => [['Model', model], ['Battery', bat], ['Lot', lot], ['Includes', 'Frame, body panels, motor, controller, wiring, lights, brakes, tyres'], ['Documentation', 'Assembly manual + BOM'], ['Support', 'Assembly-line setup guidance'], ['Customisation', 'Colours and logo on request']],
    tags: ['ckd kit', 'scooter kit', 'private label ev'],
  }],
  'skd-kits': [{
    v: { model: ['E-Rickshaw', 'E-Loader', 'Electric Scooter', 'L5 Cargo'], state: ['semi-assembled chassis', 'painted body, unassembled electricals'] },
    title: ({ model, state }) => `SKD Kit – ${model} (${state})`,
    price: ({ model }) => (model === 'L5 Cargo' ? [205000, 248000] : model === 'Electric Scooter' ? [32000, 42000] : [72000, 96000]), unit: 'Set', moq: 10,
    specs: ({ model, state }) => [['Model', model], ['Condition', state], ['Includes', 'Chassis, body, axle/suspension, wiring harness, controller, motor'], ['Battery', 'Optional'], ['Homologation', 'Support for ICAT/ARAI paperwork'], ['Shipping', 'Container-optimised packing'], ['Training', 'On-site assembly training']],
    tags: ['skd kit', 'semi knocked down', 'ev assembly'],
  }],
  'chassis-frames': [{
    v: { item: ['E-Rickshaw Chassis', 'E-Loader Chassis', 'Electric Scooter Frame', 'Electric Motorcycle Frame', 'L5 Cargo Ladder Chassis'], finish: ['powder coated', 'cathodic electro-coated (CED)'] },
    title: ({ item, finish }) => `${item} – MS, ${finish}`,
    price: ({ item, finish }) => (item.includes('L5') ? [24000, 34000] : item.includes('Rickshaw') || item.includes('Loader') ? [9500, 15500] : item.includes('Motorcycle') ? [7200, 11800] : [4200, 7400]).map((p) => p + (finish.includes('CED') ? 900 : 0)), unit: 'Piece', moq: 20,
    specs: ({ item, finish }) => [['Product', item], ['Material', 'Mild steel (IS 2062), CNC bent'], ['Finish', finish], ['Welding', 'Robotic MIG with jig fixtures'], ['Inspection', 'Dimensional report per lot'], ['Custom', 'Drawings / samples accepted'], ['Capacity', '2,000+ units per month']],
    tags: ['chassis', 'vehicle frame', 'ev chassis'],
  }],
  'contract-manufacturing': [{
    v: { svc: ['Contract Manufacturing of Electric Scooters', 'Contract Manufacturing of E-Rickshaws', 'Battery Pack Assembly Service', 'Robotic Welding & Fabrication of EV Frames', 'Wiring Harness Manufacturing', 'EV Assembly Line Setup & Consulting'], scale: ['pilot batches', 'volume production'] },
    title: ({ svc, scale }) => `${svc} – ${scale === 'pilot batches' ? 'Pilot Batches' : 'Volume Production'}`,
    price: () => null, unit: 'Project', moq: 1,
    specs: ({ svc, scale }) => [['Service', svc], ['Scale', scale], ['Facility', 'IATF-style quality system, end-of-line testing'], ['Engineering', 'DFM, BOM costing, sourcing'], ['Compliance', 'Homologation & AIS documentation support'], ['IP', 'NDA and white-label production'], ['Lead time', 'Quote within 7 working days']],
    tags: ['contract manufacturing', 'white label ev', 'oem manufacturing'],
  }],
};
