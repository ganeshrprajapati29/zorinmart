import ExcelJS from 'exceljs';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { buildProductFields, uniqueProductSlug } from './products.js';
import { storeImage } from './uploads.js';

/**
 * Spare-parts bulk upload (client, Nov 2026): an Excel price list with one picture per row — the
 * format of the XWLS "E-scooty spare parts price list" (S.No, Picture, Description, Price, GST,
 * Selling price). Each row becomes one product listing with its photo, submitted for review.
 */
export const MAX_PART_ROWS = 300;
export const PLACEHOLDER_IMAGE = '/images/placeholders/product.svg';

const norm = (h) => String(h ?? '').toLowerCase().replace(/[_*:.()₹]/g, ' ').replace(/\s+/g, ' ').trim();
const HEADERS = {
  name: ['part name', 'english description', 'item name', 'product name', 'part', 'item', 'name', 'description', 'particulars'],
  basePrice: ['total price', 'price without gst', 'price before gst', 'base price', 'rate', 'unit price', 'price', 'amount'],
  gst: ['gst', 'gst amount', 'gst %', 'gst percent', 'tax'],
  selling: ['selling price', 'price with gst', 'price incl gst', 'final price', 'mrp', 'sale price'],
  moq: ['moq', 'min qty', 'minimum order', 'minimum order quantity'],
  sub: ['sub-category', 'sub category', 'subcategory', 'group', 'part group'],
  details: ['details', 'specification', 'specifications', 'remarks', 'notes', 'compatible model', 'model'],
};

const cellText = (v) => {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('');
    if (v.text != null) return typeof v.text === 'string' ? v.text : cellText(v.text);
    if (v.result != null) return cellText(v.result);
    return '';
  }
  return String(v);
};
const money = (s) => {
  const n = Number(String(s ?? '').replace(/[₹,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

/** Reads the sheet: header row, part rows and the picture placed over each row. */
export async function readPartsSheet(buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw ApiError.badRequest('This is not a valid Excel (.xlsx) file. In Excel use File → Save As → Excel Workbook (.xlsx).');
  }
  const ws = wb.worksheets.find((w) => w.actualRowCount > 0);
  if (!ws) throw ApiError.badRequest('The Excel file is empty');
  const width = Math.min(ws.columnCount, 40);
  const grid = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    grid.push({ rowNumber, cells: Array.from({ length: width }, (_, i) => cellText(row.getCell(i + 1).value).trim()) });
  });
  // The header is the first row that names the part column and a price column.
  const headerIdx = grid.findIndex((r) => {
    const h = r.cells.map(norm);
    return h.some((x) => HEADERS.name.includes(x)) && h.some((x) => HEADERS.basePrice.includes(x) || HEADERS.selling.includes(x));
  });
  if (headerIdx < 0) throw ApiError.badRequest('Header row not found. Keep the columns of the template: Part name, Price (without GST), GST, Selling price.');
  const heads = grid[headerIdx].cells.map(norm);
  const col = (names) => { for (const n of names) { const i = heads.indexOf(n); if (i >= 0) return i; } return -1; };
  const at = { name: col(HEADERS.name), basePrice: col(HEADERS.basePrice), gst: col(HEADERS.gst), selling: col(HEADERS.selling), moq: col(HEADERS.moq), sub: col(HEADERS.sub), details: col(HEADERS.details) };
  const gstIsPercent = at.gst >= 0 && /%|percent/.test(grid[headerIdx].cells[at.gst]);
  // Pictures: an image anchored inside a row belongs to that row (top-left corner decides).
  const images = new Map();
  for (const img of ws.getImages()) {
    const rowNumber = Math.floor(img.range?.tl?.nativeRow ?? img.range?.tl?.row ?? -1) + 1;
    const media = wb.getImage(Number(img.imageId));
    if (rowNumber > 0 && media?.buffer && !images.has(rowNumber)) images.set(rowNumber, Buffer.from(media.buffer));
  }
  const rows = [];
  for (const r of grid.slice(headerIdx + 1)) {
    const get = (k) => (at[k] >= 0 ? r.cells[at[k]] : '');
    const name = get('name').replace(/\s+/g, ' ').trim();
    if (!name) continue; // section rows such as "black parts" / "general"
    const base = money(get('basePrice'));
    const gstRaw = money(get('gst'));
    const selling = money(get('selling'));
    const gstAmount = gstIsPercent ? Math.round(base * gstRaw) / 100 : gstRaw;
    const price = selling || (base ? Math.round((base + gstAmount) * 100) / 100 : 0);
    rows.push({ row: r.rowNumber, name: name.slice(0, 140), basePrice: base, gst: gstIsPercent ? `${gstRaw}%` : gstRaw, price, moq: Math.max(1, Math.floor(Number(get('moq')) || 1)), sub: get('sub'), details: get('details').slice(0, 1000), image: images.get(r.rowNumber) || null });
    if (rows.length > MAX_PART_ROWS) throw ApiError.badRequest(`Upload at most ${MAX_PART_ROWS} parts per file`);
  }
  if (!rows.length) throw ApiError.badRequest('No parts found under the header row');
  return rows;
}

/** Checks rows; returns what will be created, duplicates and errors. Nothing is written. */
export async function planParts(rows, { seller, categoryId, subcategoryId, titlePrefix = '', placeholder = false }) {
  const category = await Category.findOne({ _id: categoryId, parentId: null }).select('_id name').lean();
  if (!category) throw ApiError.badRequest('Choose a category');
  const children = await Category.find({ parentId: category._id }).select('_id name slug').lean();
  if (subcategoryId && !children.some((c) => String(c._id) === String(subcategoryId))) throw ApiError.badRequest('Sub-category does not belong to this category');
  const subByName = new Map(children.flatMap((c) => [[norm(c.name), String(c._id)], [norm(c.slug), String(c._id)]]));
  const existing = new Set((await Product.find({ sellerId: seller._id, status: { $ne: 'archived' } }).select('title').lean()).map((p) => p.title.toLowerCase()));
  const plan = []; const errors = []; let duplicates = 0;
  const seen = new Set();
  for (const r of rows) {
    let title = `${titlePrefix.trim()} ${r.name}`.replace(/\s+/g, ' ').trim();
    if (title.length < 5) title = `${title} — spare part`;
    title = title.slice(0, 160);
    const key = title.toLowerCase();
    if (existing.has(key) || seen.has(key)) { duplicates += 1; continue; }
    seen.add(key);
    if (!r.price) { errors.push({ row: r.row, message: `${r.name}: price is missing` }); continue; }
    if (r.price > 100_000_000) { errors.push({ row: r.row, message: `${r.name}: price is too high` }); continue; }
    if (!r.image && !placeholder) { errors.push({ row: r.row, message: `${r.name}: no picture in this row (insert the photo over the row, or allow a placeholder)` }); continue; }
    plan.push({ ...r, title, subcategoryId: (r.sub && subByName.get(norm(r.sub))) || subcategoryId || '' });
  }
  return { category, plan, errors, duplicates, total: rows.length };
}

/** Stores each picture and creates the listings (status "submitted" for sellers, "published" for admins). */
export async function createParts(plan, { seller, categoryId, status }) {
  const created = []; const errors = [];
  for (const r of plan) {
    try {
      const url = r.image ? await storeImage(r.image) : PLACEHOLDER_IMAGE;
      const specifications = [
        ...(r.basePrice ? [{ label: 'Price before GST', value: `₹${r.basePrice.toLocaleString('en-IN')}` }] : []),
        ...(r.gst ? [{ label: 'GST', value: typeof r.gst === 'string' ? r.gst : `₹${r.gst.toLocaleString('en-IN')}` }] : []),
        { label: 'Price', value: 'Selling price, including GST' },
      ];
      const fields = await buildProductFields({
        title: r.title, categoryId: String(categoryId), subcategoryId: r.subcategoryId || '', price: r.price, priceUnit: 'Piece', moq: r.moq, moqUnit: 'Piece',
        description: r.details || '', specifications, images: [{ url, alt: r.title }], tags: ['spare part'], productType: 'Spare part',
        listingDetails: { category: 'spare-parts', products: [], items: [], details: {}, notes: '' },
      }, seller);
      const doc = await Product.create({ ...fields, sellerId: seller._id, slug: await uniqueProductSlug(r.title), status, ...(r.image ? {} : { representativeImages: true }) });
      created.push({ id: doc._id, title: doc.title, price: r.price, image: url });
    } catch (err) {
      errors.push({ row: r.row, message: `${r.name}: ${err.message || 'could not be saved'}` });
    }
  }
  return { created, errors };
}

/** Template: the same columns as the client's price list, with two example rows. */
export async function partsTemplate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ZorinMart';
  const ws = wb.addWorksheet('Spare parts');
  ws.columns = [
    { header: 'S.No', width: 7 }, { header: 'Picture', width: 18 }, { header: 'Part name', width: 34 }, { header: 'Total Price', width: 14 },
    { header: 'GST', width: 10 }, { header: 'Selling Price', width: 14 }, { header: 'MOQ', width: 8 }, { header: 'Sub-category', width: 20 }, { header: 'Details', width: 40 },
  ];
  ws.addRow([1, '(insert photo here)', 'Instrument Cluster Cover', 719, 201, 920, 1, 'Body Parts', 'Painted, red']);
  ws.addRow([2, '(insert photo here)', 'Front Panel', 966, 270, 1236, 1, 'Body Parts', '']);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF08245A' } };
  for (let r = 2; r <= 3; r += 1) ws.getRow(r).height = 60;
  const help = wb.addWorksheet('How to fill');
  help.columns = [{ width: 110 }];
  help.addRows([
    ['One row per part. Part name and a price are required.'],
    ['Picture: in Excel use Insert → Pictures → Place over cells, and drop the photo inside that part\'s row (resize it to fit the row).'],
    ['Total Price = price before GST. GST = GST amount in ₹ (or rename the column to "GST %" for a percentage). Selling Price = price including GST — this is the price buyers see.'],
    ['If Selling Price is empty it is calculated as Total Price + GST.'],
    ['Sub-category (optional): e.g. Body Parts, Lighting & Indicators, Braking System. Leave empty to use the one chosen while uploading.'],
    ['Rows without a part name (section titles like "black parts") are skipped. Up to 300 parts and 25 MB per file.'],
  ]);
  return wb.xlsx.writeBuffer();
}
