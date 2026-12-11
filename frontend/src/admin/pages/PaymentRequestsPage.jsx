import { useCallback, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi } from '@/admin/adminApi';
import { AdminHeader, Panel } from '@/admin/components/AdminUI';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { formatDate, formatPrice } from '@/lib/formatters';

export function PaymentRequestsPage() {
  const [filters, setFilters] = useState({ status: 'pending', q: '', page: 1 }); const [review, setReview] = useState(null);
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['admin', 'payment-requests', filters], queryFn: () => adminApi.list('/payment-requests', filters), placeholderData: keepPreviousData, refetchInterval: 15000 });
  return <>
    <AdminHeader title="Manual payment approvals" description="Match the submitted UTR / transaction number against the actual credit in the company's bank account. Approval activates the selected plan and its lead allowance." actions={<><Button to="/admin/subscriptions" variant="outline">Subscriptions</Button><Button to="/admin/payment-records" variant="outline">Other payment records</Button></>} />
    <Panel><div className="mb-4 flex flex-wrap gap-3"><Select className="w-56" aria-label="Payment status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}><option value="">All statuses</option>{['pending', 'approving', 'approved', 'rejected', 'awaiting_payment', 'expired'].map((status) => <option key={status}>{status}</option>)}</Select><Input className="max-w-sm" aria-label="Search payments" placeholder="Order reference, UTR, transaction or plan" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value, page: 1 })} /></div>
      {query.isError ? <ErrorState error={query.error} onRetry={query.refetch} /> : query.isPending ? <Skeleton className="h-64" /> : !query.data.data.length ? <EmptyState title="No matching payment requests" /> : <div className="space-y-4">{query.data.data.map((p) => <article key={p._id} className="rounded-xl border p-4">
        <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-bold">{p.plan.name} · {formatPrice(p.amountMinor)} including GST</h2><p className="text-sm">{p.userId?.name || 'Deleted member'} · {p.userId?.email} · {p.userId?.phone}</p><p className="mt-1 text-xs text-gray-500">{p.reference} · {p.status} · {formatDate(p.submittedAt || p.createdAt)}</p></div>{['pending', 'approving'].includes(p.status) && <div className="flex gap-2"><Button size="sm" onClick={() => setReview({ payment: p, action: 'approve' })}>{p.status === 'approving' ? 'Retry activation' : 'Verify & approve'}</Button>{p.status === 'pending' && <Button size="sm" variant="outline" onClick={() => setReview({ payment: p, action: 'reject' })}>Reject</Button>}</div>}</div>
        <div className="mt-3 grid gap-2 rounded-lg bg-gray-50 p-3 text-sm sm:grid-cols-2"><p>Method: <strong>{p.method || 'Not submitted'}</strong></p><p>Payer: <strong>{p.payerName || '—'}</strong></p><p className="break-all">UTR: <strong>{p.utr || '—'}</strong></p><p className="break-all">Transaction: <strong>{p.transactionNumber || '—'}</strong></p>{p.paidAt && <p>Claimed payment time: {formatDate(p.paidAt)}</p>}<p>Destination: {p.merchant.bankName} · {p.merchant.accountNumber} · {p.merchant.ifsc}</p><p className="break-all">UPI: {p.merchant.vpa}</p></div>
        {p.note && <p className="mt-2 text-sm">Customer note: {p.note}</p>}{p.reviewNote && <p className="mt-2 text-sm">Review: {p.reviewNote}</p>}
        {!!p.submissions?.length && <details className="mt-3 text-xs text-gray-600"><summary className="cursor-pointer font-semibold">Submission and review history</summary>{p.submissions.map((s, i) => <p className="mt-2 break-all" key={i}>{formatDate(s.submittedAt)} · {s.method} · {s.utr || 'No UTR'} · {s.transactionNumber || 'No transaction number'} · {s.note}</p>)}{p.reviews?.map((r, i) => <p className="mt-2" key={`review-${i}`}>{formatDate(r.at)} · {r.action} · {r.note}</p>)}</details>}
      </article>)}</div>}
      {query.data && <Pagination page={filters.page} totalPages={query.data.meta.totalPages} onChange={(page) => setFilters({ ...filters, page })} className="mt-4" />}
    </Panel>
    {review && <ReviewPayment value={review} onClose={() => setReview(null)} onSaved={async () => { setReview(null); await qc.invalidateQueries({ queryKey: ['admin'] }); }} />}
  </>;
}

function ReviewPayment({ value: { payment, action }, onClose, onSaved }) {
  const exact = (payment.amountMinor / 100).toFixed(2).replace(/.00$/, '');
  const [amount, setAmount] = useState(''); const [verified, setVerified] = useState(false); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const approving = action === 'approve';
  return <Modal open onClose={close} title={approving ? 'Verify bank credit & activate plan' : 'Reject payment reference'}><form className="space-y-4" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await adminApi.post(`/payment-requests/${payment._id}/${action}`, approving ? { receivedAmount: Number(amount), referenceVerified: verified, note } : { reason: note }); await onSaved(); toast.success(approving ? 'Payment approved; member plan activated' : 'Payment rejected with reason'); } catch (err) { setError(err.details?.map((d) => d.message).join(' · ') || err.message); } finally { setBusy(false); }
  }}>
    <p className="text-sm">{payment.reference} · {payment.userId?.name} · <strong>₹{exact}</strong> including GST</p><p className="break-all text-sm">UTR: {payment.utr || '—'}<br />Transaction: {payment.transactionNumber || '—'}</p>
    {approving && <><Field label="Amount actually credited (INR)" required hint={`Order total ₹${exact}. A difference under ₹1 (paise rounding by the bank) is accepted.`}>{(a) => <Input {...a} type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field><label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={verified} onChange={(e) => setVerified(e.target.checked)} className="mt-1" /><span>I matched this reference, amount and destination against the bank / UPI statement. Activate this member's selected plan and start its fresh allowance.</span></label></>}
    <Field label={approving ? 'Review note (optional)' : 'Reason shown to customer'} required={!approving}>{(a) => <Textarea {...a} required={!approving} minLength={!approving ? 3 : undefined} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}<Button type="submit" loading={busy} disabled={approving && !verified} className="w-full">{approving ? 'Approve payment & activate leads' : 'Reject with reason'}</Button>
  </form></Modal>;
}
