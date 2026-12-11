import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { Category } from '../models/Category.js';
import { Region } from '../models/Content.js';
import { User } from '../models/User.js';
import { CATEGORIES, REGIONS } from '../seeds/data/taxonomy.js';
import '../app.js';

// Insert missing taxonomy only. Existing records and real catalogue are preserved.
export async function initializeTaxonomy() {
  for (const { children, ...category } of CATEGORIES) {
    const parent = await Category.findOneAndUpdate(
      { slug: category.slug, parentId: null },
      { $setOnInsert: { ...category, level: 0, image: `/images/categories/${category.slug}.svg` } },
      { upsert: true, returnDocument: 'after', timestamps: false },
    );
    for (const [index, [name, slug]] of children.entries()) {
      await Category.updateOne({ slug, parentId: parent._id }, { $setOnInsert: { name, slug, parentId: parent._id, level: 1, sortOrder: index + 1 } }, { upsert: true, timestamps: false });
    }
  }
  for (const [index, [name, slug, tagline]] of REGIONS.entries()) {
    await Region.updateOne({ slug }, { $setOnInsert: { name, slug, tagline, image: `/images/regions/${slug}.svg`, sortOrder: index } }, { upsert: true, timestamps: false });
  }
}

async function main() {
  const createAdmin = process.argv.includes('--admin');
  if (createAdmin && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.SEED_ADMIN_EMAIL) || env.SEED_ADMIN_PASSWORD.length < 12)) {
    throw new Error('Set SEED_ADMIN_EMAIL and a unique SEED_ADMIN_PASSWORD of at least 12 characters');
  }
  await connectDB();
  // createIndexes adds declared indexes without dropping existing indexes.
  await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));
  await initializeTaxonomy();
  // Legacy admin accounts (marketplace roles admin/superadmin) get an explicit staff role.
  await User.updateMany({ roles: 'superadmin', 'staff.roleKey': { $exists: false } }, { $set: { 'staff.roleKey': 'super_admin', 'staff.status': 'active' } });
  await User.updateMany({ roles: 'admin', 'staff.roleKey': { $exists: false } }, { $set: { 'staff.roleKey': 'operations_admin', 'staff.status': 'active' } });
  if (createAdmin) {
    const email = env.SEED_ADMIN_EMAIL.toLowerCase().trim();
    if (await User.exists({ email })) throw new Error('Admin email already exists; no account or roles were changed');
    // Console access is an explicit staff grant; two-factor setup is forced on first sign-in at /admin/login.
    await User.create({ name: 'Administrator', email, roles: ['buyer'], passwordHash: await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12), staff: { roleKey: 'super_admin', status: 'active' } });
  }
  console.log('Database indexes and missing taxonomy initialized. Existing content preserved.');
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/scripts/bootstrap.js')) {
  main().catch(() => {
    console.error('Bootstrap failed. Check database access and admin inputs; no existing account is overwritten.');
    process.exitCode = 1;
  }).finally(disconnectDB);
}
