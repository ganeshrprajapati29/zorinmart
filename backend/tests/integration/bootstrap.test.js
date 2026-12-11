import { beforeAll, afterAll, expect, it } from 'vitest';
import { setupDb, teardownDb } from './helpers.js';
import { initializeTaxonomy } from '../../src/scripts/bootstrap.js';
import { Category } from '../../src/models/Category.js';
import { Region } from '../../src/models/Content.js';

beforeAll(setupDb);
afterAll(teardownDb);
it('initializes taxonomy repeatedly without duplicates or overwriting edits', async () => {
  await initializeTaxonomy();
  const count = await Category.countDocuments();
  const regions = await Region.countDocuments();
  expect(count).toBeGreaterThan(0);
  expect(regions).toBeGreaterThan(0);
  const category = await Category.findOne({ level: 0 });
  await Category.updateOne({ _id: category._id }, { $set: { name: 'Reviewed production name' } });
  await initializeTaxonomy();
  expect(await Category.countDocuments()).toBe(count);
  expect(await Region.countDocuments()).toBe(regions);
  expect((await Category.findById(category._id)).name).toBe('Reviewed production name');
});
