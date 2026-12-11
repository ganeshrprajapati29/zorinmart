// "Become a Vendor" form data, from the client's sheets (Oct 2026). Keys match backend VENDOR_CATEGORIES.
import { Banknote, BatteryCharging, Bike, Container, Gift, Handshake, Megaphone, PlugZap, Scale, Truck, Wrench } from 'lucide-react';

// anyOf: documents in the same group are alternatives — at least one of them must be uploaded.
const D = (key, label, required = false, multiple = false, anyOf) => ({ key, label, required, multiple, ...(anyOf ? { anyOf } : {}) });
/** GST certificate or PAN card — the vendor uploads any one of them (client, Nov 2026). */
const TAX_ID = 'gst-or-pan';
export const ANY_OF_LABELS = { [TAX_ID]: 'GST certificate or PAN card — any one is required' };

// Documents shared by product businesses.
const BRAND_DOCS = [D('logo', 'Company logo', true), D('brochure', 'Brochure (PDF)'), D('marketing', 'Marketing material / catalogue'), D('terms', 'Terms & conditions')];
const KYC_DOCS = [D('gst', 'GST certificate'), D('pan', 'PAN card'), D('msme', 'MSME certificate'), D('cin', 'CIN certificate'), D('iso', 'ISO certificate')];
const VEHICLE_DOCS = [...BRAND_DOCS, ...KYC_DOCS, D('icat', 'ICAT certificate'), D('natrax', 'NATRAX certificate'), D('iec', 'IEC certificate (importers)'), D('tin', 'TIN certificate'), D('factory-license', 'Factory licence'), D('brand-auth', 'Brand authorisation'), D('factory-images', 'Factory photos', false, true)];

/** Older listings used one brake / suspension / tyre field — still shown, folded into the front/rear pair when edited. */
export const LEGACY_SPEC_FIELDS = [['brakeType', 'Brake type (old)'], ['suspension', 'Suspension (old)'], ['tyreSize', 'Tyre size (old)']];

export const SPEC_FIELDS = [
  ['motorPower', 'Motor power', '1000W / 1200W'], ['motorCompany', 'Motor company (OEM)', 'e.g. MAC'], ['controller', 'Controller voltage', '48V / 60V / 72V'],
  ['controllerCurrent', 'Controller current', '35A'], ['batteryType', 'Battery type', 'Lead acid / LFP / NMC'], ['batteryVoltage', 'Battery voltage', '48V / 60V / 72V'],
  ['batteryCapacity', 'Battery capacity', '30Ah / 32Ah'], ['chargingTime', 'Charging time', 'Hours'], ['topSpeed', 'Top speed', 'km/h'], ['range', 'Range', 'km'],
  ['frontBrake', 'Front brake', 'Disc / Drum'], ['rearBrake', 'Rear brake', 'Disc / Drum'],
  ['frontSuspension', 'Front suspension', 'Telescopic / Hydraulic'], ['rearSuspension', 'Rear suspension', 'Dual shock / Mono shock'],
  ['frontTyre', 'Front tyre size', '10 inch / 90-90-12'], ['rearTyre', 'Rear tyre size', '10 inch / 90-90-12'], ['chassisWeight', 'Chassis weight', 'kg'],
  ['loadCapacity', 'Load capacity', 'kg'], ['bodyMaterial', 'Body material', 'ABS / PP, 2.9 mm'],
];

const WARRANTY_ROWS_2W = [
  'Without battery — no warranty', 'Without battery — 1-year warranty (motor, controller, wiring harness, chassis)',
  'Lead-acid 48V-32Ah (12V-32Ah × 4) + charger', 'Lead-acid 60V-32Ah (12V-32Ah × 5) + charger', 'Lead-acid 72V-32Ah (12V-32Ah × 6) + charger',
  'Lithium / LFP 48V-30Ah — 1-year warranty', 'Lithium / LFP 60V-30Ah — 1-year warranty', 'Lithium / LFP 72V-30Ah — 1-year warranty',
  'Lithium / LFP — 1+1-year warranty', 'Lithium / LFP — 1+2-year warranty',
];

const SPARE_GROUPS = {
  Motor: ['Hub Motor', 'Mid Drive Motor', 'Motor Cover', 'Motor Axle', 'Motor Bearing', 'Hall Sensor'],
  Controller: ['Controller', 'Controller Box', 'Controller Wiring', 'Programming Controller'],
  Battery: ['Lithium Ion Battery', 'LFP Battery', 'Lead Acid Battery', 'Tubular Battery', 'Battery Pack', 'Battery Cell', 'BMS', 'Battery Connector'],
  Charger: ['Lithium Charger', 'LFP Charger', 'Lead Acid Charger', 'Fast Charger'],
  Wiring: ['Wiring Harness', 'Main Wiring', 'Connector Set', 'Fuse Holder', 'Relay', 'MCB'],
  'Display Meter': ['LCD Meter', 'LED Meter', 'TFT Meter', 'Speedometer', 'Odometer'],
  Lighting: ['Head Light', 'Tail Light', 'Indicator Light', 'DRL Light', 'Number Plate Light', 'Reflector'],
  Brake: ['Disc Brake', 'Drum Brake', 'Brake Lever', 'Brake Pad', 'Brake Shoe', 'Brake Disc', 'Brake Cable'],
  Suspension: ['Front Fork', 'Front Shock Absorber', 'Rear Shock Absorber', 'Swing Arm'],
  Wheel: ['Alloy Wheel', 'Wheel Rim', 'Tyre', 'Tube', 'Wheel Bearing'],
  Handle: ['Handle Bar', 'Handle Grip', 'Accelerator', 'Left Switch', 'Right Switch', 'Rear View Mirror'],
  Chassis: ['Chassis Frame', 'Main Frame', 'Sub Frame', 'Battery Box'],
  'Plastic Body Parts': ['Front Apron', 'Front Mudguard', 'Rear Mudguard', 'Side Panel', 'Footboard', 'Leg Guard'],
  Seat: ['Seat Assembly', 'Seat Cover', 'Seat Lock', 'Back Rest', 'Seat Hinge', 'Seat Cushion', 'Seat Bracket'],
  Stand: ['Main Stand', 'Side Stand', 'Stand Spring'],
  'Lock Set': ['Ignition Lock', 'Seat Lock', 'Handle Lock', 'Lock Set'],
  'Electrical Parts': ['DC Converter', 'Horn', 'USB Charger', 'Reverse Switch', 'Side Stand Sensor', 'Brake Sensor'],
  'GPS & Smart Devices': ['GPS Tracker', 'Bluetooth Module', 'IoT Device', 'Anti Theft System'],
  'Fast Moving Parts': ['Nut Bolt', 'Washer', 'Bush', 'Rubber Parts', 'Cable Tie', 'Clip Set', 'Connector Set'],
  Accessories: ['Mobile Holder', 'Back Carrier', 'Side Guard', 'Floor Mat', 'Helmet Lock', 'Decorative Accessories'],
};

const DIGITAL_SERVICES = {
  'Digital Marketing': ['Digital Marketing Agency', 'Social Media Marketing', 'Facebook Marketing', 'Instagram Marketing', 'LinkedIn Marketing', 'YouTube Marketing', 'Google Ads', 'Meta Ads', 'SEO Service', 'Lead Generation', 'WhatsApp Marketing', 'Bulk SMS Marketing', 'Email Marketing', 'Content Marketing', 'Online Reputation Management'],
  'Influencer Marketing': ['YouTube Influencer', 'Instagram Influencer', 'Facebook Influencer', 'LinkedIn Influencer', 'EV Influencer', 'Regional Influencer', 'Celebrity Influencer'],
  'Photography & Videography': ['Photographer', 'Videographer', 'Drone Videography', 'Product Photography', 'Product Videography', 'Corporate Shoot', 'Reel Creator', 'YouTube Video Creator', 'Short Video Creator'],
  'Canopy & Ground Activity': ['Canopy Activity', 'Road Show', 'Dealer Meet', 'Product Launch Event', 'Mall Promotion', 'Market Promotion', 'Sampling Activity', 'BTL Activity', 'Brand Activation', 'Society Promotion'],
  'Newspaper & Media': ['Newspaper Advertising', 'Classified Advertisement', 'Display Advertisement', 'Magazine Advertisement', 'Press Release', 'Media Coverage', 'News Publishing', 'PR Service'],
  'Hoarding & Outdoor': ['Hoarding Advertising', 'Billboard Advertising', 'Pole Kiosk Advertising', 'Bus Shelter Advertising', 'Metro Advertising', 'Wall Painting', 'Outdoor Branding', 'Traffic Booth Advertising'],
  'Printing Solutions': ['Visiting Card Printing', 'Pamphlet Printing', 'Leaflet Printing', 'Brochure Printing', 'Catalogue Printing', 'Sticker Printing', 'Flex Printing', 'Banner Printing', 'Sunboard Printing', 'Vinyl Printing', 'Acrylic Board', 'LED Sign Board', 'T-Shirt Printing', 'Corporate Printing'],
  'Website & Software': ['Website Design', 'Website Development', 'Mobile App Development', 'CRM Software', 'ERP Software', 'Custom Software', 'Domain Registration', 'Hosting Service'],
};

const GIFT_ITEMS = {
  'Gift Articles': ['Corporate Gifts', 'Promotional Gifts', 'Customized Gifts', 'Trophy & Awards', 'Medals', 'Diary', 'Calendar', 'Pen Set', 'Gift Set', 'Bag', 'Trolley Bag', 'Water Bottle', 'Coffee Mug', 'Key Chain', 'Helmet Branding', 'First Aid Kit', 'Tool Kit'],
  'Electronics Gadgets': ['Power Bank', 'Bluetooth Speaker', 'Earbuds', 'Smart Watch', 'USB Drive', 'Mobile Accessories', 'Computer Accessories', 'Wireless Charger', 'Promotional Gadgets', 'Smart Devices'],
  'Home Appliances': ['Mixer Grinder', 'Electric Kettle', 'Induction Cooktop', 'Iron', 'Fan', 'Air Cooler', 'Water Purifier', 'Kitchen Appliances', 'Small Home Appliances'],
  'EV Rider Accessories': ['Helmets', 'Mobile Holders', 'Seat Covers', 'Body Covers', 'Riding Gloves', 'Tool Kits'],
};

const LEGAL_SERVICES = { 'Legal Services': ['Civil Cases', 'Consumer Court Matters', 'Warrant Assistance', 'Legal Notice Service', 'Agreement Drafting', 'Business Registration', 'GST Service', 'Trademark Service', 'Copyright Service', 'Patent Service', 'Company Compliance', 'Contract Review', 'Litigation Support', 'Arbitration Service', 'Mediation Service', 'Online Consultation', 'Document Verification', 'ICAT Related Services', 'NATRAX Related Services', 'Other Legal Service'] };

const BANKING_SERVICES = {
  'Business Loan': ['EV Dealer Finance', 'EV OEM Finance'],
  '2-Wheeler & 3-Wheeler Finance': ['EV Scooter Finance', 'EV 2-Wheeler Loan', 'EV Three Wheeler Finance'],
  Insurance: ['EV Vehicle Insurance', 'EV Scooter Insurance', 'EV Three Wheeler Insurance', 'EV Battery Insurance', 'Extended Warranty', 'Other EV Insurance'],
};

const LOGISTICS_SERVICES = { Logistics: ['EV Vehicle Transporter', 'EV Scooter Transporter', 'EV Three Wheeler Transporter', 'EV Battery Transporter', 'EV Spare Parts Transporter', 'EV Courier Service', 'EV Parcel Service', 'EV Reverse Pickup Service', 'EV PAN India Logistics'] };

/**
 * kind: what step 4 asks for — vehicle | ckd | battery | parts | charger | services | logistics | dealer | gifts.
 * team: ask for MD / sales / service contacts; factory: ask for factory location.
 */
export const VENDOR_CATEGORIES = [
  { key: 'ev-2w', title: 'EV 2-Wheeler Brand', subtitle: 'Imported / Indian made scooters & bikes', icon: Bike, kind: 'vehicle', team: true, factory: true, origin: true,
    sub: ['Electric Scooty Low Speed', 'Electric Scooty High Speed', 'Electric Bike', 'Electric Cycle', 'Battery Manufacturing'], docs: VEHICLE_DOCS, pricing: WARRANTY_ROWS_2W },
  { key: 'ev-batteries', title: 'EV Batteries', subtitle: 'Lithium, LFP, lead-acid, cells', icon: BatteryCharging, kind: 'battery', team: true, factory: true,
    sub: ['LI Battery Fresh', 'LI Battery Refurbished', 'LFP Battery Fresh', 'LFP Battery Refurbished', 'Lead Acid Battery Manufacturing', 'LFP Cell', 'NMC Cell', 'Sodium Cell', 'NMC + LFP Cell', 'Tubular Batteries'],
    docs: [...BRAND_DOCS, ...KYC_DOCS, D('icat', 'ICAT / BIS test report'), D('iec', 'IEC certificate (importers)'), D('factory-images', 'Factory photos', false, true)] },
  { key: 'spare-parts', title: 'EV 2-Wheeler Spare Parts', subtitle: 'Imported & Indian brand parts', icon: Wrench, kind: 'parts', team: true, factory: true, origin: true,
    sub: ['Imported', 'Indian Brand'], docs: [...BRAND_DOCS, ...KYC_DOCS, D('iec', 'IEC certificate (importers)')] },
  { key: 'e-rickshaw', title: 'E-Rickshaw & L5', subtitle: 'Passenger, cargo & loader vehicles', icon: Truck, kind: 'vehicle', team: true, factory: true,
    sub: ['Passenger E Rickshaw', 'Cargo E Rickshaw', 'Loader E Rickshaw', 'Passenger Auto', 'Cargo Auto', 'L3 Passenger', 'L3 Cargo', 'L5 Passenger', 'L5 Cargo', 'Open Loader', 'Closed Loader', 'Food Cart', 'Utility Vehicle', 'Delivery Vehicle'],
    docs: VEHICLE_DOCS, pricing: ['Without battery — no warranty', 'Without battery — 1-year warranty (motor, controller, wiring harness, chassis)', 'Lead-acid 48V + charger', 'Lead-acid 60V + charger', 'Lithium / LFP — 1-year warranty', 'Lithium / LFP — 1+2-year warranty'] },
  { key: 'ckd-container', title: 'OEM Manufacturing & CKD', subtitle: 'CKD container EV scooters', icon: Container, kind: 'ckd', team: true, factory: true,
    sub: ['Electric Scooty Low Speed', 'Electric Scooty High Speed', 'Electric Bike', 'Battery Importing (Lead / LI / NMC)'], docs: VEHICLE_DOCS },
  { key: 'chargers-solar', title: 'EV Charger & Solar', subtitle: 'Chargers, charging stations, solar', icon: PlugZap, kind: 'charger', team: true, factory: true,
    sub: ['Lithium Charger', 'LFP Charger', 'Lead Acid Charger', 'Fast Charger', 'AC Charging Station', 'DC Fast Charging Station', 'Battery Swapping Station', 'Solar Charging Station', 'Solar Panels & Inverters'],
    docs: [...BRAND_DOCS, ...KYC_DOCS, D('bis', 'BIS / test certificate')] },
  { key: 'banking', title: 'Banking & Finance', subtitle: 'Banks, NBFCs, insurance, DSAs', icon: Banknote, kind: 'services', services: BANKING_SERVICES,
    registrationTypes: ['Bank', 'NBFC / Finance Company', 'Insurance Company', 'DSA / Loan Agent'],
    sub: ['EV Scooter Finance', 'EV Three Wheeler Finance', 'EV Dealer Finance', 'EV OEM Finance', 'EV Vehicle Insurance', 'EV Scooter Insurance', 'EV Three Wheeler Insurance', 'EV Battery Insurance', 'Extended Warranty'],
    docs: [D('logo', 'Company logo', true), D('license', 'Banking / RBI licence, RBI registration, IRDAI registration or bank/NBFC authorisation letter', true), D('gst', 'GST certificate'), D('pan', 'PAN card'), D('profile', 'Company profile'), D('office', 'Office photo')] },
  { key: 'logistics', title: 'Logistics & Transport', subtitle: 'Vehicle, battery & parcel transport', icon: Truck, kind: 'logistics', services: LOGISTICS_SERVICES,
    sub: LOGISTICS_SERVICES.Logistics,
    docs: [D('logo', 'Company logo', true), D('gst', 'GST certificate'), D('pan', 'PAN card'), D('registration', 'Company registration certificate'), D('transport-license', 'Transport licence', true), D('insurance', 'Insurance copy'), D('office', 'Office photo'), D('fleet', 'Fleet photos', false, true), D('profile', 'Company profile (PDF)')] },
  { key: 'digital-marketing', title: 'Digital Marketing', subtitle: 'Marketing, media, printing, software', icon: Megaphone, kind: 'services', services: DIGITAL_SERVICES,
    sub: ['Digital Marketing', 'Influencer Marketing', 'Photography and Videography', 'Canopy and Event Promotion', 'Newspaper Advertising', 'Outdoor Advertising', 'Printing Solutions', 'Corporate Gifts', 'Electronics Gadgets', 'Home Appliances', 'Website Development', 'Mobile App Development', 'Software Solutions', 'Branding and Promotion', 'Lead Generation Services', 'Social Media Marketing'],
    docs: [D('logo', 'Company logo'), D('pan', 'PAN card'), D('gst', 'GST certificate'), D('address-proof', 'Address proof', true), D('profile-photo', 'Profile photo')] },
  { key: 'legal', title: 'Legal Services', subtitle: 'Advocates & legal firms', icon: Scale, kind: 'services', services: LEGAL_SERVICES,
    sub: ['Legal Notice Service', 'Business Registration Service', 'Trademark Service', 'Copyright Service', 'Patent Service', 'Company Compliance Service', 'Contract Review Service', 'Online Legal Consultation', 'Document Verification Service', 'GST Related Service', 'ICAT Related Services', 'NATRAX Related Services'],
    docs: [D('logo', 'Firm logo'), D('pan', 'PAN card'), D('bar-council', 'Bar Council certificate', true), D('firm-registration', 'Firm registration certificate'), D('office', 'Office photo'), D('brochure', 'Brochure'), D('terms', 'Terms & conditions')] },
  { key: 'dealer-network', title: 'Dealer Network', subtitle: 'EV dealers & showrooms', icon: Handshake, kind: 'dealer',
    sub: ['EV Scooter', 'Electric Bike', 'E-Cycle', 'E-Rickshaw', 'Cargo Vehicle', 'Battery (NMC & LFP)', 'Charger', 'Spare Parts', 'Accessories'],
    docs: [D('gst', 'GST certificate'), D('pan', 'PAN card'), D('shop-license', 'Shop / trade licence'), D('showroom', 'Showroom photos', true, true)] },
  { key: 'accessories', title: 'Accessories & Gift Articles', subtitle: 'Rider accessories, gifts, gadgets', icon: Gift, kind: 'gifts', services: GIFT_ITEMS,
    sub: ['Corporate Gifts', 'Electronics Gadgets', 'Home Appliances', 'EV Rider Accessories'],
    docs: [D('logo', 'Company logo'), D('pan', 'PAN card'), D('gst', 'GST certificate'), D('address-proof', 'Address proof')] },
];
export const CATEGORY_BY_KEY = Object.fromEntries(VENDOR_CATEGORIES.map((c) => [c.key, c]));

/**
 * Several categories can be chosen. The form then asks for everything any of them needs: team and
 * factory sections if one of them has them, and the union of their documents (required if any
 * category requires it).
 */
export function combineCategories(keys = []) {
  const cats = keys.map((k) => CATEGORY_BY_KEY[k]).filter(Boolean);
  if (!cats.length) return null;
  const docs = new Map();
  for (const c of cats) for (const d of c.docs) {
    const prev = docs.get(d.key);
    docs.set(d.key, prev ? { ...prev, required: prev.required || d.required, multiple: prev.multiple || d.multiple, anyOf: prev.anyOf && d.anyOf ? prev.anyOf : undefined } : d);
  }
  // A group with a mandatory member is already covered by that document.
  const satisfiedGroups = new Set([...docs.values()].filter((d) => d.required && d.anyOf).map((d) => d.anyOf));
  return {
    keys: cats.map((c) => c.key),
    title: cats.map((c) => c.title).join(' + '),
    kind: cats[0].kind,
    services: cats.every((c) => ['services', 'logistics'].includes(c.kind)),
    team: cats.some((c) => c.team),
    factory: cats.some((c) => c.factory),
    origin: cats.some((c) => c.origin),
    registrationTypes: cats.find((c) => c.registrationTypes)?.registrationTypes,
    docs: [...docs.values()].map((d) => (d.required || satisfiedGroups.has(d.anyOf) ? { ...d, anyOf: undefined } : d)).sort((a, b) => Number(b.required || !!b.anyOf) - Number(a.required || !!a.anyOf)),
  };
}

/** What dealers see on the vendor's public page (keys match backend services/storefront.js). */
export const PROFILE_SECTIONS = [
  ['products', 'Products', 'Your product catalogue with prices', true],
  ['categories', 'Categories & what you offer', 'Business categories and the items you deal in', true],
  ['about', 'About / company profile', 'Company description', true],
  ['photos', 'Photos', 'Factory, showroom and product photos', true],
  ['videos', 'Videos', 'YouTube videos of your products or factory', true],
  ['phone', 'Call button (mobile number)', 'Dealers can call you directly', true],
  ['whatsapp', 'WhatsApp button', 'Dealers can message you on WhatsApp', true],
  ['email', 'Email address', 'Your business email', false],
  ['website', 'Website link', 'Your company website', true],
  ['address', 'Office address & map', 'Head office address and Google Maps link', true],
  ['established', 'Year established & team size', 'Business experience', true],
  ['gst', 'GST number', 'Show your GSTIN (the Verified badge shows either way)', false],
  ['factory', 'Factory & production capacity', 'Factory / warehouse location and capacity', true],
  ['serviceArea', 'Service area', 'Cities / states you serve', true],
  ['team', 'Team contacts', 'MD, sales and service contacts', false],
  ['brands', 'Brands', 'EV brands you make or sell', true],
];
export const DEFAULT_PROFILE_DISPLAY = Object.fromEntries(PROFILE_SECTIONS.map(([k, , , d]) => [k, d]));
export { SPARE_GROUPS };

export const BATTERY_ROWS = [
  'LI battery 48V-30Ah', 'LI battery 60V-30Ah', 'LI battery 72V-30Ah', 'LFP battery 48V-30Ah', 'LFP battery 60V-30Ah', 'LFP battery 72V-30Ah',
  'Lead-acid 12V-32Ah', 'LFP cell 3.2V 15000mAh', 'NMC cell 3.6V 2600mAh', 'Sodium cell 3.2V 15000mAh', 'NMC + LFP cell 3.2V 15000mAh',
];

export const LOGISTICS_RATES = [
  ['EV two-wheeler carrier — 12 vehicles', 'Up & down per km'], ['EV two-wheeler carrier — 24 vehicles', 'Up & down per km'], ['EV two-wheeler carrier — 32 vehicles', 'Up & down per km'], ['EV two-wheeler carrier — 40 vehicles', 'One side per km'],
  ['EV three-wheeler carrier — 6 vehicles', 'Up & down per km'], ['EV three-wheeler carrier — 12 vehicles', 'Up & down per km'], ['EV three-wheeler carrier — 18 vehicles', 'Up & down per km'],
  ['Local courier', 'Per kg'], ['State courier', 'Per kg'], ['PAN India courier', 'Per kg'], ['Express courier', 'Per kg'], ['Local parcel', 'Per kg'], ['PAN India parcel', 'Per kg'],
];

export const PICKUP_OPTIONS = ['PAN India', 'State wise', 'Not available'];
export const TRIAL_DAYS = 15;

/** Step 5 — membership benefits (client sheet). */
export const VENDOR_BENEFITS = [
  ['Leads', '10 dealer leads / month'], ['Free leads', '5 per month'], ['Paid leads', '₹25 per lead'],
  ['Product promotion', '2 posts on the website'], ['WhatsApp bulk messages', '50 messages to selected states, with images & videos'], ['Poster design', '5 posters'],
  ['Social media influencer support', 'Available at additional price'],
  ['Gift article manufacturer leads', 'Helmet, electronics, printing, smart gadget, bags & trolley, first-aid & tool kit — 5 lead searches each'],
  ['Transporter & logistics', '2 transporter leads + parcel pickup PAN India at the lowest per-kg price'],
  ['Legal services', '1 online advocate consultation'], ['Banking services', 'OEM finance, dealer finance, end-user finance & insurance — 2 partners each'],
];

export const PLATFORM_BENEFITS = ['PAN India dealer network', 'B2B & B2C marketplace', 'Distributor & supplier network', 'CKD container booking', 'Import documentation & custom clearance support', 'Logistics & transportation', 'Dealer, order & inventory management', 'Warranty & service management', 'Digital marketing & SEO support', 'Finance & insurance partners', 'CRM dashboard, reports & analytics'];


// ---------------------------------------------------------------- vehicle listing form (client sheets, Nov 2026)
// Every option list is a suggestion: sellers can pick one or type their own value (manual entry).
const hours = Array.from({ length: 24 }, (_, i) => `${i + 1} ${i ? 'hours' : 'hour'}`);
export const VEHICLE_OPTIONS = {
  vehicleType: ['Low speed scooter', 'High speed scooter', 'EV bike (motorcycle)', 'Electric cycle'],
  motorPower: ['250W', '350W', '500W', '800W', '1000W', '1200W', '1500W', '2000W', '2500W', '3000W', '4000W', '5000W'],
  motorCompany: ['MAC', 'Golden Motor', 'Bosch', 'QS Motor', 'Hub motor — Indian', 'Hub motor — imported', 'BLDC — Indian', 'BLDC — imported'],
  controller: ['48V', '60V', '72V', '84V', '96V'],
  controllerCurrent: ['18A', '24A', '30A', '35A', '40A', '45A', '50A', '60A', '80A'],
  frontBrake: ['Disc', 'Drum', 'Hydraulic disc', 'Combi brake (CBS)'],
  rearBrake: ['Disc', 'Drum', 'Hydraulic disc', 'Combi brake (CBS)', 'Regenerative + drum'],
  frontSuspension: ['Telescopic', 'Hydraulic telescopic', 'Upside-down (USD) fork', 'Leaf spring', 'Coil spring'],
  rearSuspension: ['Dual shock', 'Mono shock', 'Hydraulic dual shock', 'Leaf spring', 'Coil spring'],
  tyre2w: ['10 inch', '12 inch', '14 inch', '3.00-10', '3.50-10', '90/90-12', '90/100-10', '100/90-12', '110/70-12'],
  tyre3w: ['3.75-12', '3.00-12', '4.00-12', '4.50-12', '4.50-10'],
  bodyMaterial: ['ABS', 'ABS + PP', 'PP', 'ABS + PP, 2.9 mm', 'Metal (MS sheet)', 'Fibre (FRP)', 'Aluminium'],
  batteryType: ['Lithium', 'Lead acid', 'NMC', 'LFP'],
  batteryCondition: ['Fresh cell', 'Refurbished'],
  batteryChemistry: ['LFP', 'NMC', 'Lithium-ion', 'Sodium-ion', 'Lead acid'],
  chargingTime: hours,
  // E-rickshaw & L5: passenger and cargo models have separate options.
  vehicleCategory: ['E-Rickshaw', 'E-Loader', 'E-Cart', 'E-Auto (L5M)', 'L5 Passenger', 'L5 Cargo (L5N)', 'L3 Passenger', 'L3 Cargo'],
  modelType: ['Passenger', 'Cargo'],
  usageType: ['Passenger', 'Cargo', 'Passenger + cargo', 'Commercial', 'Personal'],
  roofType: ['With roof', 'Open', 'Soft top (canopy)', 'Hard top'],
};
export const PASSENGER_OPTIONS = {
  bodyType: ['Standard', 'Deluxe', 'Premium', 'Super deluxe', 'Mini rickshaw', 'School van', 'Tourist / golf cart'],
  seats: ['2', '3', '4', '5', '6', '7', '8'],
  seatingCapacity: ['D+3', 'D+4', 'D+5', 'D+6'],
};
export const CARGO_OPTIONS = {
  bodyType: ['Open loader', 'Closed (box) loader', 'Container body', 'Tipper', 'Garbage / waste collection', 'Refrigerated', 'Food cart', 'Delivery van'],
  seats: ['Driver only', 'D+1', 'D+2'],
  seatingCapacity: ['Driver only', 'D+1', 'D+2'],
};
/** The two "without battery" price rows — the seller picks one and enters the vehicle price. */
export const WARRANTY_CHOICES = ['Without battery — no warranty', 'Without battery — 1-year warranty (motor, controller, wiring harness, chassis)'];
export const BATTERY_PRICE_LABEL = 'Vehicle with battery';
export const CKD_OPTIONS = {
  modelType: ['Single model', 'Mix model'],
  containerType: ['20 feet', '40 feet', '40 feet HC'],
  motor: VEHICLE_OPTIONS.motorPower,
  motorBrand: ['MAC EV', 'Golden Motor', 'Hub motor — Indian', 'Hub motor — imported', 'Other'],
  controller: VEHICLE_OPTIONS.controller,
  controllerCurrent: VEHICLE_OPTIONS.controllerCurrent,
  bodyMaterial: VEHICLE_OPTIONS.bodyMaterial,
};
