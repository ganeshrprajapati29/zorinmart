import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/format.dart';
import '../../data/models/json.dart';
import '../../data/providers.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';
import '../leads/leads_screen.dart';

const paymentStatusLabels = {
  'awaiting_payment': 'Awaiting payment', 'pending': 'Waiting for admin verification',
  'approving': 'Approval is being applied', 'approved': 'Approved — plan activated',
  'rejected': 'Needs correction', 'expired': 'Payment instructions expired',
};
String _errorText(Object error) => error is ApiException ? (error.details.isEmpty ? error.message : error.details.map((e) => e.message).join(' · ')) : 'Something went wrong. Please retry.';

final paymentQuoteProvider = FutureProvider.autoDispose.family<Json, String>((ref, planId) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get<Json>('/payments/plans/$planId', parse: asJson);
});
final paymentOrderProvider = FutureProvider.autoDispose.family<Json, String>((ref, id) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get<Json>('/payments/orders/$id', parse: asJson);
});
final paymentHistoryProvider = FutureProvider.autoDispose.family<Paged<Json>, int>((ref, page) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).getPage<Json>('/payments/orders', query: {'page': page}, item: asJson);
});

class PaymentCheckoutScreen extends ConsumerStatefulWidget {
  const PaymentCheckoutScreen({super.key, required this.planId});
  final String planId;
  @override
  ConsumerState<PaymentCheckoutScreen> createState() => _PaymentCheckoutScreenState();
}
class _PaymentCheckoutScreenState extends ConsumerState<PaymentCheckoutScreen> {
  bool busy = false;
  String? error;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Buy lead membership')),
    body: ref.watch(paymentQuoteProvider(widget.planId)).when(
      loading: () => const ListSkeleton(),
      error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(paymentQuoteProvider(widget.planId))),
      data: (q) {
        final plan = asJson(q['plan']); final quota = asJson(plan['leadQuota']);
        return ListView(padding: const EdgeInsets.all(Space.gutter), children: [
          Text(str(plan['name']), style: Theme.of(context).textTheme.titleLarge), const SizedBox(height: 12),
          Text('${intOf(quota['quantity']) + intOf(plan['freeLeads'])} leads / ${str(quota['period'], 'term')} · ${intOf(plan['durationDays'])} days'),
          const SizedBox(height: 16), Text('Plan: ${formatInr(intOf(plan['priceMinor']))}'),
          Text('GST (${plan['taxPercent']}%): ${formatInr(intOf(q['amountMinor']) - intOf(plan['priceMinor']))}'),
          Text('Total payable: ${formatInr(intOf(q['amountMinor']))}', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 16), const Text('Pay using UPI QR or bank transfer and submit the UTR / transaction number. Your plan starts after admin approval. Activation replaces your current plan and starts a fresh lead allowance.'),
          const SizedBox(height: 16), if (error != null) Text(error!, style: const TextStyle(color: Colors.red)),
          FilledButton(onPressed: busy ? null : () async {
            setState(() { busy = true; error = null; });
            try {
              final order = await ref.read(apiClientProvider).post<Json>('/payments/orders', body: {'planId': widget.planId}, parse: asJson);
              if (context.mounted) context.replace('/payments/${idOf(order)}');
            } catch (e) { if (mounted) setState(() => error = _errorText(e)); }
            finally { if (mounted) setState(() => busy = false); }
          }, child: Text(busy ? 'Preparing payment…' : 'Continue to payment')),
        ]);
      },
    ),
  );
}

class PaymentOrderScreen extends ConsumerStatefulWidget {
  const PaymentOrderScreen({super.key, required this.orderId});
  final String orderId;
  @override
  ConsumerState<PaymentOrderScreen> createState() => _PaymentOrderScreenState();
}
class _PaymentOrderScreenState extends ConsumerState<PaymentOrderScreen> with WidgetsBindingObserver {
  Timer? timer;
  String currentStatus = '';
  @override
  void initState() {
    super.initState(); WidgetsBinding.instance.addObserver(this);
    timer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (mounted && ['pending', 'approving'].contains(currentStatus)) ref.invalidate(paymentOrderProvider(widget.orderId));
    });
  }
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) ref.invalidate(paymentOrderProvider(widget.orderId));
  }
  @override
  void dispose() { timer?.cancel(); WidgetsBinding.instance.removeObserver(this); super.dispose(); }

  Future<void> openUpi(String uri) async {
    try { if (!await launchUrl(Uri.parse(uri), mode: LaunchMode.externalApplication)) throw StateError('No UPI app'); }
    catch (_) { if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not open a UPI app. Use the QR or copy the UPI ID.'))); }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Payment & activation'), actions: [IconButton(onPressed: () => ref.invalidate(paymentOrderProvider(widget.orderId)), icon: const Icon(Icons.refresh), tooltip: 'Refresh status')]),
    body: ref.watch(paymentOrderProvider(widget.orderId)).when(
      loading: () => const ListSkeleton(), error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(paymentOrderProvider(widget.orderId))),
      data: (p) {
        final plan = asJson(p['plan']); final bank = asJson(p['merchant']); currentStatus = str(p['status']);
        return RefreshIndicator(onRefresh: () => ref.refresh(paymentOrderProvider(widget.orderId).future), child: ListView(padding: const EdgeInsets.all(Space.gutter), physics: const AlwaysScrollableScrollPhysics(), children: [
          Text(str(plan['name']), style: Theme.of(context).textTheme.titleLarge),
          SelectableText(str(p['reference']), style: const TextStyle(color: AppColors.muted)), const SizedBox(height: 8),
          Text('${formatInr(intOf(p['amountMinor']))} including GST', style: Theme.of(context).textTheme.titleLarge),
          Card(child: Padding(padding: const EdgeInsets.all(14), child: Text(paymentStatusLabels[currentStatus] ?? currentStatus, style: const TextStyle(fontWeight: FontWeight.bold)))),
          if (str(p['reviewNote']).isNotEmpty) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text('Admin note: ${p['reviewNote']}')),
          if (currentStatus == 'approved') FilledButton(onPressed: () { ref.invalidate(memberLeadsProvider); context.push('/leads'); }, child: const Text('Open my leads')),
          if (['pending', 'approving'].contains(currentStatus)) const Text('Your reference is submitted. Lead access opens after the admin verifies the actual credit and approves this payment.'),
          if (str(p['utr']).isNotEmpty) SelectableText('UTR: ${p['utr']}'),
          if (str(p['transactionNumber']).isNotEmpty) SelectableText('Transaction: ${p['transactionNumber']}'),
          if (currentStatus == 'awaiting_payment' && str(p['qrDataUrl']).contains(',')) ...[
            const SizedBox(height: 12), Center(child: Image.memory(base64Decode(str(p['qrDataUrl']).split(',').last), width: 300, height: 300, semanticLabel: 'UPI payment QR for the exact order amount')),
            Center(child: Text('Scan and pay ${formatInr(intOf(p['amountMinor']))}')),
            FilledButton(onPressed: () => openUpi(str(p['upiUri'])), child: const Text('Open UPI app')),
          ],
          const SizedBox(height: 16), Text('Payment destination', style: Theme.of(context).textTheme.titleMedium),
          for (final pair in [('Bank', 'bankName'), ('Account holder', 'accountHolder'), ('Account number', 'accountNumber'), ('IFSC', 'ifsc'), ('UPI ID', 'vpa'), ('MMID', 'mmid')]) ListTile(contentPadding: EdgeInsets.zero, title: Text(pair.$1, style: const TextStyle(fontSize: 12, color: AppColors.muted)), subtitle: SelectableText(str(bank[pair.$2])), trailing: IconButton(tooltip: 'Copy ${pair.$1}', icon: const Icon(Icons.copy, size: 19), onPressed: () async {
            await Clipboard.setData(ClipboardData(text: str(bank[pair.$2])));
            if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${pair.$1} copied')));
          })),
          if (currentStatus == 'rejected') const Text('Correct the reference using the admin note. You can resubmit an already-paid order without paying again.'),
          if (currentStatus == 'expired') const Text('Generate new instructions before paying. If already paid, submit the transfer reference below for review.'),
          if (['awaiting_payment', 'rejected', 'expired'].contains(currentStatus)) _TransferForm(key: ValueKey('${widget.orderId}-${p['submissionVersion']}'), payment: p, onSubmitted: () { ref.invalidate(paymentOrderProvider(widget.orderId)); ref.invalidate(paymentHistoryProvider); }),
          TextButton(onPressed: () => context.push('/payments'), child: const Text('My payment history')),
        ]));
      },
    ),
  );
}

class _TransferForm extends ConsumerStatefulWidget {
  const _TransferForm({super.key, required this.payment, required this.onSubmitted});
  final Json payment;
  final VoidCallback onSubmitted;
  @override
  ConsumerState<_TransferForm> createState() => _TransferFormState();
}
class _TransferFormState extends ConsumerState<_TransferForm> {
  final form = GlobalKey<FormState>();
  late final TextEditingController utr;
  late final TextEditingController transaction;
  final payer = TextEditingController(); final note = TextEditingController();
  String method = 'upi'; bool busy = false; String? error;
  @override
  void initState() { super.initState(); utr = TextEditingController(text: str(widget.payment['utr'])); transaction = TextEditingController(text: str(widget.payment['transactionNumber'])); method = str(widget.payment['method'], 'upi'); }
  @override
  void dispose() { utr.dispose(); transaction.dispose(); payer.dispose(); note.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Form(key: form, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    const SizedBox(height: 16), Text('Already paid? Submit reference', style: Theme.of(context).textTheme.titleMedium), const SizedBox(height: 12),
    DropdownButtonFormField<String>(initialValue: method, decoration: const InputDecoration(labelText: 'Payment method'), items: const [DropdownMenuItem(value: 'upi', child: Text('UPI')), DropdownMenuItem(value: 'bank', child: Text('Bank transfer'))], onChanged: (value) => setState(() => method = value ?? 'upi')),
    const SizedBox(height: 12), TextFormField(controller: utr, maxLength: 80, decoration: const InputDecoration(labelText: 'UTR / bank reference'), validator: (_) => utr.text.trim().isEmpty && transaction.text.trim().isEmpty ? 'Enter a UTR or transaction number' : null),
    TextFormField(controller: transaction, maxLength: 80, decoration: const InputDecoration(labelText: 'Transaction number (if different)')),
    TextFormField(controller: payer, maxLength: 120, decoration: const InputDecoration(labelText: 'Payer name (optional)')),
    TextFormField(controller: note, maxLength: 1000, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'Note (optional)')),
    if (error != null) Text(error!, style: const TextStyle(color: Colors.red)),
    FilledButton(onPressed: busy ? null : () async {
      if (!form.currentState!.validate()) return;
      setState(() { busy = true; error = null; });
      try {
        await ref.read(apiClientProvider).post<Json>('/payments/orders/${idOf(widget.payment)}/submit', body: {'utr': utr.text.trim(), 'transactionNumber': transaction.text.trim(), 'method': method, 'payerName': payer.text.trim(), 'note': note.text.trim()}, parse: asJson);
        widget.onSubmitted();
      } catch (e) { if (mounted) setState(() => error = _errorText(e)); }
      finally { if (mounted) setState(() => busy = false); }
    }, child: Text(busy ? 'Submitting…' : 'Submit for verification')),
  ]));
}

class PaymentHistoryScreen extends ConsumerStatefulWidget {
  const PaymentHistoryScreen({super.key});
  @override
  ConsumerState<PaymentHistoryScreen> createState() => _PaymentHistoryScreenState();
}
class _PaymentHistoryScreenState extends ConsumerState<PaymentHistoryScreen> {
  int page = 1;
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('My payments')), body: ref.watch(paymentHistoryProvider(page)).when(
    loading: () => const ListSkeleton(), error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(paymentHistoryProvider(page))),
    data: (data) => RefreshIndicator(onRefresh: () => ref.refresh(paymentHistoryProvider(page).future), child: ListView(padding: const EdgeInsets.all(Space.gutter), physics: const AlwaysScrollableScrollPhysics(), children: [
      if (data.items.isEmpty) const EmptyState(compact: true, title: 'No payments yet', message: 'Choose a plan to pay using UPI or bank transfer.'),
      for (final p in data.items) Card(child: ListTile(title: Text(str(asJson(p['plan'])['name'])), subtitle: Text('${p['reference']}\n${formatInr(intOf(p['amountMinor']))} · ${paymentStatusLabels[str(p['status'])] ?? p['status']}'), isThreeLine: true, trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/payments/${idOf(p)}'))),
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [TextButton(onPressed: page > 1 ? () => setState(() => page -= 1) : null, child: const Text('Previous')), Text('$page / ${data.totalPages}'), TextButton(onPressed: data.hasNextPage ? () => setState(() => page += 1) : null, child: const Text('Next'))]),
      OutlinedButton(onPressed: () => context.push('/plans'), child: const Text('Choose a membership plan')),
    ])),
  ));
}
