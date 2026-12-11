// Publishes the current legal pages (privacy, terms, refund, shipping, about) to the database.
// Pages an admin has already rewritten are left alone unless --force is passed; the support email is
// filled in only when the site settings have none.
//   node src/scripts/sync-legal-pages.js [--force]
import { connectDB, disconnectDB } from '../config/db.js';
import { CmsPage, Setting } from '../models/Content.js';
import { CMS_PAGES, LEGAL_CONTACT } from '../seeds/data/content.js';

const force = process.argv.includes('--force');
// Matches only the placeholder text shipped with the first release.
const isAutoDraft = (page) => !page || /^(Draft|An EV business growth platform for India.$)/.test(page.summary || '');

await connectDB();
for (const page of CMS_PAGES) {
  const current = await CmsPage.findOne({ slug: page.slug }).lean();
  if (!force && !isAutoDraft(current)) {
    console.log(`skip ${page.slug} (edited by an admin; use --force to overwrite)`);
    continue;
  }
  await CmsPage.updateOne({ slug: page.slug }, { $set: page }, { upsert: true });
  console.log(`updated ${page.slug}`);
}
const site = await Setting.findOne({ key: 'site' }).lean();
if (site && !site.value?.contact?.email) {
  await Setting.updateOne({ key: 'site' }, { $set: { 'value.contact.email': LEGAL_CONTACT.email } });
  console.log(`site contact email set to ${LEGAL_CONTACT.email}`);
}
await disconnectDB();
