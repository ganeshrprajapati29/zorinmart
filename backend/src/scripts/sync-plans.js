// Publishes the membership plans (and the footer "Become a Vendor" link) from src/seeds/data/content.js (upsert by slug) and retires older plans.
//   node src/scripts/sync-plans.js
import { connectDB, disconnectDB } from '../config/db.js';
import { Plan, Setting } from '../models/Content.js';
import { PLANS } from '../seeds/data/content.js';

await connectDB();
for (const p of PLANS) {
  await Plan.updateOne({ slug: p.slug }, { $set: { audience: 'seller', isActive: true, ...p } }, { upsert: true });
  console.log(`plan ${p.slug} published`);
}
const retired = await Plan.updateMany({ audience: 'seller', slug: { $nin: PLANS.map((p) => p.slug) }, isActive: true }, { $set: { isActive: false } });
console.log(`retired ${retired.modifiedCount} older plan(s)`);
const site = await Setting.findOne({ key: 'site' }).lean();
const sellers = site?.value?.footerLinks?.sellers;
if (Array.isArray(sellers) && !sellers.some((l) => l.href === '/become-a-vendor')) {
  await Setting.updateOne({ key: 'site' }, { $set: { 'value.footerLinks.sellers': [{ label: 'Become a Vendor', href: '/become-a-vendor' }, ...sellers] } });
  console.log('footer link added');
}
await disconnectDB();
