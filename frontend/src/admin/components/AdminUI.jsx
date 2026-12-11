import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Ban, ImagePlus, Loader2, X } from 'lucide-react';
import { adminApi } from '@/admin/adminApi';
import { cn } from '@/lib/formatters';

export function AdminHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#08245A]">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-gray-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, description, actions, children, className }) {
  return (
    <section className={cn('rounded-2xl border border-gray-200 bg-white p-5 shadow-[0_1px_2px_rgb(16_24_40/0.04)]', className)}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title && <h2 className="text-base font-bold text-[#08245A]">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <label className={cn('flex items-start justify-between gap-4 py-2', disabled && 'opacity-60')}>
      <span>
        <span className="block text-sm font-semibold text-gray-900">{label}</span>
        {description && <span className="block text-xs text-gray-500">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-[#F57300]' : 'bg-gray-300')}
      >
        <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </label>
  );
}

/** Picks/uploads one image through the media library; value is the public URL. */
export function ImageInput({ value, onChange, label = 'Image', aspect = 'aspect-[4/3]' }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const [asset] = await adminApi.upload('/media', [file], { alt: label });
      onChange(asset.url);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };
  return (
    <div>
      <p className="field-label">{label}</p>
      <div className={cn('relative grid w-full max-w-xs place-items-center overflow-hidden rounded-xl border-2 border-dashed border-gray-300 bg-gray-50', aspect)}>
        {value ? <img src={value} alt="" className="size-full object-contain" /> : <ImagePlus className="size-8 text-gray-400" aria-hidden />}
        {value && <button type="button" onClick={() => onChange('')} className="absolute top-2 right-2 rounded-md bg-white p-1 shadow" aria-label="Remove image"><X className="size-4" /></button>}
      </div>
      <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8]">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />} {value ? 'Replace image' : 'Upload image'}
      </button>
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
    </div>
  );
}

/** Honest placeholder for modules whose backend/integration does not exist yet. */
export function ModuleStatus({ title, description, needs = [], available = [] }) {
  return (
    <>
      <AdminHeader title={title} description={description} />
      <div className="max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <p className="flex items-center gap-2 text-base font-bold text-amber-900"><Ban className="size-5" /> Not enabled yet</p>
        <p className="mt-2 text-sm text-amber-900">This module is not switched on because the marketplace does not process this yet. Nothing here is simulated.</p>
        {needs.length > 0 && (
          <>
            <p className="mt-4 text-sm font-semibold text-amber-900">To enable it we need:</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-amber-900">{needs.map((n) => <li key={n}>{n}</li>)}</ul>
          </>
        )}
        {available.length > 0 && (
          <>
            <p className="mt-4 text-sm font-semibold text-amber-900">Available today:</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-amber-900">{available.map((n) => <li key={n}>{n}</li>)}</ul>
          </>
        )}
      </div>
    </>
  );
}

export const thCls = 'px-4 py-3 text-left text-xs font-semibold tracking-wide text-gray-500 uppercase';
export const tdCls = 'px-4 py-3 align-top';
