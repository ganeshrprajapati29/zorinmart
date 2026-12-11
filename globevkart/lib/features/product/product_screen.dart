import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';
import 'package:smooth_page_indicator/smooth_page_indicator.dart';

import '../../core/config/env.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/constants.dart';
import '../../data/models/catalog.dart';
import '../../data/providers.dart';
import '../../widgets/badges.dart';
import '../../widgets/net_image.dart';
import '../../widgets/product_card.dart';
import '../../widgets/section_heading.dart';
import '../../widgets/states.dart';
import '../../widgets/supplier_card.dart';
import '../../core/utils/format.dart';
import '../../data/models/json.dart';
import '../shop/shop_screens.dart';
import 'enquiry_sheet.dart';

class ProductScreen extends ConsumerWidget {
  const ProductScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(productProvider(slug));
    return async.when(
      loading: () => Scaffold(appBar: AppBar(), body: const _ProductSkeleton()),
      error: (e, _) => Scaffold(appBar: AppBar(), body: ErrorState(error: e, onRetry: () => ref.invalidate(productProvider(slug)))),
      data: (d) => _ProductView(detail: d),
    );
  }
}

class _ProductView extends ConsumerStatefulWidget {
  const _ProductView({required this.detail});
  final ProductDetail detail;
  @override
  ConsumerState<_ProductView> createState() => _ProductViewState();
}

class _ProductViewState extends ConsumerState<_ProductView> {
  final _pc = PageController();

  @override
  void dispose() {
    _pc.dispose();
    super.dispose();
  }

  void _share() {
    final p = widget.detail.summary;
    SharePlus.instance.share(ShareParams(text: '${p.title} on ZorinMart', uri: Uri.parse('${Env.siteUrl}/product/${p.slug}')));
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.detail;
    final p = d.summary;
    final t = Theme.of(context).textTheme;
    final images = d.images.isEmpty ? [p.image] : d.images;

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        title: Text(p.category?.name ?? 'Product', style: const TextStyle(fontSize: 16)),
        actions: [
          const CartAction(),
          IconButton(tooltip: 'Share', icon: const Icon(LucideIcons.share2), onPressed: _share),
          Padding(padding: const EdgeInsets.only(right: 8), child: SaveButton(product: p)),
        ],
      ),
      body: CustomScrollView(slivers: [
        SliverToBoxAdapter(
          child: Container(
            color: Colors.white,
            child: Column(children: [
              AspectRatio(
                aspectRatio: 1,
                child: PageView.builder(
                  controller: _pc,
                  itemCount: images.length,
                  itemBuilder: (_, i) => GestureDetector(
                    onTap: () => context.push('/product/${p.slug}/gallery?i=$i'),
                    child: Hero(
                      tag: 'img-${p.slug}-$i',
                      child: NetImage(images[i].url, semanticLabel: images[i].alt, fit: BoxFit.cover),
                    ),
                  ),
                ),
              ),
              if (images.length > 1)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: SmoothPageIndicator(controller: _pc, count: images.length, effect: const WormEffect(dotHeight: 7, dotWidth: 7, activeDotColor: AppColors.accent, dotColor: AppColors.line)),
                ),
            ]),
          ),
        ),
        SliverToBoxAdapter(
          child: Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, Space.md),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Wrap(spacing: 6, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                if (d.brand != null) StatusChip(d.brand!.name, tone: Tone.info),
                if (d.subcategory != null) StatusChip(d.subcategory!.name),
              ]),
              const SizedBox(height: Space.xs),
              Text(p.title, style: t.headlineSmall),
              if (d.shortDescription.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(d.shortDescription, style: t.bodyMedium?.copyWith(color: AppColors.muted)),
              ],
              const SizedBox(height: Space.md),
              DealPrice(priceMinor: p.priceMinor, mrpMinor: p.mrpMinor, large: true),
              const SizedBox(height: 4),
              const Text('Inclusive of all taxes', style: TextStyle(fontSize: 11.5, color: AppColors.subtle)),
              const SizedBox(height: Space.xs),
              _StockLine(d.stockQty),
              const SizedBox(height: Space.md),
              Row(children: [
                const _Fact(icon: LucideIcons.truck, label: 'Delivery', value: 'FREE'),
                _Fact(icon: LucideIcons.mapPin, label: 'Ships from', value: p.location.city.isEmpty ? '—' : p.location.city),
                const _Fact(icon: LucideIcons.shieldCheck, label: 'Payment', value: 'Secure'),
              ]),
            ]),
          ),
        ),
        if (d.supplier != null)
          SliverToBoxAdapter(
            child: _SupplierBlock(supplier: d.supplier!, onContact: () => showEnquirySheet(context, product: p)),
          ),
        if (d.specifications.isNotEmpty)
          SliverToBoxAdapter(
            child: _Block(
              title: 'Specifications',
              child: Container(
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.md), border: Border.all(color: AppColors.line)),
                clipBehavior: Clip.antiAlias,
                child: Column(children: [
                  for (var i = 0; i < d.specifications.length; i++)
                    Container(
                      color: i.isEven ? AppColors.surface : Colors.white,
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
                      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Expanded(flex: 2, child: Text(d.specifications[i].label, style: const TextStyle(color: AppColors.muted, fontSize: 13.5))),
                        Expanded(flex: 3, child: Text(d.specifications[i].value, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5))),
                      ]),
                    ),
                ]),
              ),
            ),
          ),
        if (asJsonList(d.listing['models']).isNotEmpty || asJsonList(d.listing['items']).isNotEmpty)
          SliverToBoxAdapter(child: _Block(title: 'Technical specifications', child: _ListingView(d.listing))),
        if (d.description.isNotEmpty)
          SliverToBoxAdapter(child: _Block(title: 'Product description', child: Text(d.description, style: t.bodyMedium?.copyWith(height: 1.6)))),
        if (d.tags.isNotEmpty)
          SliverToBoxAdapter(
            child: _Block(
              title: 'Related searches',
              child: Wrap(spacing: 8, runSpacing: 8, children: [for (final tag in d.tags) ActionChip(label: Text(tag), onPressed: () => context.push('/search?q=${Uri.encodeQueryComponent(tag)}'))]),
            ),
          ),
        if (d.related.isNotEmpty) ...[
          SliverToBoxAdapter(child: SectionHeading('Similar products', onAction: p.category == null ? null : () => context.push('/category/${p.category!.slug}'))),
          SliverToBoxAdapter(
            child: SizedBox(
              height: ProductCardVertical.extentFor(context, 168, withCta: false),
              child: ListView.separated(
                padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
                scrollDirection: Axis.horizontal,
                itemCount: d.related.length,
                separatorBuilder: (_, _) => const SizedBox(width: 10),
                itemBuilder: (_, i) => ProductCardVertical(product: d.related[i], width: 168),
              ),
            ),
          ),
        ],
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Space.gutter, Space.lg, Space.gutter, Space.xl),
            child: Center(
              child: TextButton.icon(
                onPressed: () => context.push('/request/report?subject=${Uri.encodeQueryComponent('Report listing: ${p.title}')}'),
                icon: const Icon(LucideIcons.flag, size: 16, color: AppColors.muted),
                label: const Text('Report this listing', style: TextStyle(color: AppColors.muted)),
              ),
            ),
          ),
        ),
      ]),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          padding: const EdgeInsets.fromLTRB(Space.gutter, 10, Space.gutter, 10),
          decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: AppColors.line))),
          child: d.buyOptions.isNotEmpty
              ? Row(children: [
                  Expanded(
                    child: FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: AppColors.accent, minimumSize: const Size(0, 50), padding: const EdgeInsets.symmetric(horizontal: 8)),
                      onPressed: d.stockQty == 0 ? null : () => showBuySheet(context, ref, productId: p.id, options: d.buyOptions, buyNow: false, from: '/product/${p.slug}'),
                      icon: const Icon(LucideIcons.shoppingCart, size: 18),
                      label: const Text('Add to Cart', maxLines: 1),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: AppColors.primary, minimumSize: const Size(0, 50), padding: const EdgeInsets.symmetric(horizontal: 8)),
                      onPressed: d.stockQty == 0 ? null : () => showBuySheet(context, ref, productId: p.id, options: d.buyOptions, buyNow: true, from: '/product/${p.slug}'),
                      icon: const Icon(LucideIcons.zap, size: 18),
                      label: const Text('Buy Now', maxLines: 1),
                    ),
                  ),
                ])
              : Row(children: [
                  Expanded(
                    flex: 2,
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 10)),
                      onPressed: () => context.push(Uri(path: '/rfq/new', queryParameters: {'title': p.title, 'source': 'product-page'}).toString()),
                      child: const Text('Get Quotes', maxLines: 1),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    flex: 3,
                    child: FilledButton.icon(onPressed: () => showEnquirySheet(context, product: p), icon: const Icon(LucideIcons.send, size: 18), label: const Text('Send Enquiry')),
                  ),
                ]),
        ),
      ),
    );
  }
}

/// Seller's models: front / rear brakes, suspension, tyres … plus colours and price list.
class _ListingView extends StatelessWidget {
  const _ListingView(this.listing);
  final Json listing;

  Widget _row(String k, String v, bool shade) => Container(
        color: shade ? AppColors.surface : Colors.white,
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(flex: 2, child: Text(k, style: const TextStyle(color: AppColors.muted, fontSize: 13.5))),
          Expanded(flex: 3, child: Text(v, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5))),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final models = asJsonList(listing['models']);
    final items = asJsonList(listing['items']);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (final m in models)
        Container(
          margin: const EdgeInsets.only(bottom: Space.sm),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.md), border: Border.all(color: AppColors.line)),
          clipBehavior: Clip.antiAlias,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (str(m['name']).isNotEmpty || str(m['colors']).isNotEmpty)
              Container(
                color: const Color(0xFFEAF1FF),
                padding: const EdgeInsets.all(10),
                child: Text(
                  [str(m['name']), if (str(m['colors']).isNotEmpty) 'Colours: ${str(m['colors'])}'].where((x) => x.isNotEmpty).join(' · '),
                  style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.navy),
                ),
              ),
            for (final (i, s) in asJsonList(m['specs']).indexed) _row(str(s['label']), str(s['value']), i.isEven),
            if (m['dealerPriceMinor'] != null) _row('Dealer price', formatInr(intOf(m['dealerPriceMinor'])), false),
            if (m['mrpMinor'] != null) _row('MRP', formatInr(intOf(m['mrpMinor'])), false),
            for (final r in asJsonList(m['pricing'])) _row(str(r['label']), formatInr(intOf(r['priceMinor'])), false),
          ]),
        ),
      for (final it in items)
        _row(
          str(it['group']).isEmpty ? str(it['name']) : '${str(it['group'])}: ${str(it['name'])}',
          '${it['priceMinor'] == null ? 'On request' : formatInr(intOf(it['priceMinor']))}${it['moq'] == null ? '' : ' · MOQ ${it['moq']}'}',
          false,
        ),
      if (str(listing['notes']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(str(listing['notes']))),
    ]);
  }
}

class _StockLine extends StatelessWidget {
  const _StockLine(this.qty);
  final int? qty;
  @override
  Widget build(BuildContext context) {
    final q = qty;
    final (text, color) = q == null
        ? ('In stock', AppColors.success)
        : q <= 0
            ? ('Out of stock', AppColors.error)
            : q <= 5
                ? ('Only $q left — order soon', AppColors.accentText)
                : ('In stock', AppColors.success);
    return Row(children: [
      Icon(q != null && q <= 0 ? LucideIcons.circleX : LucideIcons.circleCheck, size: 16, color: color),
      const SizedBox(width: 6),
      Text(text, style: TextStyle(fontWeight: FontWeight.w700, color: color, fontSize: 13)),
    ]);
  }
}

class _Fact extends StatelessWidget {
  const _Fact({required this.icon, required this.label, required this.value});
  final IconData icon;
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          margin: const EdgeInsets.only(right: 8),
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(Radii.md)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(icon, size: 16, color: AppColors.accentText),
            const SizedBox(height: 6),
            Text(label, style: const TextStyle(fontSize: 11, color: AppColors.muted)),
            Text(value, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
          ]),
        ),
      );
}

class _Block extends StatelessWidget {
  const _Block({required this.title, required this.child});
  final String title;
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: Space.xs),
        color: Colors.white,
        padding: const EdgeInsets.all(Space.gutter),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Semantics(header: true, child: Text(title, style: Theme.of(context).textTheme.titleMedium)),
          const SizedBox(height: Space.sm),
          child,
        ]),
      );
}

class _SupplierBlock extends StatelessWidget {
  const _SupplierBlock({required this.supplier, required this.onContact});
  final SupplierSummary supplier;
  final VoidCallback onContact;
  @override
  Widget build(BuildContext context) {
    final s = supplier;
    return _Block(
      title: 'Sold by',
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        InkWell(
          borderRadius: BorderRadius.circular(Radii.md),
          onTap: () => context.push('/supplier/${s.slug}'),
          child: Row(children: [
            SupplierAvatar(name: s.name, size: 52),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(s.name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                const SizedBox(height: 3),
                Text([kBusinessTypes[s.businessType] ?? s.businessType, s.location].where((x) => x.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 12.5, color: AppColors.muted)),
                const SizedBox(height: 5),
                Wrap(spacing: 6, children: [
                  if (s.verified) const VerifiedBadge() else const StatusChip('Verification pending'),
                ]),
              ]),
            ),
            const Icon(LucideIcons.chevronRight, color: AppColors.subtle),
          ]),
        ),
        const SizedBox(height: Space.sm),
        Row(children: [
          if (s.yearEstablished != null) _MiniStat('Since', '${s.yearEstablished}'),
          if (s.responseRate != null) _MiniStat('Response', '${s.responseRate}%'),
          if (s.employeeRange != null) _MiniStat('Team', s.employeeRange!),
          _MiniStat('Products', '${s.productCount}'),
        ]),
        const SizedBox(height: Space.sm),
        SizedBox(width: double.infinity, child: OutlinedButton.icon(onPressed: onContact, icon: const Icon(LucideIcons.messageSquare, size: 18), label: const Text('Ask the seller'))),
      ]),
    );
  }
}

class _MiniStat extends StatelessWidget {
  const _MiniStat(this.label, this.value);
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Expanded(
        child: Column(children: [
          Text(value, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.navy)),
          Text(label, style: const TextStyle(fontSize: 11, color: AppColors.muted)),
        ]),
      );
}

class _ProductSkeleton extends StatelessWidget {
  const _ProductSkeleton();
  @override
  Widget build(BuildContext context) => const SingleChildScrollView(
        physics: NeverScrollableScrollPhysics(),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          AspectRatio(aspectRatio: 1, child: Skeleton(height: double.infinity, radius: 0)),
          Padding(
            padding: EdgeInsets.all(Space.gutter),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Skeleton(width: 80, height: 18),
              SizedBox(height: 12),
              Skeleton(height: 22),
              SizedBox(height: 8),
              Skeleton(width: 220, height: 22),
              SizedBox(height: 20),
              Skeleton(width: 160, height: 30),
            ]),
          ),
        ]),
      );
}
