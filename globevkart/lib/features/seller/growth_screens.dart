import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/format.dart';
import '../../data/models/json.dart';
import '../../data/providers.dart';
import '../../widgets/common.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';

String _errorText(Object error) => error is ApiException ? (error.details.isEmpty ? error.message : error.details.map((e) => e.message).join(' · ')) : 'Something went wrong. Please retry.';
final _mobile = RegExp(r'^[6-9]\d{9}$');

Future<void> _launch(BuildContext context, String url) async {
  if (!await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication) && context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('No app found to open this')));
  }
}

// ================================================================ My storefront

final storefrontProvider = FutureProvider.autoDispose<Json>((ref) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get<Json>('/seller/storefront', parse: asJson);
});

/// Seller chooses what dealers see on the supplier page (website + app) and the contact numbers.
class StorefrontSettingsScreen extends ConsumerWidget {
  const StorefrontSettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
        appBar: AppBar(title: const Text('My storefront')),
        body: ref.watch(storefrontProvider).when(
              loading: () => const FullScreenLoader(),
              error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(storefrontProvider)),
              data: (d) => _StorefrontForm(data: d),
            ),
      );
}

class _StorefrontForm extends ConsumerStatefulWidget {
  const _StorefrontForm({required this.data});
  final Json data;
  @override
  ConsumerState<_StorefrontForm> createState() => _StorefrontFormState();
}

class _StorefrontFormState extends ConsumerState<_StorefrontForm> {
  late final Map<String, bool> _display = asJson(widget.data['display']).map((k, v) => MapEntry(k, v == true));
  late final Map<String, TextEditingController> _contact = {
    for (final k in ['phone', 'whatsapp', 'email', 'website']) k: TextEditingController(text: str(asJson(widget.data['contact'])[k])),
  };
  bool _busy = false;

  @override
  void dispose() {
    for (final c in _contact.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    for (final k in ['phone', 'whatsapp']) {
      final v = _contact[k]!.text.trim();
      if (v.isNotEmpty && !_mobile.hasMatch(v)) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${k == 'phone' ? 'Call' : 'WhatsApp'} number: enter 10 digits')));
        return;
      }
    }
    setState(() => _busy = true);
    try {
      await ref.read(apiClientProvider).patch<Json>('/seller/storefront', body: {
        'display': _display,
        'contact': {for (final e in _contact.entries) e.key: e.value.text.trim()},
      }, parse: asJson);
      ref.invalidate(storefrontProvider);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Saved — dealers see the changes now')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sections = asJson(widget.data['sections']);
    final status = asJson(widget.data['status']);
    final subscribed = status['subscriber'] == true;
    final t = Theme.of(context).textTheme;
    return ListView(padding: const EdgeInsets.all(Space.gutter), children: [
      NoticeCard(
        icon: subscribed ? LucideIcons.badgeCheck : LucideIcons.info,
        color: subscribed ? AppColors.success : AppColors.navy,
        background: subscribed ? AppColors.successSoft : AppColors.surface,
        message: subscribed
            ? '${status['kind'] == 'trial' ? 'Free trial' : 'Membership'} active${dateOf(status['until']) != null ? ' until ${formatDate(dateOf(status['until']))}' : ''} — dealers see your Call and WhatsApp buttons.'
            : 'Dealers can send enquiries. Call and WhatsApp buttons appear with an active membership.',
      ),
      const SizedBox(height: Space.md),
      OutlinedButton.icon(onPressed: () => context.push('/supplier/${str(widget.data['slug'])}'), icon: const Icon(LucideIcons.externalLink, size: 16), label: const Text('View my supplier page')),
      const SizedBox(height: Space.md),
      Text('Show on my profile', style: t.titleMedium),
      for (final e in sections.entries)
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          value: _display[e.key] ?? false,
          onChanged: (v) => setState(() => _display[e.key] = v),
          title: Text(str(asJson(e.value)['label'])),
          subtitle: Text(str(asJson(e.value)['hint']), style: const TextStyle(fontSize: 12)),
        ),
      const SizedBox(height: Space.md),
      Text('Contact buttons', style: t.titleMedium),
      const SizedBox(height: Space.sm),
      for (final (k, label, type) in [('phone', 'Call number', TextInputType.phone), ('whatsapp', 'WhatsApp number', TextInputType.phone), ('email', 'Business email', TextInputType.emailAddress), ('website', 'Website (https://…)', TextInputType.url)])
        Padding(
          padding: const EdgeInsets.only(bottom: Space.sm),
          child: TextField(controller: _contact[k], keyboardType: type, decoration: InputDecoration(labelText: label)),
        ),
      const SizedBox(height: Space.sm),
      Text('Photos, videos and address can be edited in Seller Hub on the website.', style: t.bodySmall),
      const SizedBox(height: Space.md),
      FilledButton(onPressed: _busy ? null : _save, child: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('Save changes')),
    ]);
  }
}

// ================================================================ Facebook leads

const _orderStatus = {
  'awaiting_payment': 'Awaiting payment', 'payment_submitted': 'Payment under review', 'active': 'Active — receiving leads',
  'completed': 'Completed', 'rejected': 'Payment not verified', 'cancelled': 'Cancelled',
};

final leadOfferProvider = FutureProvider.autoDispose<Json>((ref) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get<Json>('/lead-packs', parse: asJson);
});
final leadOrdersProvider = FutureProvider.autoDispose<List<Json>>((ref) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get<List<Json>>('/lead-orders', parse: asJsonList);
});
final leadOrderProvider = FutureProvider.autoDispose.family<Json, String>((ref, id) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get<Json>('/lead-orders/$id', parse: asJson);
});

class FacebookLeadsScreen extends ConsumerStatefulWidget {
  const FacebookLeadsScreen({super.key});
  @override
  ConsumerState<FacebookLeadsScreen> createState() => _FacebookLeadsScreenState();
}

class _FacebookLeadsScreenState extends ConsumerState<FacebookLeadsScreen> {
  String? _pack;
  final Set<String> _categories = {};
  bool _busy = false;

  Future<void> _buy() async {
    if (_pack == null) return;
    setState(() => _busy = true);
    try {
      final order = await ref.read(apiClientProvider).post<Json>('/lead-orders', body: {'packKey': _pack, 'categoryIds': _categories.toList()}, parse: asJson);
      ref.invalidate(leadOrdersProvider);
      if (mounted) context.push('/seller/facebook-leads/${idOf(order)}');
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final cats = ref.watch(categoriesProvider).value ?? const [];
    return Scaffold(
      appBar: AppBar(title: const Text('Buy Facebook leads')),
      body: ref.watch(leadOfferProvider).when(
            loading: () => const FullScreenLoader(),
            error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(leadOfferProvider)),
            data: (o) => RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(leadOfferProvider);
                ref.invalidate(leadOrdersProvider);
              },
              child: ListView(padding: const EdgeInsets.all(Space.gutter), children: [
                Text(str(o['description']), style: t.bodyMedium?.copyWith(height: 1.5)),
                const SizedBox(height: Space.md),
                if (o['enabled'] != true)
                  const NoticeCard(icon: LucideIcons.pause, color: AppColors.navy, background: AppColors.surface, message: 'New lead packs are paused. Existing orders keep receiving leads.')
                else ...[
                  Text('1. Choose a pack', style: t.titleMedium),
                  const SizedBox(height: Space.sm),
                  for (final p in asJsonList(o['packs']))
                    Card(
                      margin: const EdgeInsets.only(bottom: Space.sm),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: BorderSide(color: _pack == str(p['key']) ? AppColors.accentText : AppColors.line, width: _pack == str(p['key']) ? 2 : 1)),
                      child: ListTile(
                        onTap: () => setState(() => _pack = str(p['key'])),
                        leading: Icon(_pack == str(p['key']) ? LucideIcons.circleCheck : LucideIcons.circle, color: AppColors.accentText),
                        title: Text('${str(p['name'])} — ${intOf(p['leads'])} leads', style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Text('${formatInr(intOf(p['priceMinor']))} + ${p['taxPercent']}% GST = ${formatInr(intOf(p['amountMinor']))}'),
                      ),
                    ),
                  const SizedBox(height: Space.sm),
                  Text('2. Categories (optional)', style: t.titleMedium),
                  const SizedBox(height: Space.sm),
                  Wrap(spacing: 6, runSpacing: 6, children: [
                    for (final c in cats)
                      FilterChip(
                        label: Text(c.name),
                        selected: _categories.contains(c.id),
                        onSelected: (v) => setState(() => v ? _categories.add(c.id) : _categories.remove(c.id)),
                      ),
                  ]),
                  const SizedBox(height: Space.md),
                  FilledButton(onPressed: _pack == null || _busy ? null : _buy, child: const Text('3. Continue to payment')),
                ],
                const SizedBox(height: Space.lg),
                Text('My lead orders', style: t.titleMedium),
                const SizedBox(height: Space.sm),
                ref.watch(leadOrdersProvider).when(
                      loading: () => const Padding(padding: EdgeInsets.all(Space.lg), child: Center(child: CircularProgressIndicator())),
                      error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(leadOrdersProvider)),
                      data: (rows) => rows.isEmpty
                          ? const EmptyState(compact: true, title: 'No lead packs yet', message: 'Buy a pack above — leads appear here with name, phone and requirement.')
                          : Column(children: [
                              for (final r in rows)
                                Card(
                                  margin: const EdgeInsets.only(bottom: Space.sm),
                                  child: ListTile(
                                    onTap: () => context.push('/seller/facebook-leads/${idOf(r)}'),
                                    title: Text('${str(r['packName'])} — ${intOf(r['quantity'])} leads', style: const TextStyle(fontWeight: FontWeight.w700)),
                                    subtitle: Text('${_orderStatus[str(r['status'])] ?? str(r['status'])} · ${formatInr(intOf(r['amountMinor']))}'),
                                    trailing: Text('${intOf(r['delivered'])}/${intOf(r['quantity'])}', style: const TextStyle(fontWeight: FontWeight.w700)),
                                  ),
                                ),
                            ]),
                    ),
              ]),
            ),
          ),
    );
  }
}

class LeadOrderScreen extends ConsumerStatefulWidget {
  const LeadOrderScreen({super.key, required this.orderId});
  final String orderId;
  @override
  ConsumerState<LeadOrderScreen> createState() => _LeadOrderScreenState();
}

class _LeadOrderScreenState extends ConsumerState<LeadOrderScreen> {
  final _utr = TextEditingController();
  String _method = 'upi';
  bool _busy = false;

  @override
  void dispose() {
    _utr.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_utr.text.trim().length < 6) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter the UTR / transaction reference')));
      return;
    }
    setState(() => _busy = true);
    try {
      await ref.read(apiClientProvider).post<Json>('/lead-orders/${widget.orderId}/submit', body: {'method': _method, 'utr': _utr.text.trim()}, parse: asJson);
      ref.invalidate(leadOrderProvider(widget.orderId));
      ref.invalidate(leadOrdersProvider);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Payment submitted. Leads start once it is verified.')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Lead order')),
      body: ref.watch(leadOrderProvider(widget.orderId)).when(
            loading: () => const FullScreenLoader(),
            error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(leadOrderProvider(widget.orderId))),
            data: (o) {
              final status = str(o['status']);
              final m = asJson(o['merchant']);
              final qr = str(o['qrDataUrl']);
              return RefreshIndicator(
                onRefresh: () async => ref.invalidate(leadOrderProvider(widget.orderId)),
                child: ListView(padding: const EdgeInsets.all(Space.gutter), children: [
                  Text('${str(o['packName'])} — ${intOf(o['quantity'])} leads', style: t.titleLarge),
                  Text('${str(o['reference'])} · ${formatInr(intOf(o['amountMinor']))} incl. GST', style: t.bodySmall),
                  const SizedBox(height: Space.sm),
                  Text(_orderStatus[status] ?? status, style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.accentText)),
                  if (status == 'rejected' && str(o['reviewNote']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(str(o['reviewNote']), style: const TextStyle(color: Colors.red))),
                  if (status == 'awaiting_payment' || status == 'rejected') ...[
                    if (qr.contains(',')) ...[
                      const SizedBox(height: Space.md),
                      Center(child: Image.memory(base64Decode(qr.split(',').last), width: 240, height: 240, semanticLabel: 'UPI payment QR')),
                    ],
                    const SizedBox(height: Space.sm),
                    FilledButton.icon(onPressed: () => _launch(context, str(o['upiUri'])), icon: const Icon(LucideIcons.smartphone, size: 18), label: Text('Pay ${formatInr(intOf(o['amountMinor']))} with UPI app')),
                    const SizedBox(height: Space.md),
                    for (final (k, v) in [('Bank', m['bankName']), ('Account holder', m['accountHolder']), ('Account number', m['accountNumber']), ('IFSC', m['ifsc']), ('UPI ID', m['vpa'])])
                      Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('$k: ${str(v)}', style: const TextStyle(fontSize: 13))),
                    const SizedBox(height: Space.md),
                    Text('After paying, enter the UTR / transaction reference', style: t.titleSmall),
                    const SizedBox(height: Space.sm),
                    SegmentedButton<String>(
                      segments: const [ButtonSegment(value: 'upi', label: Text('UPI')), ButtonSegment(value: 'bank', label: Text('Bank transfer'))],
                      selected: {_method},
                      onSelectionChanged: (v) => setState(() => _method = v.first),
                    ),
                    const SizedBox(height: Space.sm),
                    TextField(controller: _utr, decoration: const InputDecoration(labelText: 'UTR / transaction reference')),
                    const SizedBox(height: Space.sm),
                    FilledButton(onPressed: _busy ? null : _submit, child: const Text('I have paid — submit')),
                  ],
                  if (status == 'payment_submitted')
                    const Padding(padding: EdgeInsets.only(top: Space.md), child: NoticeCard(icon: LucideIcons.hourglass, color: AppColors.navy, background: AppColors.surface, message: 'Our team verifies the payment within one working day. Leads start arriving right after.')),
                  if (status == 'active' || status == 'completed') ...[
                    const SizedBox(height: Space.md),
                    Text('${intOf(o['delivered'])} of ${intOf(o['quantity'])} leads delivered', style: t.titleMedium),
                    const SizedBox(height: Space.sm),
                    if (asJsonList(o['leads']).isEmpty) const EmptyState(compact: true, title: 'Leads are on the way', message: 'Matching Facebook leads appear here as soon as they come in.'),
                    for (final l in asJsonList(o['leads']))
                      Card(
                        margin: const EdgeInsets.only(bottom: Space.sm),
                        child: Padding(
                          padding: const EdgeInsets.all(Space.sm),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(str(l['title']), style: const TextStyle(fontWeight: FontWeight.w700)),
                            Text('${str(asJson(l['contact'])['name'])} · ${[str(l['city']), str(l['state'])].where((x) => x.isNotEmpty).join(', ')}', style: const TextStyle(fontSize: 12.5, color: AppColors.muted)),
                            const SizedBox(height: 6),
                            Row(children: [
                              OutlinedButton.icon(onPressed: () => _launch(context, 'tel:+91${str(asJson(l['contact'])['phone'])}'), icon: const Icon(LucideIcons.phone, size: 16), label: const Text('Call')),
                              const SizedBox(width: 8),
                              OutlinedButton.icon(onPressed: () => _launch(context, 'https://wa.me/91${str(asJson(l['contact'])['phone'])}'), icon: const Icon(LucideIcons.messageCircle, size: 16), label: const Text('WhatsApp')),
                            ]),
                          ]),
                        ),
                      ),
                  ],
                ]),
              );
            },
          ),
    );
  }
}
