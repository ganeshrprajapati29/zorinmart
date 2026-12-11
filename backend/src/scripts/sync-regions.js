/**
 * Makes sure every Indian state / UT is a region with a photo.
 *   node src/scripts/sync-regions.js           (dry run)
 *   node src/scripts/sync-regions.js --apply
 * Photos live in /uploads/regions/<slug>.jpg (copied from infra/region-photos). A photo an admin set
 * by hand (anything not a built-in /images/regions/*.svg) is never replaced. Existing names / taglines are kept.
 */
import { readFileSync } from 'node:fs';
import { connectDB, disconnectDB } from '../config/db.js';
import { Region } from '../models/Content.js';

const photos = JSON.parse(readFileSync(new URL('../data/region-photos.json', import.meta.url), 'utf8'));
const TAGLINES = {
  'andaman-and-nicobar-islands': 'Island logistics & tourism fleets', 'andhra-pradesh': 'Coastal EV manufacturing corridor', 'arunachal-pradesh': 'Hill-state mobility demand',
  assam: 'North-East distribution hub', chhattisgarh: 'Industrial & mining fleets', goa: 'Tourism rentals going electric', 'himachal-pradesh': 'Hill e-mobility & Baddi industry',
  jharkhand: 'Steel belt cargo demand', manipur: 'Emerging EV dealer market', meghalaya: 'North-East hill mobility', mizoram: 'Emerging EV dealer market', nagaland: 'Emerging EV dealer market',
  odisha: 'Eastern coast e-rickshaw demand', sikkim: 'Clean-mobility hill state', tripura: 'North-East e-rickshaw demand', uttarakhand: 'Pilgrim & hill transport',
  chandigarh: 'Tricity dealer network', 'dadra-and-nagar-haveli-and-daman-and-diu': 'Industrial estates & ports', 'jammu-and-kashmir': 'Valley & plains mobility', ladakh: 'High-altitude clean mobility',
  lakshadweep: 'Island micro-mobility', puducherry: 'Coastal city e-mobility',
};
const apply = process.argv.includes('--apply');
await connectDB();
let created = 0; let updated = 0;
for (const [i, p] of photos.entries()) {
  const image = `/uploads/regions/${p.slug}.jpg`;
  const existing = await Region.findOne({ slug: p.slug }).lean();
  if (!existing) {
    created++;
    console.log('create', p.slug);
    if (apply) await Region.create({ name: p.state, slug: p.slug, image, imageCredit: p.credit, imageCreditUrl: p.creditUrl, tagline: TAGLINES[p.slug] || '', sortOrder: i, isActive: true });
    continue;
  }
  const builtIn = !existing.image || existing.image.startsWith('/images/regions/');
  const set = { isActive: true, sortOrder: i };
  if (builtIn) Object.assign(set, { image, imageCredit: p.credit, imageCreditUrl: p.creditUrl });
  updated++;
  console.log('update', p.slug, builtIn ? '(photo)' : '(keeps custom photo)');
  if (apply) await Region.updateOne({ _id: existing._id }, { $set: set });
}
console.log(`${apply ? 'applied' : 'dry run'}: ${created} new, ${updated} updated, ${photos.length} states/UTs`);
await disconnectDB();
