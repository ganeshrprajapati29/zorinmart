import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { Download, FileSpreadsheet, ImageOff, Image as ImageIcon } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { useCategories } from '@/hooks/useCatalog';
import { formatPrice } from '@/lib/formatters';

/**
 * Spare parts bulk upload: an Excel price list (Part name, Total price, GST, Selling price) with a
 * photo placed over each row. Each row becomes its own product. `send(form)` posts the FormData;
 * `sellers` (admin only) adds a seller picker.
 */
export function BulkPartsUpload({ onClose, onDone, send, downloadTemplate, sellers, publishes = false }) {
  const { data: categories = [] } = useCategories();
  const partsCat = categories.find((c) => c.slug === 'ev-spare-parts') || categories.find((c) => /spare/i.test(c.name));
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [sellerId, setSellerId] = useState('');
  const [titlePrefix, setTitlePrefix] = useState('');
  const [placeholder, setPlaceholder] = useState(false);
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cat = categoryId || String(partsCat?._id || partsCat?.id || '');
  const subs = categories.find((c) => String(c._id || c.id) === cat)?.children || [];
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const reset = () => { setResult(null); setDone(false); setError(''); };

  const run = async (mode) => {
    setBusy(true); setError('');
    try {
      const form = new FormData();
      form.append('file', file); form.append('mode', mode); form.append('categoryId', cat); form.append('subcategoryId', subcategoryId);
      form.append('titlePrefix', titlePrefix); form.append('placeholder', String(placeholder)); form.append('skipInvalid', String(skipInvalid));
      if (sellers) form.append('sellerId', sellerId);
      const data = await send(form);
      setResult(data);
      if (mode === 'commit') {
        setDone(true);
        toast.success(`${data.created} products ${publishes ? 'published' : 'submitted for review'}`);
        onDone?.();
      }
    } catch (e) {
      setError(e.details?.length ? `${e.message}: ${e.details.slice(0, 3).map((d) => `row ${d.row} — ${d.message}`).join(' · ')}` : e.message);
    } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={close} title="Bulk upload spare parts (Excel with photos)" className="max-w-3xl">
      <div className="max-h-[76vh] space-y-4 overflow-y-auto p-1 text-sm">
        <ol className="list-decimal space-y-1 rounded-lg bg-navy-50 p-3 pl-7 text-navy-800">
          <li>Download the Excel template (same columns as a parts price list: Part name, Total Price, GST, Selling Price).</li>
          <li>Fill one row per part and put each part's photo over its row (Excel: Insert → Pictures → Place over cells).</li>
          <li>Upload the file, check the preview, then import. Every part becomes its own product{publishes ? '' : ' and goes for review'}.</li>
        </ol>
        <Button variant="outline" size="sm" onClick={() => downloadTemplate().catch((e) => toast.error(e.message))}><Download className="size-4" /> Download Excel template</Button>
        <div className="grid gap-3 sm:grid-cols-2">
          {sellers && (
            <Field label="Seller" required className="sm:col-span-2">{(a) => <Select {...a} value={sellerId} onChange={(e) => { setSellerId(e.target.value); reset(); }}><option value="">Choose seller</option>{sellers.map((s) => <option key={s._id} value={s._id}>{s.publicName} — {s.city}</option>)}</Select>}</Field>
          )}
          <Field label="Category" required>{(a) => <Select {...a} value={cat} onChange={(e) => { setCategoryId(e.target.value); setSubcategoryId(''); reset(); }}><option value="">Choose category</option>{categories.map((c) => <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>)}</Select>}</Field>
          <Field label="Sub-category" hint="Used when the Sub-category column is empty">{(a) => <Select {...a} value={subcategoryId} disabled={!subs.length} onChange={(e) => { setSubcategoryId(e.target.value); reset(); }}><option value="">{subs.length ? 'Choose (optional)' : '—'}</option>{subs.map((s) => <option key={s._id || s.id} value={s._id || s.id}>{s.name}</option>)}</Select>}</Field>
          <Field label="Brand / model before each part name" hint="e.g. “XWLS E-Scooty” → “XWLS E-Scooty Front Panel”" className="sm:col-span-2">{(a) => <Input {...a} value={titlePrefix} maxLength={60} onChange={(e) => { setTitlePrefix(e.target.value); reset(); }} />}</Field>
        </div>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5" checked={placeholder} onChange={(e) => { setPlaceholder(e.target.checked); reset(); }} /> <span>Allow rows without a photo (a placeholder picture is shown until you add a real photo)</span></label>
        <div className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-dashed border-line p-4">
          <FileSpreadsheet className="size-8 text-green-700" />
          <div className="min-w-0 flex-1"><p className="font-semibold">Excel file (.xlsx)</p><p className="text-xs text-muted">Up to 300 parts and 25 MB. PDF price lists: open in Excel / Word and save as .xlsx first.</p></div>
          <Input type="file" className="w-full" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Spare parts Excel file" disabled={busy} onChange={(e) => { setFile(e.target.files?.[0] || null); reset(); }} />
        </div>
        <Button disabled={!file || !cat || (sellers && !sellerId) || done} loading={busy && !result} onClick={() => run('preview')}>Check file & preview</Button>

        {result && (
          <div className="space-y-3">
            <p className="font-semibold">{result.total} parts · {result.valid} ready ({result.withPhoto} with photo) · {result.duplicates} already listed · {result.invalid} with problems{done ? ` · ${result.created} created` : ''}</p>
            {!!result.errors?.length && <div className="max-h-36 overflow-y-auto rounded-lg bg-red-50 p-3 text-red-700">{result.errors.map((e, i) => <p key={i}>Row {e.row}: {e.message}</p>)}</div>}
            {!done && result.preview?.length > 0 && (
              <div className="max-h-64 overflow-auto rounded-lg border border-line">
                <table className="w-full text-sm"><thead className="bg-gray-50 text-left text-xs"><tr><th className="p-2">Row</th><th className="p-2">Product title</th><th className="p-2 text-right">Before GST</th><th className="p-2 text-right">GST</th><th className="p-2 text-right">Selling price</th><th className="p-2">Photo</th></tr></thead>
                  <tbody>{result.preview.map((r) => <tr key={r.row} className="border-t border-line"><td className="p-2">{r.row}</td><td className="p-2">{r.title}</td><td className="p-2 text-right">{r.basePrice ? `₹${r.basePrice}` : '—'}</td><td className="p-2 text-right">{typeof r.gst === 'string' ? r.gst : r.gst ? `₹${r.gst}` : '—'}</td><td className="p-2 text-right font-semibold">{formatPrice(Math.round(r.price * 100))}</td><td className="p-2">{r.hasImage ? <ImageIcon className="size-4 text-green-700" aria-label="Has photo" /> : <ImageOff className="size-4 text-amber-600" aria-label="No photo" />}</td></tr>)}</tbody>
                </table>
              </div>
            )}
            {!done && !!result.invalid && <label className="flex gap-2"><input type="checkbox" checked={skipInvalid} onChange={(e) => setSkipInvalid(e.target.checked)} /> Import the ready parts and skip rows with problems</label>}
            {!done && <Button disabled={!result.valid || (!!result.invalid && !skipInvalid)} loading={busy} onClick={() => run('commit')}>Import {result.valid} parts</Button>}
            {done && <Button variant="outline" onClick={onClose}>Close</Button>}
          </div>
        )}
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
