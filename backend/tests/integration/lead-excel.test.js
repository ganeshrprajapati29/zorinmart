import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { api, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';
import { BuyRequirement } from '../../src/models/BuyRequirement.js';
import { Category } from '../../src/models/Category.js';
import { AdminSession } from '../../src/models/Admin.js';
import { signAdminAccess } from '../../src/middleware/adminAuth.js';
import { categoryMatcher, normalizePhone } from '../../src/services/leadImport.js';

let auth; let scooter; let rickshaw; let battery;
beforeAll(async () => {
  await setupDb();
  const admin = await User.create({ name: 'Excel Admin', email: 'excel-admin@t.invalid', roles: ['buyer'], staff: { roleKey: 'super_admin', status: 'active' } });
  const session = await AdminSession.create({ userId: admin._id, tokenHash: 'excel-admin-token', family: 'excel-admin-family', expiresAt: new Date(Date.now() + 3600000) });
  auth = { authorization: `Bearer ${signAdminAccess(admin, session._id)}` };
});
afterAll(teardownDb);
beforeEach(async () => {
  await Promise.all([BuyRequirement.deleteMany({}), Category.deleteMany({})]);
  [scooter, rickshaw, battery] = await Category.create([
    { name: 'Electric Scooters', slug: 'electric-scooters', level: 0 },
    { name: 'E-Rickshaws', slug: 'e-rickshaws', level: 0 },
    { name: 'EV Battery Packs', slug: 'ev-batteries', level: 0 },
  ]);
});

async function xlsx(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Leads');
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const HEAD = ['Title', 'Name', 'Phone', 'E-Mail', 'Category', 'City', 'State', 'Message', 'Source', 'Page Link', 'Status'];
const upload = (buffer, mode = 'preview', fields = {}, filename = 'leads.xlsx') => {
  let r = api().post('/api/v1/admin/leads/import').set(auth).field('mode', mode);
  for (const [k, v] of Object.entries(fields)) r = r.field(k, v);
  return r.attach('file', buffer, filename);
};

describe('client Excel lead format', () => {
  it('maps category names, sources, statuses and phone formats', () => {
    const match = categoryMatcher([scooter, rickshaw, battery]);
    expect(match('EV Scooter, EV Rikshaw').categories.map((c) => c.slug)).toEqual(['electric-scooters', 'e-rickshaws']);
    expect(match('EV Battery / Solar pump').other).toBe('Solar pump');
    expect(normalizePhone('+91 98765 43210')).toBe('9876543210');
    expect(normalizePhone('098765 43210')).toBe('9876543210');
    expect(normalizePhone(9876543210)).toBe('9876543210');
  });

  it('previews and imports an .xlsx file with lead for, multiple categories and status', async () => {
    const file = await xlsx([
      HEAD,
      ['Mr.', 'Amit Gupta', '+91 98765 43210', 'amit@gmail.com', 'EV Scooter, EV Rikshaw', 'Gurugram', 'Haryana', 'Need dealer price', 'Facebook', 'facebook.com/example', 'Follow Up'],
      ['Ms.', 'Priya Sharma', 9123456789, '', 'Solar pump', 'Noida', 'Uttar Pradesh', '', 'IndiaMART', '', 'Converted'],
      ['Mr.', 'Bad Number', '12345', '', 'EV Battery', '', '', '', '', '', ''],
    ]);
    const preview = await upload(file, 'preview', { leadFor: 'dealer' });
    expect(preview.status, JSON.stringify(preview.body)).toBe(200);
    expect(preview.body.data).toMatchObject({ total: 3, valid: 2, invalid: 1 });
    expect(preview.body.data.errors[0].row).toBe(4);
    expect(await BuyRequirement.countDocuments()).toBe(0);

    const done = await upload(file, 'commit', { leadFor: 'dealer', skipInvalid: 'true' });
    expect(done.body.data.inserted).toBe(2);
    const amit = await BuyRequirement.findOne({ 'contact.phone': '9876543210' }).lean();
    expect(amit).toMatchObject({ salutation: 'Mr.', leadFor: 'dealer', leadSource: 'facebook', crmStatus: 'follow_up', pageLink: 'https://facebook.com/example', title: 'Need dealer price', source: 'dashboard', moderationStatus: 'approved' });
    expect(amit.categoryIds.map(String)).toEqual([String(scooter._id), String(rickshaw._id)]);
    expect(String(amit.categoryId)).toBe(String(scooter._id));
    const priya = await BuyRequirement.findOne({ 'contact.phone': '9123456789' }).lean();
    expect(priya).toMatchObject({ categoryOther: 'Solar pump', leadSource: 'indiamart', crmStatus: 'converted', title: 'Solar pump enquiry' });

    expect((await upload(file, 'commit', { leadFor: 'dealer', skipInvalid: 'true' })).body.data.inserted).toBe(0); // re-import skips duplicates
  });

  it('applies upload defaults and can sell the rows as Facebook pack leads', async () => {
    const file = await xlsx([HEAD, ['', 'Ravi', '9988776655', '', '', 'Pune', 'Maharashtra', 'Need e-rickshaw', '', '', '']]);
    const res = await upload(file, 'commit', { leadFor: 'manufacturer', categoryIds: String(rickshaw._id), source: 'facebook' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const lead = await BuyRequirement.findOne({ 'contact.phone': '9988776655' }).lean();
    expect(lead).toMatchObject({ leadFor: 'manufacturer', source: 'facebook', leadSource: 'facebook', crmStatus: 'new' });
    expect(lead.categoryIds.map(String)).toEqual([String(rickshaw._id)]);
  });

  it('rejects files without a phone column and non-Excel uploads', async () => {
    expect((await upload(await xlsx([['Name', 'City'], ['A', 'B']]))).status).toBe(400);
    expect((await upload(Buffer.from('not a zip'), 'preview', {}, 'leads.xlsx')).status).toBe(400);
    expect((await upload(Buffer.from('x'), 'preview', {}, 'leads.pdf')).status).toBe(400);
  });
});

describe('lead management', () => {
  beforeEach(async () => {
    await BuyRequirement.create([
      { title: 'A', contact: { name: 'A', phone: '9000000001' }, quantity: 1, categoryId: scooter._id, categoryIds: [scooter._id, battery._id], leadFor: 'dealer', leadSource: 'facebook', crmStatus: 'new', state: 'Delhi' },
      { title: 'B', contact: { name: 'B', phone: '9000000002' }, quantity: 1, categoryId: rickshaw._id, categoryIds: [rickshaw._id], leadFor: 'manufacturer', leadSource: 'google', crmStatus: 'converted', state: 'Bihar' },
      { title: 'C', contact: { name: 'C', phone: '9000000003' }, quantity: 1 }, // older lead without CRM fields counts as New
    ]);
  });

  it('filters by category, source, lead for and status, with a status summary', async () => {
    const all = await api().get('/api/v1/admin/leads').set(auth);
    expect(all.body.meta.counts).toMatchObject({ new: 2, converted: 1, follow_up: 0 });
    expect((await api().get('/api/v1/admin/leads').set(auth).query({ categoryId: String(battery._id) })).body.meta.total).toBe(1);
    expect((await api().get('/api/v1/admin/leads').set(auth).query({ leadSource: 'google' })).body.data[0].title).toBe('B');
    expect((await api().get('/api/v1/admin/leads').set(auth).query({ leadFor: 'dealer' })).body.meta.total).toBe(1);
    expect((await api().get('/api/v1/admin/leads').set(auth).query({ crmStatus: 'new' })).body.meta.total).toBe(2);
  });

  it('updates status one by one and in bulk, and deletes in bulk', async () => {
    const [a, b] = await BuyRequirement.find().sort({ title: 1 }).lean();
    expect((await api().patch(`/api/v1/admin/leads/${a._id}/status`).set(auth).send({ crmStatus: 'in_progress' })).body.data.crmStatus).toBe('in_progress');
    expect((await api().post('/api/v1/admin/leads/bulk').set(auth).send({ ids: [a._id, b._id], action: 'status', crmStatus: 'rejected' })).body.data.updated).toBe(2);
    expect(await BuyRequirement.countDocuments({ crmStatus: 'rejected' })).toBe(2);
    expect((await api().post('/api/v1/admin/leads/bulk').set(auth).send({ ids: [a._id], action: 'delete' })).body.data.deleted).toBe(1);
  });

  it('exports an Excel file that can be imported again and serves the template', async () => {
    const res = await api().get('/api/v1/admin/leads/export').set(auth).buffer(true).parse((r, cb) => { const chunks = []; r.on('data', (c) => chunks.push(c)); r.on('end', () => cb(null, Buffer.concat(chunks))); });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/spreadsheetml/);
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(res.body);
    const ws = wb.worksheets[0];
    expect(ws.getRow(1).getCell(6).value).toBe('Phone'); // client format: Lead For, Category, Date, Title, Name, Phone, …
    expect(ws.actualRowCount).toBe(4);
    const tpl = await api().get('/api/v1/admin/leads/import-template').set(auth).buffer(true).parse((r, cb) => { const chunks = []; r.on('data', (c) => chunks.push(c)); r.on('end', () => cb(null, Buffer.concat(chunks))); });
    expect(tpl.status).toBe(200);
    const twb = new ExcelJS.Workbook(); await twb.xlsx.load(tpl.body);
    expect(twb.worksheets[0].getRow(1).values.slice(1, 7)).toEqual(['Lead For', 'Category', 'Date', 'Title', 'Name', 'Phone']);
  });

  it('saves a manual lead with several categories and a page link', async () => {
    const res = await api().post('/api/v1/admin/leads').set(auth).send({ salutation: 'Mr.', name: 'Manual Person', phone: '+91 9876500000', categoryIds: [String(scooter._id), String(battery._id)], leadFor: 'manufacturer', leadSource: 'whatsapp', pageLink: 'https://wa.me/919876500000', crmStatus: 'follow_up', message: '' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const lead = await BuyRequirement.findById(res.body.data._id).lean();
    expect(lead.title).toBe('Electric Scooters, EV Battery Packs enquiry');
    expect(lead.contact.phone).toBe('9876500000');
    expect((await api().post('/api/v1/admin/leads').set(auth).send({ name: 'X Y', phone: '9876500001', pageLink: 'javascript:alert(1)' })).status).toBe(400);
  });
});

describe('client lead formats (Nov 2026)', () => {
  it('imports the Facebook format without phone numbers, with pin code and date', async () => {
    const file = await xlsx([
      ['Title', 'Name', 'E-Mail', 'Category', 'City', 'State', 'Pin Code', 'Message', 'Source', 'Page Link', 'Status', 'Lead For', 'Date'],
      ['Mr.', 'Vijay Zambare', '', 'EV Scooter', '', '', '', 'Call me sir', 'Facebook', 'https://www.facebook.com/vijay', 'New', 'Dealer', '22/11/2026'],
      ['Mr.', 'Sahil Patel', '', 'EV Scooter', 'Surat', 'Gujarat', '395003', 'Want agency', 'Facebook', '', 'New', 'Dealer', '22/11/2026'],
    ]);
    const res = await upload(file, 'commit', { skipInvalid: 'true' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toMatchObject({ inserted: 1, invalid: 1 }); // the second row has neither phone nor page link
    const lead = await BuyRequirement.findOne({ 'contact.name': 'Vijay Zambare' }).lean();
    expect(lead).toMatchObject({ pageLink: 'https://www.facebook.com/vijay', leadFor: 'dealer' });
    expect(lead.contact.phone).toBeUndefined();
    expect(lead.leadDate.toISOString().slice(0, 10)).toBe('2026-11-22');
  });
  it('keeps the pin code from the mobile-number format', async () => {
    const file = await xlsx([['Lead For', 'Category', 'Date', 'Title', 'Name', 'Phone', 'City', 'State', 'Pin Code', 'Message'], ['Manufacturer', 'EV Rikshaw', '', 'Ms.', 'Priya', '9123456700', 'Noida', 'Uttar Pradesh', '201301', 'Bulk order']]);
    expect((await upload(file, 'commit')).body.data.inserted).toBe(1);
    expect(await BuyRequirement.findOne({ 'contact.phone': '9123456700' }).lean()).toMatchObject({ pincode: '201301', leadFor: 'manufacturer' });
  });
});
