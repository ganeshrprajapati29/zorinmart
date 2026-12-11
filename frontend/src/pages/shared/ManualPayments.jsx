import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { get, getEnvelope, post } from '@/lib/apiClient';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Navigation';
import { PageTitle } from '@/pages/buyer/BuyerPages';
import { formatDate, formatPrice } from '@/lib/formatters';

const labels = { awaiting_payment: 'Awaiting payment', pending: 'Waiting for admin verification', approving: 'Approval is being applied', approved: 'Approved — plan activated', rejected: 'Needs correction', expired: 'Payment instructions expired' };
const errorText = (err) => err.details?.map((item) => item.message).join(' · ') || err.message;
const userKey = (user) => user?.id || user?._id;

export function PaymentCheckout() {
  const { planId } = useParams(); const user = useAuthStore((s) => s.user); const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const quote = useQuery({ queryKey: ['payment-quote', userKey(user), planId], queryFn: () => get(`/payments/plans/${planId}`), staleTime: 0 });
  if (quote.isPending) return <Skeleton className="h-64 rounded-xl" />;
  if (quote.isError) return <ErrorState error={quote.error} onRetry={quote.refetch} />;
  const q = quote.data;
  return <><PageTitle title="Buy lead membership" action={<Button to="/payments" variant="outline">My payments</Button>} /><section className="card mx-auto max-w-xl space-y-4 p-6">
    <h2 className="text-xl font-bold">{q.plan.name}</h2><p>{(q.plan.leadQuota?.quantity || 0) + (q.plan.freeLeads || 0)} leads / {q.plan.leadQuota?.period || 'term'} · {q.plan.durationDays} days</p>
    <dl className="space-y-2 text-sm"><div className="flex justify-between"><dt>Plan price</dt><dd>{formatPrice(q.plan.priceMinor)}</dd></div><div className="flex justify-between"><dt>GST ({q.plan.taxPercent}%)</dt><dd>{formatPrice(q.amountMinor - q.plan.priceMinor)}</dd></div><div className="flex justify-between border-t pt-2 font-bold"><dt>Total payable</dt><dd>{formatPrice(q.amountMinor)}</dd></div></dl>
    <p className="text-sm text-muted">Pay by UPI QR or bank transfer, then submit your UTR / transaction number. Your selected plan starts only after an admin verifies and approves the payment. Activation replaces your current plan and starts a fresh lead allowance.</p>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <Button loading={busy} className="w-full" onClick={async () => { setBusy(true); setError(''); try { const order = await post('/payments/orders', { planId }); navigate(`/payments/${order._id}`); } catch (err) { setError(errorText(err)); } finally { setBusy(false); } }}>Continue to payment</Button>
  </section></>;
}

export function PaymentDetails() {
  const { id } = useParams(); const user = useAuthStore((s) => s.user); const qc = useQueryClient();
  const query = useQuery({ queryKey: ['payment', userKey(user), id], queryFn: () => get(`/payments/orders/${id}`), refetchInterval: (q) => ['pending', 'approving', 'awaiting_payment'].includes(q.state.data?.status) ? 15000 : false });
  const status = query.data?.status;
  useEffect(() => {
    if (status === 'approved') { qc.invalidateQueries({ queryKey: ['membership'] }); qc.invalidateQueries({ queryKey: ['member-leads'] }); }
  }, [status, qc]);
  if (query.isPending) return <Skeleton className="h-96 rounded-xl" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const p = query.data;
  return <>
    <PageTitle title="Payment & activation" description={`Order ${p.reference}`} action={<Button to="/payments" variant="outline">My payments</Button>} />
    <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-2"><section className="card space-y-4 p-5">
      <h2 className="text-xl font-bold">{p.plan.name}</h2><p className="text-2xl font-extrabold">{formatPrice(p.amountMinor)} <span className="text-xs font-normal text-muted">including GST</span></p><p className="rounded-lg bg-blue-50 p-3 text-sm font-semibold">{labels[p.status]}</p>
      {p.status === 'approved' ? <><p>Your plan is active. Leads are available under your live plan allowance.</p><Button to="/leads">Open my leads</Button></> : <p className="text-sm text-muted">Submitting a reference requests verification. Paid lead access opens after approval.</p>}
      {p.reviewNote && <div className="rounded-lg bg-amber-50 p-3 text-sm"><strong>Admin note: </strong>{p.reviewNote}</div>}
      {p.utr && <p className="text-sm break-all">UTR: <strong>{p.utr}</strong></p>}{p.transactionNumber && <p className="text-sm break-all">Transaction number: <strong>{p.transactionNumber}</strong></p>}
      {['pending', 'approving'].includes(p.status) && <Button variant="outline" onClick={() => query.refetch()}>Check approval status</Button>}
      {p.status === 'rejected' && <p className="text-sm">Correct the reference below using the admin's note. If you have already paid, you can resubmit this order without making another payment.</p>}
      {['awaiting_payment', 'rejected', 'expired'].includes(p.status) && <TransferForm key={`${p._id}-${p.submissionVersion}`} payment={p} onSubmitted={async () => { await query.refetch(); qc.invalidateQueries({ queryKey: ['payments'] }); }} />}
    </section><section className="card space-y-4 p-5">
      <h2 className="font-bold">Payment destination</h2>
      {p.status === 'awaiting_payment' && p.qrDataUrl && <div className="space-y-3 text-center"><img src={p.qrDataUrl} alt={`UPI QR for ${p.merchant.accountHolder}, ${formatPrice(p.amountMinor)}`} className="mx-auto size-72 max-w-full" /><p className="text-sm">Scan with your UPI app and pay exactly {formatPrice(p.amountMinor)}.</p><div className="flex flex-wrap justify-center gap-2"><Button href={p.upiUri}>Open UPI app</Button><Button href={p.qrDataUrl} download={`${p.reference}-upi.png`} variant="outline">Download QR</Button></div><p className="text-xs text-muted">Instructions valid until {formatDate(p.quoteExpiresAt)}.</p></div>}
      {p.status === 'expired' && <p className="text-sm">Generate fresh instructions from the plan page before paying. If you already transferred the money, submit its reference on this order for review.</p>}
      <dl className="space-y-3 text-sm">{[['Bank', p.merchant.bankName], ['Account holder', p.merchant.accountHolder], ['Account number', p.merchant.accountNumber], ['IFSC', p.merchant.ifsc], ['UPI ID / VPA', p.merchant.vpa], ['MMID', p.merchant.mmid]].map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="flex items-start justify-between gap-2 break-all font-semibold"><span>{value}</span><button type="button" className="shrink-0 text-xs text-blue-700" aria-label={`Copy ${label}`} onClick={() => navigator.clipboard.writeText(value).then(() => toast.success(`${label} copied`)).catch(() => toast.error('Copy is unavailable; select and copy the value.'))}>Copy</button></dd></div>)}</dl>
    </section></div>
  </>;
}

function TransferForm({ payment, onSubmitted }) {
  const [f, setF] = useState({ utr: payment.utr || '', transactionNumber: payment.transactionNumber || '', method: payment.method || 'upi', payerName: payment.payerName || '', paidAt: '', note: '' });
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const input = (key) => ({ value: f[key], onChange: (e) => setF({ ...f, [key]: e.target.value }) });
  return <form className="space-y-3 border-t pt-4" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await post(`/payments/orders/${payment._id}/submit`, { ...f, paidAt: f.paidAt ? new Date(f.paidAt).toISOString() : undefined }); await onSubmitted(); toast.success('Reference submitted for admin verification'); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }}><h3 className="font-bold">Already paid? Submit your reference</h3>
    <Field label="Payment method">{(a) => <Select {...a} {...input('method')}><option value="upi">UPI</option><option value="bank">Bank transfer</option></Select>}</Field>
    <Field label="UTR / bank reference" hint="Enter at least one reference field.">{(a) => <Input {...a} {...input('utr')} maxLength={80} autoComplete="off" />}</Field><Field label="Transaction number (if different)">{(a) => <Input {...a} {...input('transactionNumber')} maxLength={80} autoComplete="off" />}</Field>
    <Field label="Payer name">{(a) => <Input {...a} {...input('payerName')} maxLength={120} />}</Field><Field label="Payment date & time (optional)">{(a) => <Input {...a} {...input('paidAt')} type="datetime-local" />}</Field><Field label="Note (optional)">{(a) => <Textarea {...a} {...input('note')} maxLength={1000} rows={2} />}</Field>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}<Button type="submit" loading={busy} disabled={!f.utr.trim() && !f.transactionNumber.trim()} className="w-full">Submit for verification</Button>
  </form>;
}

export function MyPayments() {
  const [page, setPage] = useState(1); const user = useAuthStore((s) => s.user);
  const query = useQuery({ queryKey: ['payments', userKey(user), page], queryFn: () => getEnvelope('/payments/orders', { page }), refetchInterval: 15000 });
  return <><PageTitle title="My payments" action={<Button to="/packages">Choose a plan</Button>} />{query.isError ? <ErrorState error={query.error} onRetry={query.refetch} /> : query.isPending ? <Skeleton className="h-64" /> : !query.data.data.length ? <EmptyState title="No payments yet" description="Choose a membership plan to pay using UPI or bank transfer." /> : <div className="space-y-3">{query.data.data.map((p) => <article key={p._id} className="card flex flex-wrap items-center justify-between gap-3 p-5"><div><h2 className="font-bold">{p.plan.name}</h2><p className="text-sm text-muted">{p.reference} · {formatPrice(p.amountMinor)}</p><p className="mt-1 text-sm">{labels[p.status]}</p></div><Button to={`/payments/${p._id}`} variant="outline">View payment</Button></article>)}</div>}{query.data && <Pagination page={page} totalPages={query.data.meta.totalPages} onChange={setPage} className="mt-4" />}</>;
}
