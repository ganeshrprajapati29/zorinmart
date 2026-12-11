import ExcelJS from 'exceljs';
import { ApiError } from '../utils/ApiError.js';

/**
 * CKD container packing list (client PDF, Nov 2026 — Chinese factory list): ITEM, Accessory CN Name,
 * Accessory EN Name, Box Qty, Qty/Box, Unit, Total. Cells that list several parts on separate lines
 * become separate rows. Returns rows for the listing editor; nothing is stored here.
 */
export const MAX_PACKING_ROWS = 600;
const UNITS = { 只: 'pcs', 个: 'pcs', 件: 'pcs', 套: 'set', 付: 'pair', 副: 'pair', 条: 'pcs', 张: 'sheet', 台: 'unit', 包: 'pack', 箱: 'box' };
const norm = (h) => String(h ?? '').toLowerCase().replace(/\s*\/\s*/g, '/').replace(/[\s_.:*]+/g, ' ').trim();
const HEAD = {
  sn: ['item', 'item no', 's no', 'sr no', 'sno', '序号', 'no'],
  cn: ['accessory cn name', 'cn name', 'chinese name', '配件中文名称', 'chinese'],
  name: ['accessory en name', 'en name', 'english name', 'english description', 'part name', 'description', 'name', '配件英文名称'],
  boxes: ['box qty', 'boxes', 'ctns', 'cartons', 'carton qty', '总箱'],
  perBox: ['qty/box', 'qty per box', 'pcs/box', 'per box', '装箱'],
  unit: ['unit', '单', '单位'],
  qty: ['total', 'total qty', 'qty', 'quantity', 'pcs', '总'],
};

const text = (v) => {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('');
    if (v.text != null) return typeof v.text === 'string' ? v.text : text(v.text);
    if (v.result != null) return text(v.result);
    return '';
  }
  return String(v);
};
const lines = (s) => String(s || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const num = (s) => { const n = Number(String(s ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) && String(s ?? '').trim() !== '' && /\d/.test(String(s)) ? n : undefined; };
const unitOf = (s) => { const t = String(s || '').trim(); return (UNITS[t] || t).slice(0, 20); };

export async function readPackingList(buffer) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); } catch { throw ApiError.badRequest('This is not a valid Excel (.xlsx) file. Open the PDF / sheet in Excel and save it as .xlsx.'); }
  const ws = wb.worksheets.find((w) => w.actualRowCount > 0);
  if (!ws) throw ApiError.badRequest('The Excel file is empty');
  const width = Math.min(ws.columnCount, 30);
  const grid = [];
  ws.eachRow({ includeEmpty: false }, (row) => grid.push(Array.from({ length: width }, (_, i) => text(row.getCell(i + 1).value).trim())));
  const headerAt = grid.findIndex((r) => { const h = r.map(norm); return h.some((x) => HEAD.name.includes(x)) && h.some((x) => HEAD.qty.includes(x) || HEAD.boxes.includes(x)); });
  if (headerAt < 0) throw ApiError.badRequest('Header row not found. Keep the columns: ITEM, CN Name, EN Name, Box Qty, Qty/Box, Unit, Total.');
  const head = grid[headerAt].map(norm);
  const col = (k) => { for (const n of HEAD[k]) { const i = head.indexOf(n); if (i >= 0) return i; } return -1; };
  const at = Object.fromEntries(Object.keys(HEAD).map((k) => [k, col(k)]));
  const rows = [];
  for (const r of grid.slice(headerAt + 1)) {
    const get = (k) => (at[k] >= 0 ? r[at[k]] : '');
    const names = lines(get('name'));
    if (!names.length || /^(序号|item)$/i.test(get('sn')) || names.some((n) => /^(配件英文名称|accessory en name)$/i.test(n))) continue; // section titles / repeated headers
    const cns = lines(get('cn')); const per = lines(get('perBox')); const qtys = lines(get('qty')); const units = lines(get('unit'));
    names.forEach((name, j) => {
      rows.push({
        group: 'Packing list', sn: get('sn').split(/\r?\n/)[0].slice(0, 30), name: name.slice(0, 160), cn: (cns[j] || '').slice(0, 120),
        boxes: j === 0 ? num(get('boxes')) : undefined, perBox: num(per[j] ?? (j === 0 ? per[0] : undefined)), qty: num(qtys[j] ?? (j === 0 ? qtys[0] : undefined)), unit: unitOf(units[j] || units[0]),
      });
    });
    if (rows.length > MAX_PACKING_ROWS) throw ApiError.badRequest(`At most ${MAX_PACKING_ROWS} packing-list rows`);
  }
  if (!rows.length) throw ApiError.badRequest('No parts found under the header row');
  return rows.map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== '')));
}
