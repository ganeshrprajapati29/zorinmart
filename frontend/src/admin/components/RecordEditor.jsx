/* eslint-disable react-refresh/only-export-components -- shared record form definitions */
import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi, adminCan, useAdminStore } from '@/admin/adminApi';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { api } from '@/lib/apiClient';
import { VENDOR_CATEGORIES } from '@/pages/vendor/vendorConfig';

const field = (key, label, type = 'text', required = false, extra = {}) => ({ key, label, type, required, ...extra });
const contact = [field('contact.name', 'Contact name', 'text', true), field('contact.phone', 'Mobile number', 'tel', true), field('contact.email', 'Contact email', 'email')];
const location = [field('city', 'City'), field('state', 'State')];
const message = field('message', 'Message', 'textarea');
export const recordForms = {
  'vendor-applications': { permission: 'sellers.manage', title: 'Vendor application', fields: [
    field('category', 'Category', 'select', true, { options: VENDOR_CATEGORIES.map((c) => ({ value: c.key, label: c.title })), defaultValue: VENDOR_CATEGORIES[0].key }),
    field('company.name', 'Company name', 'text', true), field('company.brandName', 'Brand name'), field('company.profile', 'Company profile', 'textarea'),
    field('contactPerson.name', 'Contact name', 'text', true), field('contactPerson.email', 'Email', 'email', true), field('contactPerson.mobile', 'Mobile number', 'tel', true),
    field('headOffice.city', 'City'), field('headOffice.state', 'State'), field('headOffice.address', 'Address', 'textarea'),
    field('plan', 'Plan', 'select', true, { options: ['vendor-monthly', 'dealer-monthly'], defaultValue: 'vendor-monthly' }), field('notes', 'Notes', 'textarea'),
  ] },
  staff: { permission: 'staff.manage', title: 'Staff member', editOnly: true, fields: [field('name', 'Name', 'text', true), field('email', 'Email', 'email', true)] },
  users: { permission: 'users.manage', title: 'User', fields: [field('name', 'Name', 'text', true), field('email', 'Email', 'email'), field('phone', 'Mobile number', 'tel'), field('password', 'Initial password', 'password', true, { createOnly: true })] },
  sellers: { permission: 'sellers.manage', title: 'Seller', editOnly: true, fields: [
    field('publicName', 'Display name', 'text', true), field('legalName', 'Registered name', 'text', true),
    field('businessType', 'Business type', 'select', true, { options: ['manufacturer', 'oem', 'distributor', 'dealer', 'importer', 'trader', 'service'] }),
    field('gstin', 'GSTIN (changes require verification)'),
    field('city', 'City', 'text', true), field('state', 'State', 'text', true), field('yearEstablished', 'Year established', 'number', false, { min: 1900, max: new Date().getFullYear() }),
    field('categoryIds', 'Categories (up to 8)', 'categories'), field('about', 'About the business', 'textarea'),
  ] },
  requirements: { permission: 'leads.moderate', title: 'Requirement', fields: [
    field('title', 'Title', 'text', true), ...contact, field('categoryId', 'Category', 'category'),
    field('quantity', 'Quantity', 'number', true, { min: 1, defaultValue: 1 }), field('unit', 'Unit', 'text', true, { defaultValue: 'Piece' }),
    field('budgetMinor', 'Budget (INR)', 'money'), ...location, message,
  ] },
  enquiries: { permission: 'leads.moderate', title: 'Enquiry', fields: [
    ...contact, field('sellerId', 'Seller', 'seller', true), field('productId', 'Product', 'product'),
    field('quantity', 'Quantity', 'number', false, { min: 1 }), { ...message, required: true },
  ] },
  loans: { permission: 'loans.manage', title: 'Loan enquiry', fields: [
    ...contact, field('purpose', 'Loan purpose', 'loanPurpose', true), field('amountMinor', 'Amount (INR)', 'money'),
    field('businessName', 'Business name'), field('businessType', 'Business type'), ...location, message,
  ] },
  logistics: { permission: 'logistics.manage', title: 'Transport request', fields: [
    ...contact, field('pickup.city', 'Pickup city', 'text', true), field('pickup.state', 'Pickup state', 'text', true),
    field('drop.city', 'Delivery city', 'text', true), field('drop.state', 'Delivery state', 'text', true),
    field('loadType', 'Load type', 'loadType', true), field('quantity', 'Quantity'), field('vehicleType', 'Vehicle type'), field('preferredDate', 'Preferred date', 'date'), message,
  ] },
  contacts: { permission: 'support.manage', title: 'Contact request', fields: [
    field('name', 'Name', 'text', true), field('email', 'Email', 'email', true), field('phone', 'Mobile number', 'tel'), field('subject', 'Subject'),
    field('topic', 'Topic', 'select', true, { options: ['general', 'advertise', 'logistics', 'loans', 'services', 'support'], defaultValue: 'general' }), { ...message, required: true },
  ] },
};
const read = (row, key) => key.split('.').reduce((value, part) => value?.[part], row);

export function RecordActions({ resource, row, create = false, defaults }) {
  const config = recordForms[resource];
  const admin = useAdminStore((s) => s.admin);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const qc = useQueryClient();
  if (!config || !adminCan(admin, config.permission) || (create && config.editOnly)) return null;
  const protectedUser = resource === 'users' && (row?.staff?.roleKey || row?.roles?.some((r) => ['admin', 'superadmin'].includes(r)));
  if (protectedUser) return null;
  const remove = async () => {
    if (!window.confirm(`Delete this ${config.title.toLowerCase()}? ${resource === 'users' ? 'The account, its enquiries, requirements and requests are permanently removed from the database. The email and mobile can register again. This cannot be undone.' : 'This permanently removes the record.'}`)) return;
    setDeleting(true);
    try {
      await adminApi.remove(`/${resource}/${row._id}`);
      toast.success(`${config.title} deleted`);
      await qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) { toast.error(err.message); } finally { setDeleting(false); }
  };
  return <>
    <span className="inline-flex flex-wrap gap-1.5">
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} aria-label={`${create ? 'Add' : 'Edit'} ${config.title.toLowerCase()}`}>
        {create ? <Plus className="size-4" /> : <Pencil className="size-4" />} {create ? `Add ${config.title.toLowerCase()}` : 'Edit'}
      </Button>
      {!create && !['sellers', 'staff'].includes(resource) && <Button size="sm" variant="ghost" className="text-red-600" loading={deleting} onClick={remove} aria-label={`Delete ${config.title.toLowerCase()}`}><Trash2 className="size-4" /> Delete</Button>}
    </span>
    {open && <RecordForm resource={resource} row={row} defaults={defaults} onClose={() => setOpen(false)} />}
  </>;
}

function ReferenceSelect({ definition, value, sellerId, onChange }) {
  const { type, required } = definition;
  const [term, setTerm] = useState('');
  const endpoint = type === 'seller' ? '/sellers' : type === 'product' ? '/products' : '/categories';
  const query = useQuery({ queryKey: ['admin', 'record-options', endpoint, term, sellerId], queryFn: () => endpoint === '/categories' ? adminApi.get(endpoint) : adminApi.list(endpoint, { limit: 100, q: term || undefined, ...(type === 'product' ? { sellerId: sellerId || undefined } : { status: 'active' }) }).then((r) => r.data) });
  const rows = query.data || [];
  const options = rows;
  return <div className="space-y-2">
    {['seller', 'product'].includes(type) && <Input aria-label={`Search ${definition.label.toLowerCase()}`} placeholder={`Search ${definition.label.toLowerCase()}…`} value={term} onChange={(e) => setTerm(e.target.value)} />}
    {type === 'categories' ? <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto">{options.map((item) => <label key={item._id} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={(value || []).includes(item._id)} onChange={(e) => onChange(e.target.checked ? [...(value || []), item._id] : value.filter((id) => id !== item._id))} />{item.name}</label>)}</div> :
      <Select aria-label={definition.label} value={value} required={required} onChange={(e) => onChange(e.target.value)}>
        <option value="">{query.isPending ? 'Loading…' : 'Select'}</option>
        {value && !options.some((item) => (item._id || item.id) === value) && <option value={value}>Current selection</option>}
        {options.map((item) => <option key={item._id || item.id} value={item._id || item.id}>{item.name || item.publicName || item.title}</option>)}
      </Select>}
    {query.isError && <p className="text-xs text-red-600">{query.error.message} <button type="button" onClick={() => query.refetch()} className="underline">Retry</button></p>}
  </div>;
}

function FormOptionSelect({ type, value, onChange, label }) {
  const query = useQuery({ queryKey: ['admin', 'record-form-options'], queryFn: () => api.get('/form-options').then((r) => r.data.data) });
  const options = query.data?.[type === 'loanPurpose' ? 'loanPurposes' : 'loadTypes'] || [];
  return <>
    <Select aria-label={label} required value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select</option>
      {value && !options.some((o) => o.key === value) && <option value={value}>{value}</option>}
      {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
    </Select>
    {query.isError && <p className="text-xs text-red-600">{query.error.message}</p>}
  </>;
}

function RecordForm({ resource, row, defaults, onClose }) {
  const config = recordForms[resource];
  const fields = config.fields.filter((f) => !row || !f.createOnly);
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => {
    const raw = read(row, f.key) ?? defaults?.[f.key];
    const value = f.type === 'categories' ? (raw || []).map((v) => v._id || v) : raw && typeof raw === 'object' ? raw._id : raw;
    return [f.key, value == null ? (f.defaultValue ?? '') : f.type === 'money' ? value / 100 : f.type === 'date' ? String(value).slice(0, 10) : value];
  })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const qc = useQueryClient();
  const set = (key, value) => setValues((old) => ({ ...old, [key]: value, ...(key === 'sellerId' ? { productId: '' } : {}) }));
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    const body = Object.fromEntries(fields.flatMap((f) => {
      const value = values[f.key];
      if (['number', 'money'].includes(f.type)) return [[f.key, value === '' ? null : f.type === 'money' ? Math.round(Number(value) * 100) : Number(value)]];
      return [[f.key, value]];
    }));
    try {
      if (row) await adminApi.patch(`/records/${resource}/${row._id}`, body);
      else await adminApi.post(`/records/${resource}`, body);
      await qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success(`${config.title} saved`); onClose();
    } catch (err) { setError(err.details?.map((d) => `${d.path}: ${d.message}`).join(' · ') || err.message); } finally { setBusy(false); }
  };
  return <Modal open onClose={close} title={`${row ? 'Edit' : 'Add'} ${config.title.toLowerCase()}`} className="max-w-2xl">
    <form onSubmit={save} className="grid max-h-[72vh] gap-4 overflow-y-auto p-1 sm:grid-cols-2">
      {fields.map((f) => <Field key={f.key} label={f.label} required={f.required} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>{(a) => {
        const common = { ...a, value: values[f.key], required: f.required, onChange: (e) => set(f.key, e.target.value) };
        if (['seller', 'product', 'category', 'categories'].includes(f.type)) return <ReferenceSelect definition={f} value={values[f.key]} sellerId={values.sellerId} onChange={(value) => set(f.key, value)} />;
        if (['loanPurpose', 'loadType'].includes(f.type)) return <FormOptionSelect type={f.type} label={f.label} value={values[f.key]} onChange={(value) => set(f.key, value)} />;
        if (f.type === 'select') return <Select {...common}>{f.options.map((o) => <option key={o.value || o} value={o.value || o}>{o.label || o}</option>)}</Select>;
        if (f.type === 'textarea') return <Textarea {...common} rows={3} />;
        return <Input {...common} type={f.type === 'money' ? 'number' : f.type} min={f.min ?? (f.type === 'money' ? 0 : undefined)} max={f.max} step={f.type === 'money' ? '0.01' : f.type === 'number' ? '1' : undefined} autoComplete={f.type === 'password' ? 'new-password' : undefined} />;
      }}</Field>)}
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2"><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
    </form>
  </Modal>;
}

export function DeleteRecordButton({ resource, id, name, permission }) {
  const admin = useAdminStore((s) => s.admin);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  if (!adminCan(admin, permission)) return null;
  return <Button size="sm" variant="ghost" className="text-red-600" loading={busy} aria-label={`Delete ${name}`} onClick={async () => {
    if (!window.confirm(`Delete ${name}? This cannot be undone.`)) return;
    setBusy(true);
    try { await adminApi.remove(`/${resource}/${id}`); await qc.invalidateQueries({ queryKey: ['admin'] }); toast.success('Deleted'); }
    catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }}><Trash2 className="size-4" /> Delete</Button>;
}
