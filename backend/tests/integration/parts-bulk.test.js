import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';
import { api, setupDb, teardownDb } from './helpers.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/models/User.js';
import { SellerProfile } from '../../src/models/SellerProfile.js';
import { Category } from '../../src/models/Category.js';
import { Product } from '../../src/models/Product.js';

let token; let parts; let body;
const tokenFor = (u) => ({ authorization: `Bearer ${jwt.sign({ sub: String(u._id), roles: u.roles }, env.JWT_ACCESS_SECRET, { issuer: 'zorinmart', expiresIn: '1h' })}` });
beforeAll(async () => {
  await setupDb();
  const user = await User.create({ name: 'Parts Seller', email: 'parts-seller@t.invalid', roles: ['buyer', 'seller'] });
  await SellerProfile.create({ userId: user._id, legalName: 'XW Parts', publicName: 'XW Parts', slug: 'xw-parts', city: 'Delhi', state: 'Delhi', stateSlug: 'delhi' });
  token = tokenFor(user);
});
afterAll(teardownDb);
beforeEach(async () => {
  await Promise.all([Product.deleteMany({}), Category.deleteMany({})]);
  parts = await Category.create({ name: 'Electric Two-Wheeler Spare Parts', slug: 'ev-spare-parts', level: 0 });
  body = await Category.create({ name: 'Body Parts', slug: 'body-parts', level: 1, parentId: parts._id });
});

/** The client's price-list layout: title rows, header, a section row and parts with pictures. */
async function priceList({ withPictures = true } = {}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('List');
  ws.addRow(['XWLS ELECTRIC PVT.LTD.']);
  ws.addRow(['E SCOOTY SPARE PARTS PRICE LIST AUGUST 2022']);
  ws.addRow(['Painting Parts', 'Picture', 'English description', 'Total Price', 'GST', 'Selling Price']); // row 3
  ws.addRow([1, '', 'Instrument Cluster Cover-Pain', 719, 201, 920]); // row 4
  ws.addRow([2, '', 'Front Panel', 966, 270, '']); // row 5 — selling price calculated
  ws.addRow(['black parts', '', '', 0, 0, 0]); // row 6 — section, skipped
  ws.addRow([3, '', 'Belt', 3, 1, 4]); // row 7 — short name
  ws.addRow([4, '', 'Mystery part', '', '', '']); // row 8 — no price
  if (withPictures) {
    const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#c00' } }).png().toBuffer();
    const id = wb.addImage({ buffer: png, extension: 'png' });
    for (const row of [3, 4, 6]) ws.addImage(id, { tl: { col: 1, row }, ext: { width: 40, height: 40 } }); // 0-based rows → Excel rows 4, 5, 7
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const send = (file, fields) => {
  let r = api().post('/api/v1/seller/products/bulk').set(token);
  for (const [k, v] of Object.entries(fields)) r = r.field(k, v);
  return r.attach('file', file, 'parts.xlsx');
};

describe('spare parts bulk upload with pictures', () => {
  it('previews rows, prices and pictures without writing', async () => {
    const res = await send(await priceList(), { mode: 'preview', categoryId: String(parts._id), subcategoryId: String(body._id), titlePrefix: 'XWLS E-Scooty' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toMatchObject({ total: 4, valid: 3, invalid: 1, withPhoto: 3 });
    expect(res.body.data.preview.map((r) => [r.title, r.price])).toEqual([['XWLS E-Scooty Instrument Cluster Cover-Pain', 920], ['XWLS E-Scooty Front Panel', 1236], ['XWLS E-Scooty Belt', 4]]);
    expect(res.body.data.errors[0]).toMatchObject({ row: 8 });
    expect(await Product.countDocuments()).toBe(0);
  });

  it('creates one submitted listing per part with its photo, and skips them on re-upload', async () => {
    const file = await priceList();
    const fields = { mode: 'commit', categoryId: String(parts._id), subcategoryId: String(body._id), skipInvalid: 'true' };
    const res = await send(file, fields);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.created).toBe(3);
    const items = await Product.find().sort({ priceMinor: -1 }).lean();
    expect(items[0]).toMatchObject({ title: 'Front Panel', priceMinor: 123600, status: 'submitted', moq: 1 });
    expect(String(items[0].subcategoryId)).toBe(String(body._id));
    expect(items[0].images[0].url).toMatch(/^\/uploads\/\d{4}\/\d{2}\/[a-f0-9]+\.webp$/);
    expect(items[0].specifications).toEqual(expect.arrayContaining([{ label: 'Price before GST', value: '₹966' }, { label: 'GST', value: '₹270' }]));
    expect(items.find((p) => p.title.startsWith('Belt')).title).toBe('Belt — spare part');
    expect((await send(file, fields)).body.data.duplicates).toBe(3);
  });

  it('requires a picture per row unless a placeholder is allowed', async () => {
    const file = await priceList({ withPictures: false });
    const strict = await send(file, { mode: 'preview', categoryId: String(parts._id) });
    expect(strict.body.data.invalid).toBe(4);
    const loose = await send(file, { mode: 'commit', categoryId: String(parts._id), placeholder: 'true', skipInvalid: 'true' });
    expect(loose.body.data.created).toBe(3);
    expect((await Product.findOne({ title: 'Front Panel' }).lean()).representativeImages).toBe(true);
  });

  it('serves the template and rejects other files', async () => {
    const tpl = await api().get('/api/v1/seller/products/bulk-template').set(token).buffer(true).parse((r, cb) => { const c = []; r.on('data', (x) => c.push(x)); r.on('end', () => cb(null, Buffer.concat(c))); });
    expect(tpl.status).toBe(200);
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(tpl.body);
    expect(wb.worksheets[0].getRow(1).getCell(3).value).toBe('Part name');
    const pdf = await api().post('/api/v1/seller/products/bulk').set(token).field('mode', 'preview').field('categoryId', String(parts._id)).attach('file', Buffer.from('%PDF-1.4'), 'list.pdf');
    expect(pdf.status).toBe(400);
    expect((await api().get('/api/v1/seller/products/bulk-template')).status).toBe(401);
  });
});
