import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ShoppingCart, Zap } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { QuantityStepper } from '@/components/forms/RFQForm';
import { useAuthStore } from '@/store/authStore';
import { errorText, shopService, useSetCart } from '@/services/shop';
import { PlaceOrderButton } from '@/components/shop/PlaceOrder';
import { cn, formatPrice } from '@/lib/formatters';

const isCfg = (o) => o.key.startsWith('cfg:');

/** Colour / warranty / battery picker for models with configurable prices. */
function Configurator({ options, models, value, onChange, currency }) {
  const modelIdx = [...new Set(options.map((o) => o.modelIndex))];
  const inModel = options.filter((o) => o.modelIndex === value.modelIndex);
  const model = models.find((m) => m.index === value.modelIndex) || {};
  const colours = [...new Set(inModel.map((o) => o.colourIndex))].filter((c) => c >= 0);
  const forColour = inModel.filter((o) => o.colourIndex === value.colourIndex);
  const warranties = [...new Set(forColour.map((o) => o.warranty))];
  const batteries = [...new Set(forColour.filter((o) => o.warranty === value.warranty).map((o) => o.batteryIndex))];
  const priceOf = (patch) => options.find((o) => o.modelIndex === (patch.modelIndex ?? value.modelIndex) && o.colourIndex === (patch.colourIndex ?? value.colourIndex) && o.warranty === (patch.warranty ?? value.warranty) && o.batteryIndex === (patch.batteryIndex ?? value.batteryIndex))?.priceMinor;
  const colourway = (ci) => model.colorways?.[ci] || {};
  return (
    <div className="space-y-4">
      {modelIdx.length > 1 && (
        <fieldset>
          <legend className="text-sm font-semibold text-navy-800">Model</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {modelIdx.map((mi) => <button key={mi} type="button" onClick={() => onChange({ modelIndex: mi })} className={cn('rounded-lg border px-3 py-1.5 text-sm font-semibold', mi === value.modelIndex ? 'border-cta bg-cta/10 text-cta-600' : 'border-line hover:border-navy-800')}>{models.find((m) => m.index === mi)?.name || `Model ${mi + 1}`}</button>)}
          </div>
        </fieldset>
      )}
      {colours.length > 0 && (
        <fieldset>
          <legend className="text-sm font-semibold text-navy-800">Colour: <span className="font-normal text-ink">{colourway(value.colourIndex).name}</span></legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {colours.map((ci) => {
              const c = colourway(ci);
              return (
                <button key={ci} type="button" onClick={() => onChange({ colourIndex: ci })} aria-pressed={ci === value.colourIndex} title={c.name}
                  className={cn('flex items-center gap-2 rounded-lg border p-1 pr-2.5 text-sm transition', ci === value.colourIndex ? 'border-cta ring-2 ring-cta/30' : 'border-line hover:border-navy-800')}>
                  {c.images?.[0] ? <img src={c.images[0]} alt="" className="size-9 rounded-md object-cover" /> : <span className="size-9 rounded-md border border-line" style={{ background: c.hex || '#ccc' }} />}
                  <span className="flex items-center gap-1.5">{c.hex && <span className="size-3 rounded-full border border-black/10" style={{ background: c.hex }} aria-hidden />}{c.name}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      {warranties.length > 0 && (
        <fieldset>
          <legend className="text-sm font-semibold text-navy-800">Warranty</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {warranties.map((w) => (
              <label key={w} className={cn('flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm', w === value.warranty ? 'border-cta bg-cta/5' : 'border-line hover:border-navy-800')}>
                <span className="flex items-center gap-2"><input type="radio" name="cfg-warranty" className="accent-[var(--color-cta)]" checked={w === value.warranty} onChange={() => onChange({ warranty: w })} /> {w === 'yes' ? '1-year warranty' : 'Without warranty'}</span>
                <span className="font-semibold whitespace-nowrap">{formatPrice(priceOf({ warranty: w, batteryIndex: -1 }) ?? priceOf({ warranty: w }), currency)}</span>
              </label>
            ))}
          </div>
          {value.warranty === 'yes' && <p className="mt-1 text-xs text-muted">Covers motor, controller, wiring harness and chassis for 1 year.</p>}
        </fieldset>
      )}
      {(batteries.length > 1 || batteries[0] >= 0) && (
        <fieldset>
          <legend className="text-sm font-semibold text-navy-800">Battery</legend>
          <div className="mt-2 grid gap-2">
            {batteries.map((bi) => (
              <label key={bi} className={cn('flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm', bi === value.batteryIndex ? 'border-cta bg-cta/5' : 'border-line hover:border-navy-800')}>
                <span className="flex items-center gap-2"><input type="radio" name="cfg-battery" className="accent-[var(--color-cta)]" checked={bi === value.batteryIndex} onChange={() => onChange({ batteryIndex: bi })} /> {bi < 0 ? 'Without battery' : model.batteries?.[bi]?.label}</span>
                <span className="font-semibold whitespace-nowrap">{formatPrice(priceOf({ batteryIndex: bi }), currency)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}

/** Price option + quantity + Add to cart / Buy now. Hidden when the listing has no buyable price. */
export function BuyBox({ product, onColour }) {
  const all = product.buyOptions || [];
  const currency = product.currency || 'INR';
  const cfg = all.filter(isCfg);
  const options = cfg.length ? all.filter((o) => !isCfg(o) && o.key !== 'standard') : all;
  const models = product.listing?.models || [];
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const setCart = useSetCart();
  const [pick, setPick] = useState(() => (cfg[0] ? { modelIndex: cfg[0].modelIndex, colourIndex: cfg[0].colourIndex, warranty: cfg[0].warranty, batteryIndex: cfg[0].batteryIndex } : null));
  const [key, setKey] = useState(cfg.length ? null : options[0]?.key);
  const cfgOpt = pick && (cfg.find((o) => o.modelIndex === pick.modelIndex && o.colourIndex === pick.colourIndex && o.warranty === pick.warranty && o.batteryIndex === pick.batteryIndex));
  const opt = key ? options.find((o) => o.key === key) : cfgOpt || options[0];
  const [qty, setQty] = useState(opt?.moq || 1);
  const [busy, setBusy] = useState('');
  if (!opt) return null;

  const colourImages = (mi, ci) => models.find((m) => m.index === mi)?.colorways?.[ci]?.images || [];
  // Changing one choice keeps the others when that combination exists, otherwise falls back to the first that does.
  const choosePart = (patch) => {
    const next = { ...pick, ...patch };
    const exact = cfg.find((o) => o.modelIndex === next.modelIndex && o.colourIndex === next.colourIndex && o.warranty === next.warranty && o.batteryIndex === next.batteryIndex);
    const scoped = exact || cfg.find((o) => Object.entries(patch).every(([k, v]) => o[k] === v) && (patch.modelIndex !== undefined || o.modelIndex === next.modelIndex) && (patch.colourIndex !== undefined || patch.modelIndex !== undefined || o.colourIndex === next.colourIndex));
    const o = scoped || cfg.find((x) => x.modelIndex === next.modelIndex) || cfg[0];
    setPick({ modelIndex: o.modelIndex, colourIndex: o.colourIndex, warranty: o.warranty, batteryIndex: o.batteryIndex });
    setKey(null);
    setQty((q) => Math.max(Number(q) || 1, o.moq));
    if (('colourIndex' in patch || 'modelIndex' in patch) && onColour) onColour(colourImages(o.modelIndex, o.colourIndex));
  };
  const choose = (o) => { setKey(o.key); setQty((q) => Math.max(Number(q) || 1, o.moq)); if (o.images?.length && onColour) onColour(o.images); };
  const add = async (then) => {
    if (!user) return navigate(`/login?next=${encodeURIComponent(pathname)}`);
    const quantity = Math.max(Number(qty) || 1, opt.moq);
    setBusy(then);
    try {
      setCart(await shopService.add({ productId: product.id, optionKey: opt.key, quantity }));
      if (then === 'buy') navigate('/cart');
      else toast.success('Added to cart', { action: { label: 'View cart', onClick: () => navigate('/cart') } });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="mt-5 rounded-xl border border-line p-4" aria-label="Buy online">
      {cfg.length > 0 && <Configurator options={cfg} models={models} value={pick} onChange={choosePart} currency={currency} />}
      {options.length > (cfg.length ? 0 : 1) && (
        <fieldset className={cn(cfg.length > 0 && 'mt-4')}>
          <legend className="text-sm font-semibold text-navy-800">{cfg.length ? 'Other price options' : 'Choose option'}</legend>
          <div className="mt-2 grid gap-2">
            {options.map((o) => (
              <label key={o.key} className={cn('flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm', o.key === opt.key ? 'border-cta bg-cta/5' : 'border-line hover:border-navy-800')}>
                <span className="flex items-center gap-2"><input type="radio" name="buy-option" className="accent-[var(--color-cta)]" checked={o.key === opt.key} onChange={() => choose(o)} /> {o.label}</span>
                <span className="font-bold whitespace-nowrap text-ink">{formatPrice(o.priceMinor, currency)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {cfg.length > 0 && <p className="mt-3 rounded-lg bg-navy-50 px-3 py-2 text-sm text-navy-800">Your choice: <strong>{opt.label}</strong> — <strong>{formatPrice(opt.priceMinor, currency)}</strong></p>}
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div className="w-40"><p className="mb-1 text-xs font-medium text-muted">Quantity (min {opt.moq})</p><QuantityStepper value={qty} onChange={(v) => setQty(v)} aria-label="Quantity" /></div>
        <div><p className="text-xs text-muted">Total</p><p className="text-xl font-extrabold text-navy-800">{formatPrice(opt.priceMinor * Math.max(Number(qty) || 1, opt.moq), currency)}</p></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="outline" loading={busy === 'add'} onClick={() => add('add')} className="sm:h-12 sm:text-base"><ShoppingCart className="size-4" /> Add to cart</Button>
        <Button loading={busy === 'buy'} onClick={() => add('buy')} className="bg-amber-500 hover:bg-amber-600 sm:h-12 sm:text-base"><Zap className="size-4" /> Buy now</Button>
        <PlaceOrderButton product={product} option={opt} className="col-span-2 sm:h-12 sm:text-base" />
      </div>
      <p className="mt-2 text-xs text-muted"><strong>Place order</strong> sends the order straight to the seller and shows you their company details — pay the seller directly.</p>
      <p className="mt-2 text-xs text-muted">Pay by UPI / bank transfer. The order goes to the seller after ZorinMart verifies your payment.</p>
    </section>
  );
}

/** One-tap cart button for product cards: listed price, minimum order quantity. */
export function QuickAddToCart({ product, className, label }) {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const setCart = useSetCart();
  const [busy, setBusy] = useState(false);
  if (product.priceMinor == null || (product.currency && product.currency !== 'INR')) return null;
  const add = async () => {
    if (!user) return navigate(`/login?next=${encodeURIComponent(pathname)}`);
    setBusy(true);
    try {
      setCart(await shopService.add({ productId: product.id, optionKey: 'standard' }));
      toast.success('Added to cart', { action: { label: 'View cart', onClick: () => navigate('/cart') } });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={add} disabled={busy} aria-label={`Add ${product.title} to cart`} title="Add to cart" className={cn(label ? 'flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-cta text-sm font-semibold text-white transition hover:bg-cta-600 disabled:opacity-50' : 'grid size-10 shrink-0 place-items-center rounded-lg border border-cta text-cta transition hover:bg-cta hover:text-white disabled:opacity-50', className)}>
      <ShoppingCart className="size-4" aria-hidden />{label}
    </button>
  );
}

/** Seller-entered model specs (front / rear brakes, suspension, tyres …), colours and price list. */
export function ListingDetails({ listing }) {
  if (!listing) return null;
  const fp = (m) => formatPrice(m, listing.currency || 'INR');
  return (
    <section className="mt-8 space-y-5" aria-labelledby="listing-heading">
      <h2 id="listing-heading" className="text-lg font-bold text-navy-800">Technical specifications</h2>
      {listing.models.map((m, i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-line">
          {(m.name || m.colors) && <div className="flex flex-wrap items-center justify-between gap-2 bg-navy-50 px-4 py-2.5"><p className="font-bold text-navy-800">{m.name || `Model ${i + 1}`}</p>{m.colors && <p className="text-xs text-muted">Colours: {m.colors}</p>}</div>}
          {m.specs.length > 0 && (
            <dl className="grid sm:grid-cols-2">
              {m.specs.map((s) => <div key={s.label} className="grid grid-cols-[45%_55%] border-b border-line text-sm sm:odd:border-r"><dt className="px-4 py-2 text-muted">{s.label}</dt><dd className="px-4 py-2 font-semibold text-ink">{s.value}</dd></div>)}
            </dl>
          )}
          {m.colorways?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-sm">
              <span className="text-muted">Colours:</span>
              {m.colorways.map((c) => <span key={c.name} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5">{c.hex && <span className="size-3 rounded-full border border-black/10" style={{ background: c.hex }} aria-hidden />}{c.name}</span>)}
            </div>
          )}
          {(m.priceNoWarrantyMinor || m.priceWarrantyMinor || m.priceMinor || m.batteries?.length > 0) && (
            <div className="border-b border-line px-4 py-3 text-sm">
              <p className="mb-1 font-semibold text-navy-800">Prices</p>
              <ul className="divide-y divide-line">
                {m.priceMinor && <li className="flex justify-between py-1.5"><span>Price</span><strong>{fp(m.priceMinor)}</strong></li>}
                {m.priceNoWarrantyMinor && <li className="flex justify-between py-1.5"><span>Without battery — no warranty</span><strong>{fp(m.priceNoWarrantyMinor)}</strong></li>}
                {m.priceWarrantyMinor && <li className="flex justify-between py-1.5"><span>Without battery — 1-year warranty</span><strong>{fp(m.priceWarrantyMinor)}</strong></li>}
                {(m.batteries || []).map((bt) => <li key={bt.label} className="flex justify-between gap-3 py-1.5"><span>Battery: {bt.label}</span><strong className="whitespace-nowrap">+ {fp(bt.priceMinor || bt.warrantyPriceMinor)}</strong></li>)}
              </ul>
            </div>
          )}
          {m.batteryVariants?.length > 0 && (
            <div className="overflow-x-auto border-b border-line">
              <p className="px-4 pt-3 text-sm font-semibold text-navy-800">Battery variants</p>
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2">Battery</th><th className="px-2 py-2">Voltage</th><th className="px-2 py-2">Capacity</th><th className="px-2 py-2">Charging</th><th className="px-2 py-2">Range</th><th className="px-2 py-2">Warranty</th><th className="px-2 py-2 text-right">Battery price</th><th className="px-4 py-2">Remarks</th></tr></thead>
                <tbody>{m.batteryVariants.map((v, i) => <tr key={i} className="border-t border-line"><td className="px-4 py-1.5">{[v.chemistry || v.type, v.condition].filter(Boolean).join(' · ') || '—'}</td><td className="px-2 py-1.5">{v.voltage ? `${v.voltage} V` : '—'}</td><td className="px-2 py-1.5">{v.capacity ? `${v.capacity} Ah` : '—'}</td><td className="px-2 py-1.5">{v.chargingTime || '—'}</td><td className="px-2 py-1.5">{v.range ? `${v.range} km` : '—'}</td><td className="px-2 py-1.5">{v.warranty || '—'}</td><td className="px-2 py-1.5 text-right font-semibold">{v.priceMinor ? `+ ${fp(v.priceMinor)}` : '—'}</td><td className="px-4 py-1.5 text-muted">{v.remarks || ''}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          {m.summary?.length > 0 && (
            <details className="border-b border-line" open={m.summary.length <= 12}>
              <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-navy-800">Price summary — colour & battery</summary>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2">Colour</th><th className="px-2 py-2">Battery</th><th className="px-2 py-2">Warranty</th><th className="px-2 py-2 text-right">Price</th><th className="px-4 py-2">Remarks</th></tr></thead>
                  <tbody>{m.summary.map((r, i) => <tr key={i} className="border-t border-line"><td className="px-4 py-1.5">{r.colour || '—'}</td><td className="px-2 py-1.5">{r.battery}</td><td className="px-2 py-1.5">{r.warranty || '—'}</td><td className="px-2 py-1.5 text-right font-semibold">{r.priceMinor ? fp(r.priceMinor) : '—'}{r.warrantyPriceMinor ? <span className="block text-xs font-normal text-muted">{fp(r.warrantyPriceMinor)} with 1-yr warranty</span> : null}</td><td className="px-4 py-1.5 text-muted">{r.remarks}</td></tr>)}</tbody>
                </table>
              </div>
            </details>
          )}
          {(m.pricing.length > 0 || m.mrpMinor || m.dealerPriceMinor) && (
            <div className="px-4 py-3 text-sm">
              <p className="mb-1 font-semibold text-navy-800">Prices</p>
              <ul className="divide-y divide-line">
                {m.dealerPriceMinor && <li className="flex justify-between py-1.5"><span>Dealer price</span><strong>{fp(m.dealerPriceMinor)}</strong></li>}
                {m.mrpMinor && <li className="flex justify-between py-1.5"><span>MRP</span><strong>{fp(m.mrpMinor)}</strong></li>}
                {m.pricing.map((r) => <li key={r.label} className="flex justify-between gap-3 py-1.5"><span>{r.label}</span><strong className="whitespace-nowrap">{fp(r.priceMinor)}</strong></li>)}
              </ul>
            </div>
          )}
        </div>
      ))}
      {listing.items.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-line text-sm">
          <table className="w-full"><thead className="bg-navy-50 text-left text-xs text-navy-800"><tr><th className="px-4 py-2">Item</th><th className="px-4 py-2">MOQ</th><th className="px-4 py-2 text-right">Price</th></tr></thead>
            <tbody>{listing.items.map((it, i) => <tr key={i} className="border-t border-line"><td className="px-4 py-2">{it.group && <span className="text-muted">{it.group}: </span>}{it.name}</td><td className="px-4 py-2">{it.moq || '—'}</td><td className="px-4 py-2 text-right font-semibold">{it.priceMinor ? fp(it.priceMinor) : 'On request'}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {listing.ckd && (
        <div className="overflow-hidden rounded-xl border border-line">
          <p className="bg-navy-50 px-4 py-2.5 font-bold text-navy-800">CKD / SKD container</p>
          {listing.ckd.specs.length > 0 && (
            <dl className="grid sm:grid-cols-2">
              {listing.ckd.specs.map((s) => <div key={s.label} className="grid grid-cols-[45%_55%] border-b border-line text-sm sm:odd:border-r"><dt className="px-4 py-2 text-muted">{s.label}</dt><dd className="px-4 py-2 font-semibold text-ink">{s.value}</dd></div>)}
            </dl>
          )}
          {listing.ckd.rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="text-left text-xs text-navy-800"><tr><th className="px-4 py-2">Model</th><th className="px-4 py-2">Qty</th><th className="px-4 py-2 text-right">Without warranty</th><th className="px-4 py-2 text-right">With warranty</th></tr></thead>
                <tbody>
                  {listing.ckd.rows.map((r) => <tr key={r.label} className="border-t border-line"><td className="px-4 py-2">{r.label}</td><td className="px-4 py-2">{r.quantity || '—'}</td><td className="px-4 py-2 text-right">{r.noWarrantyMinor ? fp(r.noWarrantyMinor) : '—'}</td><td className="px-4 py-2 text-right">{r.warrantyMinor ? fp(r.warrantyMinor) : '—'}</td></tr>)}
                  <tr className="border-t border-line font-semibold"><td className="px-4 py-2" colSpan={2}>Container total</td><td className="px-4 py-2 text-right">{fp(listing.ckd.totalNoWarrantyMinor)}</td><td className="px-4 py-2 text-right">{fp(listing.ckd.totalWarrantyMinor)}</td></tr>
                </tbody>
              </table>
            </div>
          )}
          {listing.ckd.photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2 border-t border-line p-3 sm:grid-cols-5">
              {listing.ckd.photos.map((url) => <a key={url} href={url} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-lg border border-line"><img src={url} alt="Model photo" loading="lazy" className="size-full object-cover" /></a>)}
            </div>
          )}
        </div>
      )}
      {listing.ckd?.colours?.length > 0 && <p className="text-sm"><span className="font-semibold text-navy-800">Colours in the container: </span>{listing.ckd.colours.map((c) => `${c.color} ${c.qty}`).join(' / ')}</p>}
      {listing.packingList?.length > 0 && (
        <details className="overflow-hidden rounded-xl border border-line text-sm" open={listing.packingList.length <= 40}>
          <summary className="cursor-pointer bg-navy-50 px-4 py-2.5 font-bold text-navy-800">Packing list — {listing.packingList.length} parts · {listing.packingList.reduce((n, x) => n + (x.qty || 0), 0)} pieces</summary>
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full min-w-[560px]"><thead className="sticky top-0 bg-white text-left text-xs text-navy-800"><tr><th className="px-3 py-2">Item</th><th className="px-3 py-2">Part</th><th className="px-3 py-2">Boxes</th><th className="px-3 py-2">Qty / box</th><th className="px-3 py-2">Total</th></tr></thead>
              <tbody>{listing.packingList.map((x, i) => <tr key={i} className="border-t border-line"><td className="px-3 py-1.5 text-muted">{x.sn}</td><td className="px-3 py-1.5">{x.name}{x.cn && <span className="block text-xs text-muted">{x.cn}</span>}</td><td className="px-3 py-1.5">{x.boxes ?? '—'}</td><td className="px-3 py-1.5">{x.perBox ?? '—'}</td><td className="px-3 py-1.5 font-semibold">{x.qty ?? '—'} {x.unit}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
      {listing.notes && <p className="text-sm whitespace-pre-line text-gray-700">{listing.notes}</p>}
    </section>
  );
}
