import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/theme/tokens.dart';
import '../data/models/catalog.dart';
import '../data/models/json.dart';
import '../data/providers.dart';
import '../features/auth/auth_controller.dart';
import '../features/shop/shop_screens.dart' show cartProvider;
import '../core/network/api_exception.dart';
import 'badges.dart';
import 'net_image.dart';

/// Grid card (design: "Top Deals"): image, price with MRP and % off, title, seller and quick add-to-cart.
class ProductCardVertical extends StatelessWidget {
  const ProductCardVertical({super.key, required this.product, this.onEnquire, this.width});
  final ProductSummary product;
  /// Shown only for listings without a price ("Price on request").
  final VoidCallback? onEnquire;
  final double? width;

  /// Height a card needs at [width] (square image; text grows with the user's font scale).
  static double extentFor(BuildContext context, double width, {bool withCta = true}) {
    final scale = MediaQuery.textScalerOf(context).scale(10) / 10;
    return width + 112 + 220 * (scale.clamp(1.0, 1.35) - 1);
  }

  @override
  Widget build(BuildContext context) {
    final p = product;
    return SizedBox(
      width: width,
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.md), side: const BorderSide(color: AppColors.line)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push('/product/${p.slug}'),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Stack(children: [
              AspectRatio(aspectRatio: 1, child: NetImage(p.image.url, semanticLabel: p.image.alt, fit: BoxFit.cover)),
              Positioned(top: 6, right: 6, child: SaveButton(product: p, compact: true)),
              if (!p.inStock)
                Positioned(
                  left: 6,
                  bottom: 6,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                    decoration: BoxDecoration(color: AppColors.slate.withValues(alpha: 0.85), borderRadius: BorderRadius.circular(4)),
                    child: const Text('Out of stock', style: TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w700)),
                  ),
                ),
            ]),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(10, 8, 8, 8),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  DealPrice(priceMinor: p.priceMinor, mrpMinor: p.mrpMinor),
                  const SizedBox(height: 4),
                  Text(p.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, height: 1.35, fontWeight: FontWeight.w500, color: AppColors.slate)),
                  const Spacer(),
                  Row(children: [
                    Expanded(
                      child: Text(p.seller?.name ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: AppColors.muted)),
                    ),
                    if (p.priceMinor != null && p.inStock)
                      QuickCartButton(product: p)
                    else if (onEnquire != null)
                      TextButton(onPressed: onEnquire, style: TextButton.styleFrom(minimumSize: const Size(0, 32), padding: const EdgeInsets.symmetric(horizontal: 6)), child: const Text('Enquire', style: TextStyle(fontSize: 12))),
                  ]),
                ]),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// One-tap "add to cart" at the listed price and minimum order quantity.
class QuickCartButton extends ConsumerStatefulWidget {
  const QuickCartButton({super.key, required this.product});
  final ProductSummary product;
  @override
  ConsumerState<QuickCartButton> createState() => _QuickCartButtonState();
}

class _QuickCartButtonState extends ConsumerState<QuickCartButton> {
  bool _busy = false;
  Future<void> _add() async {
    if (!ref.read(authProvider).isSignedIn) {
      context.push(Uri(path: '/login', queryParameters: {'from': '/product/${widget.product.slug}'}).toString());
      return;
    }
    setState(() => _busy = true);
    try {
      await ref.read(apiClientProvider).post<Json>('/cart/items', body: {'productId': widget.product.id, 'optionKey': 'standard', 'quantity': widget.product.moq}, parse: asJson);
      ref.invalidate(cartProvider);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: const Text('Added to cart'), action: SnackBarAction(label: 'VIEW CART', onPressed: () => context.push('/cart'))));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e is ApiException ? e.message : 'Could not add to cart')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => SizedBox(
        width: 34,
        height: 34,
        child: IconButton.filled(
          tooltip: 'Add to cart',
          style: IconButton.styleFrom(backgroundColor: AppColors.accent, padding: EdgeInsets.zero, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8))),
          onPressed: _busy ? null : _add,
          icon: const Icon(LucideIcons.shoppingCart, size: 16, color: Colors.white),
        ),
      );
}

/// Compact list row used in search results alternative view, saved items and dashboards.
class ProductCardHorizontal extends StatelessWidget {
  const ProductCardHorizontal({super.key, required this.product, this.trailing});
  final ProductSummary product;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final p = product;
    return Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: const BorderSide(color: AppColors.line)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push('/product/${p.slug}'),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(children: [
            SizedBox(width: 88, height: 76, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: NetImage(p.image.url, semanticLabel: p.image.alt, fit: BoxFit.cover))),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(p.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, height: 1.35)),
                const SizedBox(height: 4),
                DealPrice(priceMinor: p.priceMinor, mrpMinor: p.mrpMinor),
                const SizedBox(height: 4),
                Text([p.seller?.name, p.location.city].whereType<String>().where((s) => s.isNotEmpty).join(' · '),
                    maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
              ]),
            ),
            ?trailing,
          ]),
        ),
      ),
    );
  }
}

class SaveButton extends ConsumerWidget {
  const SaveButton({super.key, required this.product, this.compact = false});
  final ProductSummary product;
  final bool compact;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedProductsProvider.select((list) => list.any((p) => p.id == product.id)));
    final icon = Icon(saved ? Icons.favorite_rounded : LucideIcons.heart, size: compact ? 18 : 22, color: saved ? AppColors.accent : AppColors.slate);
    return Semantics(
      button: true,
      label: saved ? 'Remove from saved' : 'Save product',
      child: Material(
        color: Colors.white.withValues(alpha: compact ? 0.92 : 1),
        shape: const CircleBorder(side: BorderSide(color: AppColors.line)),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: () async {
            final nowSaved = await ref.read(savedProductsProvider.notifier).toggle(product);
            if (!context.mounted) return;
            ScaffoldMessenger.of(context)
              ..hideCurrentSnackBar()
              ..showSnackBar(SnackBar(content: Text(nowSaved ? 'Saved to your list' : 'Removed from saved'), duration: const Duration(seconds: 2)));
          },
          child: SizedBox.square(dimension: compact ? 36 : 44, child: Center(child: icon)),
        ),
      ),
    );
  }
}
