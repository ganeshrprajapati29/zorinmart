import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/format.dart';
import '../../data/models/json.dart';
import '../../data/providers.dart';
import '../../widgets/common.dart';
import '../../widgets/form_fields.dart';
import '../../widgets/location_fields.dart';
import '../../widgets/net_image.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';

String _err(Object e) => e is ApiException ? (e.details.isEmpty ? e.message : e.details.map((d) => d.message).join(' · ')) : 'Something went wrong. Please retry.';
void _toast(BuildContext context, String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

const orderStatusText = {
  'pending_payment': 'Awaiting payment', 'payment_review': 'Payment under review', 'confirmed': 'Confirmed', 'packed': 'Packed',
  'shipped': 'Shipped', 'delivered': 'Delivered', 'cancelled': 'Cancelled',
};
const _steps = ['pending_payment', 'payment_review', 'confirmed', 'packed', 'shipped', 'delivered'];

// ---------------------------------------------------------------- providers

final cartProvider = FutureProvider.autoDispose<Json>((ref) async {
  final uid = ref.watch(authProvider.select((s) => s.user?.id));
  if (uid == null) return const {'items': [], 'count': 0, 'totalMinor': 0};
  return ref.watch(apiClientProvider).get<Json>('/cart', parse: asJson);
});
final ordersProvider = FutureProvider.autoDispose<List<Json>>((ref) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get<List<Json>>('/orders', query: {'limit': 50}, parse: asJsonList);
});
final orderProvider = FutureProvider.autoDispose.family<Json, String>((ref, id) => ref.watch(apiClientProvider).get<Json>('/orders/$id', parse: asJson));
final checkoutProvider = FutureProvider.autoDispose.family<Json, String>((ref, id) => ref.watch(apiClientProvider).get<Json>('/checkouts/$id', parse: asJson));
final sellerOrdersProvider = FutureProvider.autoDispose.family<List<Json>, String>((ref, status) =>
    ref.watch(apiClientProvider).get<List<Json>>('/seller/orders', query: {'limit': 50, if (status.isNotEmpty) 'status': status}, parse: asJsonList));
final sellerOrderProvider = FutureProvider.autoDispose.family<Json, String>((ref, id) => ref.watch(apiClientProvider).get<Json>('/seller/orders/$id', parse: asJson));

// ---------------------------------------------------------------- shared widgets

class OrderStatusChip extends StatelessWidget {
  const OrderStatusChip(this.status, {super.key, this.refund});
  final String status;
  final String? refund;
  @override
  Widget build(BuildContext context) {
    final done = status == 'delivered';
    final bad = status == 'cancelled';
    final label = refund == 'refunded' ? 'Refunded' : '${orderStatusText[status] ?? status}${refund == 'pending' ? ' · refund due' : ''}';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: done ? AppColors.successSoft : bad ? const Color(0xFFFDECEC) : const Color(0xFFEAF1FF), borderRadius: BorderRadius.circular(20)),
      child: Text(label, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: done ? AppColors.success : bad ? Colors.red.shade700 : AppColors.navy)),
    );
  }
}

class _Timeline extends StatelessWidget {
  const _Timeline(this.order);
  final Json order;

  static const _track = [
    ('pending_payment', 'Order Placed'),
    ('confirmed', 'Confirmed'),
    ('packed', 'Packed'),
    ('shipped', 'Out for Delivery'),
    ('delivered', 'Delivered'),
  ];

  @override
  Widget build(BuildContext context) {
    final status = str(order['status']);
    final events = asJsonList(order['timeline']);
    if (status == 'cancelled') {
      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final e in events.reversed)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Text('${orderStatusText[str(e['status'])] ?? str(e['status'])} · ${formatDate(dateOf(e['at']))}', style: const TextStyle(fontSize: 13)),
          ),
      ]);
    }
    final idx = _steps.indexOf(status);
    DateTime? when(String s) => events.where((e) => str(e['status']) == s).map((e) => dateOf(e['at'])).whereType<DateTime>().firstOrNull;
    return Column(children: [
      for (var i = 0; i < _track.length; i++)
        Builder(builder: (context) {
          final stepIdx = _steps.indexOf(_track[i].$1);
          final done = stepIdx <= idx;
          final at = when(_track[i].$1) ?? (i == 0 ? dateOf(order['createdAt']) : null);
          return IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Column(children: [
                Container(
                  width: 24,
                  height: 24,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: done ? AppColors.success : Colors.white, border: Border.all(color: done ? AppColors.success : AppColors.line, width: 2)),
                  child: done ? const Icon(Icons.check, size: 14, color: Colors.white) : null,
                ),
                if (i < _track.length - 1) Expanded(child: Container(width: 2, color: stepIdx < idx ? AppColors.success : AppColors.line)),
              ]),
              const SizedBox(width: 12),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 18),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(_track[i].$2, style: TextStyle(fontWeight: FontWeight.w700, color: done ? AppColors.success : AppColors.slate)),
                    if (at != null) Text(formatDate(at), style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                  ]),
                ),
              ),
            ]),
          );
        }),
    ]);
  }
}

/// Dispatch docket / LR photos and paperwork numbers.
class _Docket extends StatelessWidget {
  const _Docket(this.shipment);
  final Json shipment;
  @override
  Widget build(BuildContext context) {
    final images = strList(shipment['docketImages']);
    final numbers = [if (str(shipment['invoiceNumber']).isNotEmpty) 'Invoice ${str(shipment['invoiceNumber'])}', if (str(shipment['ewayBill']).isNotEmpty) 'E-way bill ${str(shipment['ewayBill'])}'];
    if (images.isEmpty && numbers.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (numbers.isNotEmpty) Text(numbers.join(' · '), style: const TextStyle(fontSize: 12.5)),
        if (images.isNotEmpty)
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final u in images)
              GestureDetector(
                onTap: () => showDialog<void>(context: context, builder: (_) => Dialog(child: InteractiveViewer(child: NetImage(u)))),
                child: SizedBox(width: 72, height: 72, child: ClipRRect(borderRadius: BorderRadius.circular(8), child: NetImage(u, fit: BoxFit.cover))),
              ),
          ]),
      ]),
    );
  }
}

class _Items extends StatelessWidget {
  const _Items(this.items);
  final List<Json> items;
  @override
  Widget build(BuildContext context) => Column(children: [
        for (final i in items)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(width: 56, height: 56, child: ClipRRect(borderRadius: BorderRadius.circular(8), child: NetImage(i['image'] as String?, fit: BoxFit.cover))),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(str(i['title']), style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text(str(i['optionLabel']), style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                  Text('${intOf(i['quantity'])} × ${formatInr(intOf(i['unitPriceMinor']))} = ${formatInr(intOf(i['lineTotalMinor']))}', style: const TextStyle(fontSize: 13)),
                  if (asJsonList(i['specs']).isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(asJsonList(i['specs']).map((s) => '${str(s['label'])}: ${str(s['value'])}').join(' · '), style: const TextStyle(fontSize: 11.5, color: AppColors.muted)),
                    ),
                ]),
              ),
            ]),
          ),
      ]);
}

String _address(Json a) => [
      '${str(a['name'])} · +91 ${str(a['phone'])}',
      if (str(a['businessName']).isNotEmpty) str(a['businessName']),
      [str(a['line1']), str(a['line2']), str(a['landmark'])].where((x) => x.isNotEmpty).join(', '),
      '${str(a['city'])}, ${str(a['state'])} – ${str(a['pincode'])}',
      if (str(a['gstin']).isNotEmpty) 'GSTIN ${str(a['gstin'])}',
    ].join('\n');

Widget _card(Widget child) => Container(
      margin: const EdgeInsets.only(bottom: Space.md),
      padding: const EdgeInsets.all(Space.md),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
      child: child,
    );

// ---------------------------------------------------------------- add to cart sheet

/// Option + quantity picker opened from the product page. [buyNow] goes straight to the cart.
Future<void> showBuySheet(BuildContext context, WidgetRef ref, {required String productId, required List<Json> options, required bool buyNow, required String from}) async {
  if (!ref.read(authProvider).isSignedIn) {
    context.push(Uri(path: '/login', queryParameters: {'from': from}).toString());
    return;
  }
  await showModalBottomSheet<void>(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => _BuySheet(productId: productId, options: options, buyNow: buyNow));
}

class _BuySheet extends ConsumerStatefulWidget {
  const _BuySheet({required this.productId, required this.options, required this.buyNow});
  final String productId;
  final List<Json> options;
  final bool buyNow;
  @override
  ConsumerState<_BuySheet> createState() => _BuySheetState();
}

class _BuySheetState extends ConsumerState<_BuySheet> {
  late Json _opt = widget.options.first;
  late int _qty = intOf(_opt['moq'], 1);
  bool _busy = false;

  Future<void> _go() async {
    setState(() => _busy = true);
    try {
      await ref.read(apiClientProvider).post<Json>('/cart/items', body: {'productId': widget.productId, 'optionKey': str(_opt['key']), 'quantity': _qty}, parse: asJson);
      ref.invalidate(cartProvider);
      if (!mounted) return;
      Navigator.pop(context);
      if (widget.buyNow) {
        context.push('/cart');
      } else {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: const Text('Added to cart'), action: SnackBarAction(label: 'VIEW CART', onPressed: () => context.push('/cart'))));
      }
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final moq = intOf(_opt['moq'], 1);
    final price = intOf(_opt['priceMinor']);
    return Padding(
      padding: EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, MediaQuery.viewInsetsOf(context).bottom + Space.lg),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(widget.buyNow ? 'Buy now' : 'Add to cart', style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: Space.sm),
        if (widget.options.length > 1)
          ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.4),
            child: ListView(shrinkWrap: true, children: [
              for (final o in widget.options)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  selected: str(o['key']) == str(_opt['key']),
                  leading: Icon(str(o['key']) == str(_opt['key']) ? LucideIcons.circleCheck : LucideIcons.circle, color: AppColors.accentText),
                  onTap: () => setState(() {
                    _opt = o;
                    if (_qty < intOf(o['moq'], 1)) _qty = intOf(o['moq'], 1);
                  }),
                  title: Text(str(o['label']), style: const TextStyle(fontSize: 13.5)),
                  trailing: Text(formatInr(intOf(o['priceMinor'])), style: const TextStyle(fontWeight: FontWeight.w800)),
                ),
            ]),
          ),
        const SizedBox(height: Space.sm),
        Row(children: [
          Text('Quantity (min $moq)', style: const TextStyle(color: AppColors.muted)),
          const Spacer(),
          IconButton.outlined(onPressed: _qty > moq ? () => setState(() => _qty--) : null, icon: const Icon(LucideIcons.minus, size: 18)),
          SizedBox(width: 48, child: Text('$_qty', textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),
          IconButton.outlined(onPressed: () => setState(() => _qty++), icon: const Icon(LucideIcons.plus, size: 18)),
        ]),
        const SizedBox(height: Space.sm),
        Text('Total ${formatInr(price * _qty)}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.navy)),
        const SizedBox(height: Space.md),
        BusyButton(label: widget.buyNow ? 'Buy now' : 'Add to cart', icon: widget.buyNow ? LucideIcons.zap : LucideIcons.shoppingCart, busy: _busy, onPressed: _go),
      ]),
    );
  }
}

/// Cart icon with item count for app bars.
class CartAction extends ConsumerWidget {
  const CartAction({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final n = intOf(ref.watch(cartProvider).value?['count']);
    return IconButton(
      tooltip: 'Cart',
      onPressed: () => context.push('/cart'),
      icon: Badge(isLabelVisible: n > 0, label: Text(n > 99 ? '99+' : '$n'), child: const Icon(LucideIcons.shoppingCart)),
    );
  }
}

// ---------------------------------------------------------------- cart

/// Design: "Cart Screen" — item cards with quantity stepper, price details and an orange Proceed to Checkout.
class CartScreen extends ConsumerStatefulWidget {
  const CartScreen({super.key});
  @override
  ConsumerState<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends ConsumerState<CartScreen> {
  String? _busy;

  Future<void> _act(String id, Future<void> Function() fn) async {
    setState(() => _busy = id);
    try {
      await fn();
      ref.invalidate(cartProvider);
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _clearAll(List<Json> items) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Clear your cart?'),
        content: const Text('All items will be removed from your cart.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Keep items')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: AppColors.error), onPressed: () => Navigator.pop(c, true), child: const Text('Clear all')),
        ],
      ),
    );
    if (ok != true) return;
    final api = ref.read(apiClientProvider);
    await _act('all', () async {
      for (final l in items) {
        await api.delete('/cart/items/${idOf(l)}');
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final api = ref.read(apiClientProvider);
    final cart = ref.watch(cartProvider).value;
    final cartItems = cart == null ? const <Json>[] : asJsonList(cart['items']);
    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        title: const Text('My Cart'),
        actions: [
          if (cartItems.isNotEmpty)
            TextButton(onPressed: _busy != null ? null : () => _clearAll(cartItems), style: TextButton.styleFrom(foregroundColor: AppColors.error), child: const Text('Clear All')),
        ],
      ),
      body: ref.watch(cartProvider).when(
            loading: () => const FullScreenLoader(),
            error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(cartProvider)),
            data: (c) {
              final items = asJsonList(c['items']);
              if (items.isEmpty) {
                return EmptyState(illustration: 'empty-cart', title: 'Your cart is empty', message: 'Add products you love and they will show up here.', actionLabel: 'Start Shopping', action: () => context.go('/home'));
              }
              final total = intOf(c['totalMinor']);
              return ListView(padding: const EdgeInsets.all(Space.gutter), children: [
                for (final l in items)
                  _card(Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    InkWell(
                      onTap: l['slug'] == null ? null : () => context.push('/product/${l['slug']}'),
                      child: SizedBox(width: 84, height: 84, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: NetImage(l['image'] as String?, fit: BoxFit.cover))),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(str(l['title']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, height: 1.3)),
                        if (str(l['optionLabel']).isNotEmpty && str(l['optionLabel']) != 'Standard') Text(str(l['optionLabel']), style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                        Text('Sold by ${str(asJson(l['seller'])['name'], '—')}', style: const TextStyle(fontSize: 11.5, color: AppColors.muted)),
                        const SizedBox(height: 4),
                        if (l['unitPriceMinor'] != null) Text(formatInr(intOf(l['unitPriceMinor'])), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                        if (str(l['problem']).isNotEmpty) Text(str(l['problem']), style: const TextStyle(color: AppColors.error, fontSize: 12.5)),
                        const SizedBox(height: 6),
                        Row(children: [
                          _Stepper(
                            value: intOf(l['quantity']),
                            onMinus: _busy == idOf(l) || intOf(l['quantity']) <= intOf(l['moq'], 1)
                                ? null
                                : () => _act(idOf(l), () => api.patch('/cart/items/${idOf(l)}', body: {'quantity': intOf(l['quantity']) - 1})),
                            onPlus: _busy == idOf(l) ? null : () => _act(idOf(l), () => api.patch('/cart/items/${idOf(l)}', body: {'quantity': intOf(l['quantity']) + 1})),
                          ),
                          const Spacer(),
                          IconButton(
                            tooltip: 'Remove',
                            onPressed: _busy == idOf(l) ? null : () => _act(idOf(l), () => api.delete('/cart/items/${idOf(l)}')),
                            icon: const Icon(LucideIcons.trash2, size: 20, color: AppColors.muted),
                          ),
                        ]),
                      ]),
                    ),
                  ])),
                _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('Price Details', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                  const SizedBox(height: Space.sm),
                  _PriceRow('Subtotal', formatInr(total)),
                  const _PriceRow('Shipping Fee', 'FREE', valueColor: AppColors.success),
                  const Divider(height: 20),
                  _PriceRow('Total Amount', formatInr(total), bold: true),
                  if (intOf(c['sellers']) > 1) ...[
                    const SizedBox(height: 6),
                    Text('Items from ${intOf(c['sellers'])} sellers are placed as ${intOf(c['sellers'])} separate orders.', style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                  ],
                ])),
                const _SafeNote(),
              ]);
            },
          ),
      bottomNavigationBar: Builder(builder: (context) {
        if (cart == null || cartItems.isEmpty) return const SizedBox.shrink();
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Space.gutter, Space.xs, Space.gutter, Space.gutter),
            child: OrangeButton(label: 'Proceed to Checkout', onPressed: cart['checkoutReady'] == true ? () => context.push('/shop/checkout') : null),
          ),
        );
      }),
    );
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({required this.value, this.onMinus, this.onPlus});
  final int value;
  final VoidCallback? onMinus;
  final VoidCallback? onPlus;
  @override
  Widget build(BuildContext context) => Container(
        height: 34,
        decoration: BoxDecoration(border: Border.all(color: AppColors.line), borderRadius: BorderRadius.circular(8)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          IconButton(padding: EdgeInsets.zero, constraints: const BoxConstraints(minWidth: 34, minHeight: 34), onPressed: onMinus, icon: const Icon(LucideIcons.minus, size: 16), tooltip: 'Decrease'),
          SizedBox(width: 28, child: Text('$value', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800))),
          IconButton(padding: EdgeInsets.zero, constraints: const BoxConstraints(minWidth: 34, minHeight: 34), onPressed: onPlus, icon: const Icon(LucideIcons.plus, size: 16), tooltip: 'Increase'),
        ]),
      );
}

class _PriceRow extends StatelessWidget {
  const _PriceRow(this.label, this.value, {this.bold = false, this.valueColor});
  final String label;
  final String value;
  final bool bold;
  final Color? valueColor;
  @override
  Widget build(BuildContext context) {
    final style = TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500, fontSize: bold ? 16 : 14, color: bold ? AppColors.slate : AppColors.muted);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(children: [
        Text(label, style: style),
        const Spacer(),
        Text(value, style: style.copyWith(color: valueColor ?? AppColors.slate, fontWeight: bold || valueColor != null ? FontWeight.w800 : FontWeight.w600)),
      ]),
    );
  }
}

class _SafeNote extends StatelessWidget {
  const _SafeNote();
  @override
  Widget build(BuildContext context) => const Padding(
        padding: EdgeInsets.symmetric(vertical: Space.xs),
        child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          Icon(LucideIcons.shieldCheck, size: 16, color: AppColors.success),
          SizedBox(width: 6),
          Text('Safe and secure payments · Easy returns', style: TextStyle(fontSize: 12, color: AppColors.muted)),
        ]),
      );
}

/// Full-width orange commerce button (Add to Cart, Proceed to Checkout, Continue, Pay Now).
class OrangeButton extends StatelessWidget {
  const OrangeButton({super.key, required this.label, required this.onPressed, this.busy = false, this.icon});
  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  final IconData? icon;
  @override
  Widget build(BuildContext context) => SizedBox(
        width: double.infinity,
        child: FilledButton(
          onPressed: busy ? null : onPressed,
          style: FilledButton.styleFrom(backgroundColor: AppColors.accent, disabledBackgroundColor: AppColors.line, minimumSize: const Size(64, 52)),
          child: busy
              ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
              : Row(mainAxisSize: MainAxisSize.min, children: [if (icon != null) ...[Icon(icon, size: 18), const SizedBox(width: 8)], Text(label)]),
        ),
      );
}

// ---------------------------------------------------------------- checkout (delivery address)

final addressesProvider = FutureProvider.autoDispose<List<Json>>((ref) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(apiClientProvider).get<List<Json>>('/addresses', parse: asJsonList);
});

/// Design: "Address Screen" — pick a saved address (or add one), choose delivery, Continue → payment.
class CheckoutScreen extends ConsumerStatefulWidget {
  const CheckoutScreen({super.key});
  @override
  ConsumerState<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends ConsumerState<CheckoutScreen> {
  String? _selected;
  final _note = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _continue(List<Json> addresses) async {
    final a = addresses.where((x) => idOf(x) == _selected).firstOrNull ?? addresses.firstOrNull;
    if (a == null) return _toast(context, 'Add a delivery address to continue');
    setState(() => _busy = true);
    try {
      const keys = ['name', 'phone', 'businessName', 'gstin', 'line1', 'line2', 'landmark', 'city', 'state', 'pincode'];
      final c = await ref.read(apiClientProvider).post<Json>('/checkouts', body: {
        'address': {for (final k in keys) k: str(a[k])},
        'note': _note.text.trim(),
      }, parse: asJson);
      ref.invalidate(cartProvider);
      ref.invalidate(ordersProvider);
      if (mounted) context.pushReplacement('/shop/pay/${idOf(c)}');
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _edit([Json? existing]) async {
    final saved = await Navigator.of(context).push<Json>(MaterialPageRoute(fullscreenDialog: true, builder: (_) => AddressFormScreen(existing: existing)));
    ref.invalidate(addressesProvider);
    if (saved != null) setState(() => _selected = idOf(saved));
  }

  @override
  Widget build(BuildContext context) {
    final total = intOf(ref.watch(cartProvider).value?['totalMinor']);
    final async = ref.watch(addressesProvider);
    final list = async.value ?? const <Json>[];
    if (_selected == null || !list.any((a) => idOf(a) == _selected)) {
      _selected = list.where((a) => a['isDefault'] == true).map(idOf).firstOrNull ?? list.map(idOf).firstOrNull;
    }
    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(title: const Text('Delivery Address')),
      body: async.when(
        loading: () => const FullScreenLoader(),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(addressesProvider)),
        data: (rows) => ListView(padding: const EdgeInsets.all(Space.gutter), children: [
          const Text('Select Address', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
          const SizedBox(height: Space.sm),
          for (final a in rows)
            _card(InkWell(
              onTap: () => setState(() => _selected = idOf(a)),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Icon(_selected == idOf(a) ? Icons.radio_button_checked : Icons.radio_button_off, color: _selected == idOf(a) ? AppColors.primary : AppColors.subtle),
                const SizedBox(width: 10),
                const Icon(LucideIcons.house, size: 20, color: AppColors.slate),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text(str(a['name']), style: const TextStyle(fontWeight: FontWeight.w800))),
                      if (a['isDefault'] == true) const Text('DEFAULT', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: AppColors.primary)),
                    ]),
                    const SizedBox(height: 2),
                    Text([str(a['line1']), str(a['line2']), str(a['landmark'])].where((x) => x.isNotEmpty).join(', '), style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                    Text('${str(a['city'])}, ${str(a['state'])} - ${str(a['pincode'])}', style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                    Text('+91 ${str(a['phone'])}', style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                  ]),
                ),
                TextButton(onPressed: () => _edit(a), child: const Text('Edit')),
              ]),
            )),
          OutlinedButton.icon(onPressed: _edit, icon: const Icon(LucideIcons.plus, size: 18), label: const Text('Add New Address')),
          const SizedBox(height: Space.lg),
          const Text('Delivery Options', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
          const SizedBox(height: Space.sm),
          _card(const Row(children: [
            Icon(Icons.radio_button_checked, color: AppColors.primary),
            SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('Standard Delivery', style: TextStyle(fontWeight: FontWeight.w700)),
                Text('3–7 days · shipped by the seller via courier', style: TextStyle(fontSize: 12, color: AppColors.muted)),
              ]),
            ),
            Text('FREE', style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.success)),
          ])),
          AppTextField(label: 'Note for the seller', optional: true, controller: _note, maxLines: 2),
        ]),
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Space.gutter, Space.xs, Space.gutter, Space.gutter),
          child: OrangeButton(label: 'Continue · ${formatInr(total)}', busy: _busy, onPressed: list.isEmpty ? null : () => _continue(list)),
        ),
      ),
    );
  }
}

/// Add / edit a saved delivery address.
class AddressFormScreen extends ConsumerStatefulWidget {
  const AddressFormScreen({super.key, this.existing});
  final Json? existing;
  @override
  ConsumerState<AddressFormScreen> createState() => _AddressFormScreenState();
}

class _AddressFormScreenState extends ConsumerState<AddressFormScreen> {
  final _form = GlobalKey<FormState>();
  late final Json _e = widget.existing ?? const {};
  late final _name = TextEditingController(text: str(_e['name'], ref.read(authProvider).user?.name ?? ''));
  late final _phone = TextEditingController(text: str(_e['phone'], ref.read(authProvider).user?.phone ?? ''));
  late final _line1 = TextEditingController(text: str(_e['line1']));
  late final _line2 = TextEditingController(text: str(_e['line2']));
  late final _landmark = TextEditingController(text: str(_e['landmark']));
  late final _gstin = TextEditingController(text: str(_e['gstin']));
  PlaceValue _place = const PlaceValue();
  late bool _default = _e['isDefault'] == true || widget.existing == null;
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_name, _phone, _line1, _line2, _landmark, _gstin]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    if (_place.pincode == null || _place.state == null || (_place.city ?? '').isEmpty) {
      _toast(context, 'Enter a valid 6-digit PIN code, state and city');
      return;
    }
    setState(() => _busy = true);
    final body = {
      'name': _name.text.trim(), 'phone': _phone.text.trim(), 'gstin': _gstin.text.trim().toUpperCase(),
      'line1': _line1.text.trim(), 'line2': _line2.text.trim(), 'landmark': _landmark.text.trim(),
      'city': _place.city, 'state': _place.state, 'pincode': _place.pincode, 'isDefault': _default,
    };
    try {
      final api = ref.read(apiClientProvider);
      final saved = widget.existing == null
          ? await api.post<Json>('/addresses', body: body, parse: asJson)
          : await api.patch<Json>('/addresses/${idOf(_e)}', body: body, parse: asJson);
      if (mounted) Navigator.of(context).pop(saved);
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _delete() async {
    try {
      await ref.read(apiClientProvider).delete('/addresses/${idOf(_e)}');
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
          title: Text(widget.existing == null ? 'Add New Address' : 'Edit Address'),
          actions: [if (widget.existing != null) IconButton(tooltip: 'Delete address', onPressed: _delete, icon: const Icon(LucideIcons.trash2))],
        ),
        body: Form(
          key: _form,
          child: ListView(padding: const EdgeInsets.all(Space.gutter), children: [
            AppTextField(label: 'Full name', controller: _name, textCapitalization: TextCapitalization.words, validator: (v) => (v ?? '').trim().length < 2 ? 'Enter the receiver name' : null),
            PhoneField(controller: _phone, validator: (v) => RegExp(r'^[6-9]\d{9}$').hasMatch((v ?? '').trim()) ? null : 'Enter a valid 10-digit mobile number'),
            AppTextField(label: 'House no., building, street', controller: _line1, validator: (v) => (v ?? '').trim().length < 5 ? 'Enter the delivery address' : null),
            AppTextField(label: 'Area / locality', optional: true, controller: _line2),
            AppTextField(label: 'Landmark', optional: true, controller: _landmark),
            if (widget.existing != null)
              Padding(
                padding: const EdgeInsets.only(bottom: Space.xs),
                child: Text('Currently: ${str(_e['city'])}, ${str(_e['state'])} - ${str(_e['pincode'])}. Re-enter the PIN code to save.', style: const TextStyle(fontSize: 12, color: AppColors.muted)),
              ),
            LocationFields(labels: const ['State', 'City', 'PIN code (required)'], onChanged: (p) => _place = p),
            AppTextField(label: 'GSTIN (for business invoice)', optional: true, controller: _gstin, textCapitalization: TextCapitalization.characters, inputFormatters: [LengthLimitingTextInputFormatter(15)]),
            SwitchListTile(contentPadding: EdgeInsets.zero, value: _default, onChanged: (v) => setState(() => _default = v), title: const Text('Make this my default address')),
            const SizedBox(height: Space.md),
            BusyButton(label: 'Save Address', busy: _busy, onPressed: _save),
          ]),
        ),
      );
}

// ---------------------------------------------------------------- payment

/// Design: "Payment Screen". Live methods today: UPI (QR / UPI app) and bank transfer, verified by the
/// ZorinMart team from the UTR. Card, net banking, wallets and COD switch on once the payment gateway
/// (PSP) account is approved — see DECISIONS_NEEDED.md.
class ShopPayScreen extends ConsumerStatefulWidget {
  const ShopPayScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<ShopPayScreen> createState() => _ShopPayScreenState();
}

class _ShopPayScreenState extends ConsumerState<ShopPayScreen> {
  final _utr = TextEditingController();
  String _method = 'upi';
  bool _busy = false;

  @override
  void dispose() {
    _utr.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_utr.text.trim().length < 6) return _toast(context, 'Enter the UTR / transaction reference from your payment app');
    setState(() => _busy = true);
    try {
      await ref.read(apiClientProvider).post<Json>('/checkouts/${widget.id}/payment', body: {'method': _method, 'utr': _utr.text.trim()}, parse: asJson);
      ref.invalidate(checkoutProvider(widget.id));
      ref.invalidate(ordersProvider);
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Cancel this order?'),
        actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('No')), FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Cancel order'))],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(apiClientProvider).post<Json>('/checkouts/${widget.id}/cancel', parse: asJson);
      ref.invalidate(checkoutProvider(widget.id));
      ref.invalidate(ordersProvider);
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    }
  }

  Widget _option(String key, IconData icon, String label, {String? note, bool enabled = true}) => Opacity(
        opacity: enabled ? 1 : 0.5,
        child: _card(InkWell(
          onTap: enabled ? () => setState(() => _method = key) : null,
          child: Row(children: [
            Icon(_method == key && enabled ? Icons.radio_button_checked : Icons.radio_button_off, color: _method == key && enabled ? AppColors.primary : AppColors.subtle),
            const SizedBox(width: 12),
            Icon(icon, color: AppColors.navy),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(label, style: const TextStyle(fontWeight: FontWeight.w700)),
                if (note != null) Text(note, style: const TextStyle(fontSize: 11.5, color: AppColors.muted)),
              ]),
            ),
          ]),
        )),
      );

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(checkoutProvider(widget.id));
    final current = async.value;
    final status = current == null ? '' : str(current['status']);
    final canPay = status == 'awaiting_payment' || status == 'rejected';
    if (current != null && !canPay && status != 'cancelled') return OrderPlacedScreen(checkout: current);
    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(title: const Text('Payment Method')),
      body: async.when(
        loading: () => const FullScreenLoader(),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(checkoutProvider(widget.id))),
        data: (c) {
          final m = asJson(c['merchant']);
          final qr = str(c['qrDataUrl']);
          return RefreshIndicator(
            onRefresh: () async => ref.invalidate(checkoutProvider(widget.id)),
            child: ListView(padding: const EdgeInsets.all(Space.gutter), children: [
              _card(Row(children: [
                const Text('Amount to pay', style: TextStyle(color: AppColors.muted)),
                const Spacer(),
                Text(formatInr(intOf(c['amountMinor'])), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.navy)),
              ])),
              if (status == 'cancelled') const NoticeCard(icon: LucideIcons.circleX, color: AppColors.error, background: AppColors.errorSoft, message: 'This order was cancelled.'),
              if (status == 'rejected' && str(c['reviewNote']).isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(bottom: Space.sm),
                  child: NoticeCard(icon: LucideIcons.circleAlert, color: AppColors.error, background: AppColors.errorSoft, message: 'Payment not verified: ${str(c['reviewNote'])}. Check the UTR and submit again.'),
                ),
              if (canPay) ...[
                _option('upi', LucideIcons.smartphone, 'Pay via UPI', note: 'Scan the QR or open any UPI app'),
                _option('bank', LucideIcons.landmark, 'Bank Transfer (NEFT / IMPS)'),
                _option('card', LucideIcons.creditCard, 'Credit / Debit Card', note: 'Available soon', enabled: false),
                _option('netbanking', LucideIcons.building2, 'Net Banking', note: 'Available soon', enabled: false),
                _option('wallet', LucideIcons.wallet, 'Wallets', note: 'Available soon', enabled: false),
                _option('cod', LucideIcons.banknote, 'Cash on Delivery', note: 'For eligible sellers & PIN codes — available soon', enabled: false),
                const SizedBox(height: Space.xs),
                _card(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  if (_method == 'upi') ...[
                    if (qr.contains(',')) Center(child: Image.memory(base64Decode(qr.split(',').last), width: 200, height: 200, semanticLabel: 'UPI payment QR')),
                    const SizedBox(height: Space.sm),
                    OutlinedButton.icon(
                      onPressed: () => launchUrl(Uri.parse(str(c['upiUri'])), mode: LaunchMode.externalApplication),
                      icon: const Icon(LucideIcons.smartphone, size: 18),
                      label: const Text('Open UPI app'),
                    ),
                  ] else
                    for (final (k, v) in [('Bank', m['bankName']), ('Account holder', m['accountHolder']), ('Account number', m['accountNumber']), ('IFSC', m['ifsc'])])
                      if (str(v).isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 4), child: SelectableText('$k: ${str(v)}', style: const TextStyle(fontSize: 13))),
                  const SizedBox(height: Space.sm),
                  TextField(controller: _utr, decoration: const InputDecoration(labelText: 'UTR / transaction reference', helperText: 'Shown in your UPI / bank app after paying')),
                ])),
                TextButton(onPressed: _cancel, style: TextButton.styleFrom(foregroundColor: AppColors.error), child: const Text('Cancel order')),
              ],
              const SizedBox(height: Space.sm),
              Text('Deliver to', style: Theme.of(context).textTheme.titleSmall),
              Text(_address(asJson(c['address'])), style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            ]),
          );
        },
      ),
      bottomNavigationBar: !canPay
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(Space.gutter, Space.xs, Space.gutter, Space.gutter),
                child: OrangeButton(label: 'Pay Now', busy: _busy, onPressed: _submit),
              ),
            ),
    );
  }
}

/// Design: "Order Success". Shown once the payment reference is submitted. The order reaches the seller
/// only after the server verifies the payment — never from this screen alone (doc C-14).
class OrderPlacedScreen extends StatelessWidget {
  const OrderPlacedScreen({super.key, required this.checkout});
  final Json checkout;
  @override
  Widget build(BuildContext context) {
    final orders = asJsonList(checkout['orders']);
    final paid = str(checkout['status']) == 'paid';
    final number = orders.isEmpty ? str(checkout['reference']) : str(orders.first['orderNumber']);
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(Space.lg),
          child: Column(children: [
            const Spacer(),
            SvgPicture.asset('assets/illustrations/success.svg', height: 170),
            const SizedBox(height: Space.lg),
            Text('Order Placed Successfully!', style: Theme.of(context).textTheme.headlineSmall, textAlign: TextAlign.center),
            const SizedBox(height: Space.xs),
            Text.rich(
              TextSpan(children: [
                const TextSpan(text: 'Your order '),
                TextSpan(text: '#$number', style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.slate)),
                TextSpan(text: paid ? ' is confirmed and with the seller.' : ' has been placed. We will confirm it as soon as your payment is verified.'),
              ]),
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.muted, height: 1.45),
            ),
            const Spacer(),
            SizedBox(
              width: double.infinity,
              child: FilledButton(onPressed: () => orders.isEmpty ? context.go('/orders') : context.pushReplacement('/orders/${idOf(orders.first)}'), child: const Text('Track Order')),
            ),
            const SizedBox(height: Space.sm),
            SizedBox(width: double.infinity, child: OutlinedButton(onPressed: () => context.go('/home'), child: const Text('Go to Home'))),
          ]),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- buyer orders

/// Design: "Orders History" — All / Processing / Delivered / Cancelled tabs.
class MyOrdersScreen extends ConsumerWidget {
  const MyOrdersScreen({super.key});

  static const _tabs = [
    ('All', <String>[]),
    ('Processing', ['pending_payment', 'payment_review', 'confirmed', 'packed', 'shipped']),
    ('Delivered', ['delivered']),
    ('Cancelled', ['cancelled']),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) => DefaultTabController(
        length: _tabs.length,
        child: Scaffold(
          backgroundColor: AppColors.surface,
          appBar: AppBar(
            title: const Text('My Orders'),
            bottom: TabBar(isScrollable: true, tabAlignment: TabAlignment.start, tabs: [for (final t in _tabs) Tab(text: t.$1)]),
          ),
          body: ref.watch(ordersProvider).when(
                loading: () => const FullScreenLoader(),
                error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(ordersProvider)),
                data: (rows) => TabBarView(children: [
                  for (final t in _tabs)
                    Builder(builder: (context) {
                      final list = t.$2.isEmpty ? rows : rows.where((o) => t.$2.contains(str(o['status']))).toList();
                      if (list.isEmpty) {
                        return EmptyState(title: 'No orders here', message: 'Your ${t.$1.toLowerCase()} orders will appear here.', actionLabel: 'Start Shopping', action: () => context.go('/home'));
                      }
                      return RefreshIndicator(
                        onRefresh: () async => ref.invalidate(ordersProvider),
                        child: ListView(padding: const EdgeInsets.all(Space.gutter), children: [for (final o in list) _OrderTile(o, onTap: () => context.push('/orders/${idOf(o)}'))]),
                      );
                    }),
                ]),
              ),
        ),
      );
}

class _OrderTile extends StatelessWidget {
  const _OrderTile(this.o, {required this.onTap, this.seller = false});
  final Json o;
  final VoidCallback onTap;
  final bool seller;
  @override
  Widget build(BuildContext context) {
    final items = asJsonList(o['items']);
    final first = items.isEmpty ? const <String, dynamic>{} : items.first;
    final a = asJson(o['address']);
    final status = str(o['status']);
    return Card(
      margin: const EdgeInsets.only(bottom: Space.sm),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(Radii.lg),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(width: 64, height: 64, child: ClipRRect(borderRadius: BorderRadius.circular(8), child: NetImage(first['image'] as String?, fit: BoxFit.cover))),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('Order #${str(o['orderNumber'])}', style: const TextStyle(fontWeight: FontWeight.w800)),
                Text(formatDate(dateOf(o['createdAt'])), style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                Text(
                  seller ? '${str(a['city'])} ${str(a['pincode'])}' : '${str(first['title'])}${items.length > 1 ? ' +${items.length - 1} more' : ''}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12.5),
                ),
                const SizedBox(height: 4),
                OrderStatusChip(status, refund: str(asJson(o['refund'])['status'])),
              ]),
            ),
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(formatInr(intOf(o['totalMinor'])), style: const TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 18),
              if (!seller)
                OutlinedButton(
                  onPressed: onTap,
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 32), padding: const EdgeInsets.symmetric(horizontal: 10), textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  child: Text(status == 'delivered' || status == 'cancelled' ? 'View Details' : 'Track Order'),
                ),
            ]),
          ]),
        ),
      ),
    );
  }
}

/// Design: "Order Tracking" — vertical tracker (placed → confirmed → shipped → delivered), shipment and items.
class OrderScreen extends ConsumerStatefulWidget {
  const OrderScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<OrderScreen> createState() => _OrderScreenState();
}

class _OrderScreenState extends ConsumerState<OrderScreen> {
  bool _busy = false;

  Future<void> _status(String status, [String note = '']) async {
    setState(() => _busy = true);
    try {
      await ref.read(apiClientProvider).post<Json>('/orders/${widget.id}/status', body: {'status': status, 'note': note}, parse: asJson);
      ref.invalidate(orderProvider(widget.id));
      ref.invalidate(ordersProvider);
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel() async {
    final c = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancel order?'),
        content: TextField(controller: c, decoration: const InputDecoration(labelText: 'Reason')),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Keep order')), FilledButton(onPressed: () => Navigator.pop(ctx, c.text.trim()), child: const Text('Cancel order'))],
      ),
    );
    c.dispose();
    if (reason != null) await _status('cancelled', reason);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.surface,
        appBar: AppBar(title: const Text('Track Order')),
        body: ref.watch(orderProvider(widget.id)).when(
              loading: () => const FullScreenLoader(),
              error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(orderProvider(widget.id))),
              data: (o) {
                final status = str(o['status']);
                final ship = asJson(o['shipment']);
                final refund = asJson(o['refund']);
                final checkout = o['checkoutId'] is Map ? idOf(asJson(o['checkoutId'])) : str(o['checkoutId']);
                final cancel = asJson(o['cancel']);
                return RefreshIndicator(
                  onRefresh: () async => ref.invalidate(orderProvider(widget.id)),
                  child: ListView(padding: const EdgeInsets.all(Space.gutter), children: [
                    _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text('Order #${str(o['orderNumber'])}', style: Theme.of(context).textTheme.titleMedium)),
                        OrderStatusChip(status, refund: str(refund['status'])),
                      ]),
                      Text('Sold by ${str(o['sellerName'])} · ${formatDate(dateOf(o['createdAt']))}', style: const TextStyle(color: AppColors.muted, fontSize: 12.5)),
                      const SizedBox(height: Space.md),
                      _Timeline(o),
                    ])),
                    if (str(ship['carrier']).isNotEmpty)
                      _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        const Text('Shipment', style: TextStyle(fontWeight: FontWeight.w800)),
                        Text('${str(ship['carrier'])} · AWB / tracking ${str(ship['trackingNumber'])}'),
                        if (dateOf(ship['expectedDelivery']) != null)
                          Text('Expected by ${formatDate(dateOf(ship['expectedDelivery']))}', style: const TextStyle(color: AppColors.success, fontWeight: FontWeight.w600)),
                        if (str(ship['trackingUrl']).isNotEmpty)
                          TextButton.icon(
                            onPressed: () => launchUrl(Uri.parse(str(ship['trackingUrl'])), mode: LaunchMode.externalApplication),
                            icon: const Icon(LucideIcons.mapPin, size: 16),
                            label: const Text('Track on courier website'),
                          ),
                        _Docket(ship),
                      ])),
                    _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      _Items(asJsonList(o['items'])),
                      const Divider(),
                      Row(children: [const Text('Order total', style: TextStyle(fontWeight: FontWeight.w800)), const Spacer(), Text(formatInr(intOf(o['totalMinor'])), style: const TextStyle(fontWeight: FontWeight.w800))]),
                    ])),
                    _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('Delivery address', style: TextStyle(fontWeight: FontWeight.w800)),
                      const SizedBox(height: 4),
                      Text(_address(asJson(o['address'])), style: const TextStyle(color: AppColors.muted, fontSize: 13)),
                    ])),
                    if (str(cancel['reason']).isNotEmpty)
                      _card(Text(
                        'Cancelled by ${str(cancel['by'])}: ${str(cancel['reason'])}'
                        '${refund['status'] == 'pending' ? '\nRefund of ${formatInr(intOf(refund['amountMinor']))} is being processed.' : refund['status'] == 'refunded' ? '\nRefunded ${formatInr(intOf(refund['amountMinor']))} · ${str(refund['reference'])}' : ''}',
                      )),
                    if (status == 'pending_payment' || status == 'payment_review')
                      OrangeButton(label: status == 'pending_payment' ? 'Pay Now' : 'View Payment', onPressed: () => context.push('/shop/pay/$checkout')),
                    if (status == 'shipped') BusyButton(label: 'I have received it', busy: _busy, onPressed: () => _status('delivered')),
                    if (status == 'confirmed' || status == 'packed')
                      TextButton(onPressed: _busy ? null : _cancel, style: TextButton.styleFrom(foregroundColor: AppColors.error), child: const Text('Cancel order')),
                    const SizedBox(height: Space.xs),
                    OutlinedButton.icon(
                      onPressed: () => context.push('/request/support?subject=${Uri.encodeComponent('Order ${str(o['orderNumber'])}')}'),
                      icon: const Icon(LucideIcons.headphones, size: 18),
                      label: const Text('Need help with this order?'),
                    ),
                  ]),
                );
              },
            ),
      );
}

// ---------------------------------------------------------------- seller order desk

class SellerOrdersScreen extends ConsumerStatefulWidget {
  const SellerOrdersScreen({super.key});
  @override
  ConsumerState<SellerOrdersScreen> createState() => _SellerOrdersScreenState();
}

class _SellerOrdersScreenState extends ConsumerState<SellerOrdersScreen> {
  String _status = 'confirmed';
  static const _tabs = [('confirmed', 'To pack'), ('packed', 'To ship'), ('shipped', 'Shipped'), ('delivered', 'Delivered'), ('cancelled', 'Cancelled'), ('', 'All')];

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Orders')),
        body: Column(children: [
          SizedBox(
            height: 52,
            child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: Space.gutter, vertical: 8), children: [
              for (final (k, l) in _tabs) Padding(padding: const EdgeInsets.only(right: 6), child: ChoiceChip(label: Text(l), selected: _status == k, onSelected: (_) => setState(() => _status = k))),
            ]),
          ),
          Expanded(
            child: ref.watch(sellerOrdersProvider(_status)).when(
                  loading: () => const FullScreenLoader(),
                  error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(sellerOrdersProvider(_status))),
                  data: (rows) => rows.isEmpty
                      ? const EmptyState(title: 'No orders here', message: 'Paid orders appear after ZorinMart verifies the buyer\'s payment.')
                      : RefreshIndicator(
                          onRefresh: () async => ref.invalidate(sellerOrdersProvider(_status)),
                          child: ListView(padding: const EdgeInsets.all(Space.gutter), children: [for (final o in rows) _OrderTile(o, seller: true, onTap: () => context.push('/seller/orders/${idOf(o)}'))]),
                        ),
                ),
          ),
        ]),
      );
}

class SellerOrderScreen extends ConsumerStatefulWidget {
  const SellerOrderScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<SellerOrderScreen> createState() => _SellerOrderScreenState();
}

class _SellerOrderScreenState extends ConsumerState<SellerOrderScreen> {
  bool _busy = false;

  Future<void> _send(Json body) async {
    setState(() => _busy = true);
    try {
      await ref.read(apiClientProvider).post<Json>('/seller/orders/${widget.id}/status', body: body, parse: asJson);
      ref.invalidate(sellerOrderProvider(widget.id));
      ref.invalidate(sellerOrdersProvider);
      if (mounted) _toast(context, 'Order updated — buyer notified');
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _ship() async {
    final carrier = TextEditingController();
    final tracking = TextEditingController();
    final vehicle = TextEditingController();
    final body = await showModalBottomSheet<Json>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, MediaQuery.viewInsetsOf(ctx).bottom + Space.lg),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Ship order', style: Theme.of(ctx).textTheme.titleLarge),
          const SizedBox(height: Space.sm),
          TextField(controller: carrier, decoration: const InputDecoration(labelText: 'Courier / transporter *')),
          const SizedBox(height: Space.sm),
          TextField(controller: tracking, decoration: const InputDecoration(labelText: 'Tracking / LR / docket number *')),
          const SizedBox(height: Space.sm),
          TextField(controller: vehicle, decoration: const InputDecoration(labelText: 'Vehicle number (optional)')),
          const SizedBox(height: Space.md),
          BusyButton(
            label: 'Mark as shipped',
            onPressed: () {
              if (carrier.text.trim().isEmpty || tracking.text.trim().isEmpty) return;
              Navigator.pop(ctx, {'status': 'shipped', 'carrier': carrier.text.trim(), 'trackingNumber': tracking.text.trim(), if (vehicle.text.trim().isNotEmpty) 'vehicleNumber': vehicle.text.trim()});
            },
          ),
        ]),
      ),
    );
    carrier.dispose();
    tracking.dispose();
    vehicle.dispose();
    if (body != null) await _send(body);
  }

  Future<void> _uploadDocket() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (ctx) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
        ListTile(leading: const Icon(LucideIcons.camera), title: const Text('Take photo of docket'), onTap: () => Navigator.pop(ctx, ImageSource.camera)),
        ListTile(leading: const Icon(LucideIcons.image), title: const Text('Choose from gallery'), onTap: () => Navigator.pop(ctx, ImageSource.gallery)),
      ])),
    );
    if (source == null) return;
    final picker = ImagePicker();
    final files = source == ImageSource.camera ? [?await picker.pickImage(source: source, maxWidth: 2000, imageQuality: 85)] : await picker.pickMultiImage(maxWidth: 2000, imageQuality: 85, limit: 6);
    if (files.isEmpty) return;
    setState(() => _busy = true);
    try {
      final urls = await ref.read(engagementRepoProvider).uploadImages([for (final f in files) f.path]);
      await ref.read(apiClientProvider).post<Json>('/seller/orders/${widget.id}/docket', body: {'docketImages': urls}, parse: asJson);
      ref.invalidate(sellerOrderProvider(widget.id));
      if (mounted) _toast(context, 'Docket uploaded — buyer notified');
    } catch (e) {
      if (mounted) _toast(context, _err(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel() async {
    final c = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancel order?'),
        content: TextField(controller: c, decoration: const InputDecoration(labelText: 'Reason (shown to the buyer)')),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Back')), FilledButton(onPressed: () => Navigator.pop(ctx, c.text.trim()), child: const Text('Cancel order'))],
      ),
    );
    c.dispose();
    if (reason != null && reason.length >= 3) await _send({'status': 'cancelled', 'note': reason});
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Order')),
        body: ref.watch(sellerOrderProvider(widget.id)).when(
              loading: () => const FullScreenLoader(),
              error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(sellerOrderProvider(widget.id))),
              data: (o) {
                final status = str(o['status']);
                return ListView(padding: const EdgeInsets.all(Space.gutter), children: [
                  Row(children: [Expanded(child: Text(str(o['orderNumber']), style: Theme.of(context).textTheme.titleLarge)), OrderStatusChip(status, refund: str(asJson(o['refund'])['status']))]),
                  Text('Paid order · ${formatDate(dateOf(o['createdAt']))}', style: const TextStyle(color: AppColors.muted)),
                  const SizedBox(height: Space.md),
                  _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    _Items(asJsonList(o['items'])),
                    const Divider(),
                    Row(children: [const Text('Order value', style: TextStyle(fontWeight: FontWeight.w800)), const Spacer(), Text(formatInr(intOf(o['totalMinor'])), style: const TextStyle(fontWeight: FontWeight.w800))]),
                    if (str(o['note']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('Buyer note: ${str(o['note'])}')),
                  ])),
                  _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Ship to', style: TextStyle(fontWeight: FontWeight.w800)), const SizedBox(height: 4), Text(_address(asJson(o['address'])))])),
                  _card(_Timeline(o)),
                  if (status == 'confirmed') BusyButton(label: 'Mark as packed', busy: _busy, onPressed: () => _send({'status': 'packed'})),
                  if (status == 'packed') BusyButton(label: 'Ship order', busy: _busy, onPressed: _ship),
                  if (status == 'shipped') BusyButton(label: 'Mark as delivered', busy: _busy, onPressed: () => _send({'status': 'delivered'})),
                  if (status == 'shipped' || status == 'delivered') ...[
                    _Docket(asJson(o['shipment'])),
                    TextButton.icon(onPressed: _busy ? null : _uploadDocket, icon: const Icon(LucideIcons.fileUp, size: 18), label: const Text('Upload docket / LR photo')),
                  ],
                  if (status == 'confirmed' || status == 'packed') TextButton(onPressed: _busy ? null : _cancel, style: TextButton.styleFrom(foregroundColor: Colors.red.shade700), child: const Text('Cancel order')),
                ]);
              },
            ),
      );
}
