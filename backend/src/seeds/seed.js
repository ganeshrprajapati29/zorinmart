// Seeds taxonomy, CMS content and clearly-labelled DEMO catalogue data.
// Usage: npm run seed            (refuses to run when NODE_ENV=production)
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { SellerProfile } from '../models/SellerProfile.js';
import { Brand } from '../models/Brand.js';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { Banner } from '../models/Banner.js';
import { CmsPage, Faq, Plan, Region, Setting } from '../models/Content.js';
import { slugify } from '../utils/http.js';
import { CATEGORIES, REGIONS, INDIA_STATE_NAME } from './data/taxonomy.js';
import { SELLERS, BRANDS, PRODUCTS, spec } from './data/demo.js';
import { HOME, SITE, BANNERS, PLANS, FAQS, CMS_PAGES } from './data/content.js';

if (env.isProd && !process.argv.includes('--force')) {
  console.error('Refusing to seed in production without --force.');
  process.exit(1);
}

async function seedTaxonomy() {
  await Category.deleteMany({});
  const map = {};
  for (const c of CATEGORIES) {
    const parent = await Category.create({
      name: c.name, slug: c.slug, icon: c.icon, sortOrder: c.sortOrder, description: c.description,
      attributes: c.attributes || [], image: `/images/categories/${c.slug}.svg`, showcase: true, level: 0,
      seo: { title: `${c.name} Manufacturers & Suppliers in India`, description: c.description },
    });
    map[c.slug] = { id: parent._id, children: {} };
    let i = 0;
    for (const [name, slug] of c.children) {
      const child = await Category.create({ name, slug, parentId: parent._id, level: 1, sortOrder: ++i });
      map[c.slug].children[slug] = child._id;
    }
  }
  await Region.deleteMany({});
  await Region.insertMany(REGIONS.map(([name, slug, tagline], i) => ({ name, slug, tagline, image: `/images/regions/${slug}.svg`, sortOrder: i })));
  return map;
}

async function seedDemoCatalogue(catMap) {
  const demoUsers = await User.find({ isDemo: true }).select('_id');
  await Promise.all([
    Product.deleteMany({ isDemo: true }),
    Brand.deleteMany({ isDemo: true }),
    SellerProfile.deleteMany({ isDemo: true }),
    User.deleteMany({ _id: { $in: demoUsers.map((u) => u._id) } }),
  ]);

  const sellers = {};
  for (const s of SELLERS) {
    // Demo seller accounts have no password and cannot sign in.
    const user = await User.create({ name: s.publicName, email: `${s.key}@demo.zorinmart.invalid`, roles: ['seller'], isDemo: true });
    sellers[s.key] = await SellerProfile.create({
      userId: user._id, legalName: s.publicName, publicName: s.publicName, slug: slugify(s.publicName.replace('(Demo)', 'demo')),
      businessType: s.businessType, about: s.about, city: s.city, state: INDIA_STATE_NAME[s.stateSlug], stateSlug: s.stateSlug,
      yearEstablished: s.year, employeeRange: s.employees, responseRate: s.response,
      categoryIds: s.cats.map((c) => catMap[c].id), verificationStatus: 'unsubmitted', isDemo: true,
    });
  }

  const brands = {};
  for (const b of BRANDS) {
    const seller = sellers[b.seller];
    brands[b.name] = await Brand.create({
      name: b.name, slug: slugify(b.name), sellerId: seller._id, accent: b.accent, segments: b.segments, isFeatured: !!b.featured, isDemo: true,
      description: `${b.name} is a fictional demo brand by ${seller.publicName}, used to preview the brand directory.`,
    });
    seller.brandIds.push(brands[b.name]._id);
    await seller.save();
  }

  const docs = PRODUCTS.map(([title, cat, sub, sellerKey, image, price, mrp, stock, specs, brand, featured, tags], i) => {
    const seller = sellers[sellerKey];
    return {
      sellerId: seller._id, categoryId: catMap[cat].id, subcategoryId: catMap[cat].children[sub], brandId: brand ? brands[brand]._id : undefined,
      title, slug: `${slugify(title)}-${(i + 1).toString(36)}`,
      shortDescription: `${title} — demo listing sold by ${seller.publicName}. Fast delivery across India.`,
      description: `This is a demonstration product used to preview ZorinMart. Specifications are illustrative only.\n\n${title} is supplied by ${seller.publicName} from ${seller.city}, ${seller.state}. Contact the supplier for dealer pricing, delivery timelines and documentation.`,
      specifications: spec(specs), images: [{ url: `/images/products/${image}.svg`, alt: title }],
      priceMinor: price == null ? undefined : price * 100, mrpMinor: mrp ? mrp * 100 : undefined, stockQty: stock ?? undefined, priceUnit: 'Piece', moq: 1, moqUnit: 'Piece',
      location: { city: seller.city, state: seller.state, stateSlug: seller.stateSlug },
      tags: tags || [], status: 'published', isFeatured: !!featured, views: Math.floor(((i * 37) % 400) + 20), isDemo: true,
      createdAt: new Date(Date.now() - i * 3600_000 * 7),
    };
  });
  await Product.insertMany(docs);
  return { sellers: SELLERS.length, brands: BRANDS.length, products: docs.length };
}

async function seedContent() {
  await Promise.all([Banner.deleteMany({}), Plan.deleteMany({}), Faq.deleteMany({}), CmsPage.deleteMany({})]);
  await Banner.insertMany(BANNERS);
  await Plan.insertMany(PLANS);
  await Faq.insertMany(FAQS.map((f, i) => ({ ...f, sortOrder: i })));
  await CmsPage.insertMany(CMS_PAGES);
  await Setting.updateOne({ key: 'home' }, { $set: { value: HOME } }, { upsert: true });
  await Setting.updateOne({ key: 'site' }, { $set: { value: SITE } }, { upsert: true });
}

async function main() {
  await connectDB();
  const catMap = await seedTaxonomy();
  // Fictional sample sellers/products are for local development only and never load in production.
  const withSample = process.argv.includes('--sample') && !env.isProd;
  const counts = withSample ? await seedDemoCatalogue(catMap) : { sellers: 0, brands: 0, products: 0 };
  await seedContent();
  await Promise.all([Product.syncIndexes(), Category.syncIndexes(), SellerProfile.syncIndexes(), User.syncIndexes()]);
  console.log(`Seeded ${CATEGORIES.length} categories, ${REGIONS.length} regions, ${counts.sellers} sample sellers, ${counts.products} sample products, banners, plans, FAQs and CMS pages.`);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
