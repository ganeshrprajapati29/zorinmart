import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ImageUp, RotateCcw } from 'lucide-react';
import { adminApi } from '@/admin/adminApi';
import { AdminHeader, Panel } from '@/admin/components/AdminUI';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { catalogKeys } from '@/services/catalog';

const KINDS = {
  logo: {
    title: 'Main logo',
    description: 'Shown in the website header, footer, seller & buyer dashboards, admin sidebar, admin login and every email. Use a wide PNG with a transparent or white background, at least 600 px wide.',
    fallback: '/brand/zm-lockup.png',
    preview: 'h-20 w-auto max-w-full',
  },
  icon: {
    title: 'Icon (square)',
    description: 'Small square mark and the browser-tab icon (favicon). Use a square PNG, at least 256 × 256 px.',
    fallback: '/brand/zm-mark.png',
    preview: 'size-24',
  },
};

function AssetCard({ kind, value, updatedAt }) {
  const k = KINDS[kind];
  const ref = useRef(null);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'branding'] });
    qc.invalidateQueries({ queryKey: catalogKeys.site });
  };
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return toast.error('Image must be under 8 MB');
    setBusy(true);
    try {
      await adminApi.upload(`/branding/${kind}`, [file]);
      toast.success(`${k.title} updated everywhere`);
      refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    if (!window.confirm(`Go back to the built-in ${k.title.toLowerCase()}?`)) return;
    setBusy(true);
    try {
      await adminApi.remove(`/branding/${kind}`);
      toast.success('Built-in logo restored');
      refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const src = value ? `${value}?v=${encodeURIComponent(updatedAt || '')}` : k.fallback;
  return (
    <Panel title={k.title} description={k.description}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid min-h-32 place-items-center rounded-xl border border-gray-200 bg-white p-4"><img src={src} alt={`${k.title} preview on white`} className={`object-contain ${k.preview}`} /></div>
        <div className="grid min-h-32 place-items-center rounded-xl bg-[#061B45] p-4"><span className="rounded-lg bg-white p-2"><img src={src} alt={`${k.title} preview on dark`} className={`object-contain ${k.preview}`} /></span></div>
      </div>
      <p className="mt-3 text-xs text-gray-500">{value ? 'Custom image uploaded by your team.' : 'Using the built-in ZorinMart artwork.'}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => ref.current?.click()} loading={busy}><ImageUp className="size-4" /> {value ? 'Replace' : 'Upload'} {k.title.toLowerCase()}</Button>
        {value && <Button variant="outline" onClick={reset} disabled={busy}><RotateCcw className="size-4" /> Use built-in</Button>}
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={upload} />
      </div>
    </Panel>
  );
}

export function BrandingPage() {
  const q = useQuery({ queryKey: ['admin', 'branding'], queryFn: () => adminApi.get('/branding') });
  return (
    <>
      <AdminHeader title="Logo & branding" description="Change the logo once here — the website, dashboards, admin panel and emails update within a minute. The Android/iOS app icon is part of the app build and changes with the next app release." />
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isLoading ? <Skeleton className="h-96 rounded-2xl" /> : (
        <div className="space-y-6">
          <AssetCard kind="logo" value={q.data.logo} updatedAt={q.data.updatedAt} />
          <AssetCard kind="icon" value={q.data.icon} updatedAt={q.data.updatedAt} />
        </div>
      )}
    </>
  );
}
