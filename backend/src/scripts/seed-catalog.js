// Starter catalogue: fictional supplier businesses + ~560 product listings with openly licensed photos.
//   node src/scripts/seed-catalog.js            replace the starter catalogue (idempotent)
//   node src/scripts/seed-catalog.js --remove   delete it entirely (real sellers and enquiries untouched)
// Photos: src/seeds/data/catalog-photos.json maps subcategory slug -> [{ url, credit, creditUrl }].
import { readFileSync } from 'node:fs';
import { connectDB, disconnectDB } from '../config/db.js';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { SellerProfile } from '../models/SellerProfile.js';
import { User } from '../models/User.js';
import { slugify } from '../utils/http.js';
import { INDIA_STATE_NAME } from '../seeds/data/taxonomy.js';
import { CATALOG_SELLERS, TEMPLATES, sellerAbout } from '../seeds/data/catalog.js';

const PHOTOS = JSON.parse(readFileSync(new URL('../seeds/data/catalog-photos.json', import.meta.url), 'utf8'));

// Specialist suppliers get "their" subcategories; everything else is shared within the category.
const SPECIALISTS = {
  'refrigerated-cargo': ['Sagar Cold Chain EV'],
  'waste-collection-vehicles': ['Gomti Waste-Tech Vehicles', 'Vindhya EV Industries'],
  'tyres-wheels': ['Prakash Tyres & Wheels', 'Kohinoor Auto Parts'],
  'lights-electricals': ['Ujjwal Lighting & Electricals', 'Tirupati EV Spares'],
  bms: ['Kesari BMS Electronics'],
  'motor-controllers': ['Trident Motor Controls', 'Kesari BMS Electronics'],
  'bldc-hub-motors': ['Apex Hub Motors', 'Vardhman EV Components', 'Kaveri Auto Electricals'],
  'connectors-cables': ['Neelkanth Charging Cables'],
  'battery-swapping-stations': ['Shakti Swap Energy'],
  'lead-acid-batteries': ['Mahalaxmi Battery House', 'Malwa Battery Solutions'],
  helmets: ['Ambika Helmets & Gear', 'Sanjivani Rider Gear'],
  'contract-manufacturing': ['Arjun Contract Manufacturing'],
  'chassis-frames': ['Sahyadri Chassis Works'],
  'ckd-scooter-kits': ['Deccan CKD Imports', 'Aarav Green Mobility'],
  'skd-kits': ['Deccan CKD Imports'],
  'e-carts': ['Aadhya Electric Carts'],
};

// Deterministic PRNG so re-runs produce the same catalogue.
let seed = 20261021;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a, b) => a + (b - a) * rand();
const roundPrice = (p) => (p >= 10000 ? Math.round(p / 500) * 500 : p >= 1000 ? Math.round(p / 50) * 50 : Math.round(p / 5) * 5);
const inr = (n) => n.toLocaleString('en-IN');

function combos(t) {
  let out = [{}];
  for (const [k, vals] of Object.entries(t.v)) out = out.flatMap((c) => vals.map((v) => ({ ...c, [k]: v })));
  return out.filter((c) => !t.skip || !t.skip(c));
}

async function removeCatalog() {
  const sellers = await SellerProfile.find({ isDemo: true }).select('_id userId').lean();
  const [p, s, u] = await Promise.all([
    Product.deleteMany({ $or: [{ isDemo: true }, { sellerId: { $in: sellers.map((x) => x._id) } }] }),
    SellerProfile.deleteMany({ isDemo: true }),
    User.deleteMany({ isDemo: true }),
  ]);
  return { products: p.deletedCount, sellers: s.deletedCount, users: u.deletedCount };
}

async function seedCatalog() {
  const cats = await Category.find({}).select('_id slug parentId').lean();
  const bySlug = Object.fromEntries(cats.map((c) => [c.slug, c]));
  const parentOf = (sub) => cats.find((c) => String(c._id) === String(bySlug[sub]?.parentId));

  // Sellers
  const sellers = [];
  for (const [i, [name, city, stateSlug, type, catSlugs, year, employees]] of CATALOG_SELLERS.entries()) {
    const slug = slugify(name);
    const user = await User.create({ name, email: `${slug}@catalog.zorinmart.invalid`, roles: ['seller'], isDemo: true });
    sellers.push(await SellerProfile.create({
      userId: user._id, legalName: name, publicName: name, slug, businessType: type,
      about: sellerAbout(name, city, type, catSlugs), city, state: INDIA_STATE_NAME[stateSlug], stateSlug,
      yearEstablished: year, employeeRange: employees, responseRate: Math.round(between(74, 98)),
      categoryIds: catSlugs.map((c) => bySlug[c]._id), verificationStatus: 'unsubmitted', isDemo: true,
      createdAt: new Date(Date.now() - (200 - i * 3) * 86_400_000),
    }));
  }
  const byName = Object.fromEntries(sellers.map((s) => [s.publicName, s]));
  const catSellers = (catSlug) => sellers.filter((s) => s.categoryIds.some((id) => String(id) === String(bySlug[catSlug]._id)));

  // Products
  const docs = [];
  let n = 0;
  for (const [sub, templates] of Object.entries(TEMPLATES)) {
    const subCat = bySlug[sub];
    const cat = parentOf(sub);
    if (!subCat || !cat) throw new Error(`Unknown subcategory ${sub}`);
    const photos = PHOTOS[sub] || [];
    if (!photos.length) throw new Error(`No photos for ${sub}`);
    const pool = SPECIALISTS[sub]?.map((nm) => byName[nm]) || catSellers(cat.slug);
    let k = 0;
    for (const t of templates) {
      for (const v of combos(t)) {
        const seller = pool[k % pool.length];
        const title = t.title(v);
        const range = t.price(v);
        const priceRupees = range ? roundPrice(between(range[0], range[1])) : null;
        const specs = t.specs(v).map(([label, value]) => ({ label, value: String(value) }));
        // 2–3 photos per listing, rotating through the subcategory's pool.
        const count = Math.min(photos.length, 2 + (k % 2));
        const images = Array.from({ length: count }, (_, j) => photos[(k * 2 + j) % photos.length]).map((p) => ({ url: p.url, alt: title, credit: p.credit, creditUrl: p.creditUrl }));
        const highlights = specs.slice(0, 4).map((s) => `${s.label}: ${s.value}`).join(' · ');
        docs.push({
          sellerId: seller._id, categoryId: cat._id, subcategoryId: subCat._id,
          title, slug: `${slugify(title)}-${(n + 1).toString(36)}`,
          shortDescription: `${highlights}. MOQ ${t.moq} ${t.unit.toLowerCase()}${t.moq > 1 ? 's' : ''}. Supplied by ${seller.publicName}, ${seller.city}.`.slice(0, 300),
          description: [
            `${title} from ${seller.publicName}, ${seller.city} (${seller.state}).`,
            `Key specifications: ${specs.map((s) => `${s.label} — ${s.value}`).join('; ')}.`,
            priceRupees ? `Indicative price ₹${inr(priceRupees)} per ${t.unit.toLowerCase()} (ex-works, GST extra). Final pricing depends on quantity, configuration and delivery location.` : 'Pricing is quoted per project after understanding volumes, specifications and timelines.',
            `Minimum order: ${t.moq} ${t.unit.toLowerCase()}${t.moq > 1 ? 's' : ''}. Dealer and bulk enquiries welcome — send an enquiry with your quantity and city to get a quotation.`,
          ].join('\n\n'),
          specifications: specs, images, representativeImages: true,
          priceMinor: priceRupees ? priceRupees * 100 : undefined, priceUnit: t.unit, moq: t.moq, moqUnit: t.unit,
          location: { city: seller.city, state: seller.state, stateSlug: seller.stateSlug },
          tags: t.tags, status: 'published', isFeatured: rand() < 0.08, views: Math.round(between(15, 950)), isDemo: true,
          createdAt: new Date(Date.now() - Math.round(between(1, 150)) * 86_400_000),
        });
        k++;
        n++;
      }
    }
  }
  await Product.insertMany(docs);
  return { sellers: sellers.length, products: docs.length };
}

await connectDB();
const removed = await removeCatalog();
console.log('removed previous starter catalogue:', JSON.stringify(removed));
if (!process.argv.includes('--remove')) console.log('seeded:', JSON.stringify(await seedCatalog()));
await disconnectDB();
