import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:smooth_page_indicator/smooth_page_indicator.dart';

import '../../app/links.dart';
import '../../core/theme/tokens.dart';
import '../../data/models/catalog.dart' as m;
import '../../data/providers.dart';
import '../../widgets/logo.dart';
import '../../widgets/net_image.dart';
import '../../widgets/product_card.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';
import '../notifications/notifications_screen.dart';
import '../shop/shop_screens.dart' show CartAction;

/// Home (design: "Home Screen"): logo bar, search, promo banner, category circles, Top Deals grid.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  Future<void> _refresh(WidgetRef ref) async {
    ref.invalidate(homeProvider);
    ref.invalidate(featuredProductsProvider);
    ref.invalidate(newArrivalsProvider);
    ref.invalidate(trendingProvider);
    await ref.read(homeProvider.future);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final home = ref.watch(homeProvider);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: Colors.white,
        drawer: const _HomeDrawer(),
        body: SafeArea(
          bottom: false,
          child: Column(children: [
            const _TopBar(),
            Expanded(
              child: home.when(
                loading: () => const _HomeSkeleton(),
                error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(homeProvider)),
                data: (data) => RefreshIndicator(
                  color: AppColors.primary,
                  onRefresh: () => _refresh(ref),
                  child: CustomScrollView(slivers: [
                    const SliverToBoxAdapter(child: _SearchBox()),
                    SliverToBoxAdapter(child: _PromoCarousel(banners: data.banners)),
                    SliverToBoxAdapter(child: _CategoryCircles(categories: data.categories)),
                    SliverToBoxAdapter(
                      child: _Heading('Top Deals', onSeeAll: () => context.push('/products?sort=popular&title=Top%20Deals')),
                    ),
                    _ProductGrid(provider: featuredProductsProvider, fallback: newArrivalsProvider, max: 6),
                    SliverToBoxAdapter(
                      child: _Heading('New Arrivals', onSeeAll: () => context.push('/products?sort=newest&title=New%20Arrivals')),
                    ),
                    SliverToBoxAdapter(child: _ProductRail(provider: newArrivalsProvider)),
                    const SliverToBoxAdapter(child: _TrustRow()),
                    SliverToBoxAdapter(
                      child: _Heading('Trending Now', onSeeAll: () => context.push('/products?sort=popular&title=Trending')),
                    ),
                    _ProductGrid(provider: trendingProvider, max: 8),
                    const SliverToBoxAdapter(child: _SellBanner()),
                    const SliverToBoxAdapter(child: SizedBox(height: Space.xl)),
                  ]),
                ),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

class _TopBar extends StatelessWidget {
  const _TopBar();
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 4, 4, 0),
        child: SizedBox(
          height: 60,
          child: Row(children: [
            Builder(builder: (context) => IconButton(tooltip: 'Menu', onPressed: () => Scaffold.of(context).openDrawer(), icon: const Icon(LucideIcons.menu))),
            const Expanded(child: Center(child: BrandLogo(size: 40, showTagline: true))),
            const NotificationBell(color: AppColors.slate),
            const CartAction(),
          ]),
        ),
      );
}

class _SearchBox extends StatelessWidget {
  const _SearchBox();
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(Space.gutter, Space.xs, Space.gutter, Space.sm),
        child: Semantics(
          button: true,
          label: 'Search for products',
          child: Material(
            color: Colors.white,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.md), side: const BorderSide(color: AppColors.line)),
            child: InkWell(
              borderRadius: BorderRadius.circular(Radii.md),
              onTap: () => context.push('/search'),
              child: const SizedBox(
                height: 48,
                child: Row(children: [
                  SizedBox(width: 14),
                  Icon(LucideIcons.search, size: 20, color: AppColors.muted),
                  SizedBox(width: 10),
                  Expanded(child: Text('Search for products...', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: AppColors.subtle, fontSize: 14.5))),
                ]),
              ),
            ),
          ),
        ),
      );
}

/// Blue promo cards ("Big Savings — Up to 70% OFF" + orange Shop Now), auto-rotating.
class _PromoCarousel extends StatefulWidget {
  const _PromoCarousel({required this.banners});
  final List<m.Banner> banners;
  @override
  State<_PromoCarousel> createState() => _PromoCarouselState();
}

class _PromoCarouselState extends State<_PromoCarousel> {
  final _pc = PageController();
  Timer? _timer;

  List<m.Banner> get _items => widget.banners.isNotEmpty
      ? widget.banners
      : const [m.Banner(placement: 'hero-center', title: 'Big Savings\nUp to 70% OFF', ctaLabel: 'Shop Now', ctaHref: '/products?sort=popular&title=Top%20Deals')];

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _timer?.cancel();
    if (!MediaQuery.disableAnimationsOf(context) && _items.length > 1) {
      _timer = Timer.periodic(const Duration(seconds: 5), (_) {
        if (!_pc.hasClients) return;
        _pc.animateToPage(((_pc.page ?? 0).round() + 1) % _items.length, duration: const Duration(milliseconds: 450), curve: Curves.easeOutCubic);
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pc.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    return Column(children: [
      SizedBox(
        height: 150,
        child: PageView.builder(
          controller: _pc,
          itemCount: items.length,
          itemBuilder: (_, i) => Padding(padding: const EdgeInsets.symmetric(horizontal: Space.gutter), child: _PromoCard(banner: items[i], index: i)),
        ),
      ),
      if (items.length > 1) ...[
        const SizedBox(height: 8),
        SmoothPageIndicator(
          controller: _pc,
          count: items.length,
          effect: const ExpandingDotsEffect(dotHeight: 6, dotWidth: 6, expansionFactor: 3, spacing: 5, activeDotColor: AppColors.primary, dotColor: Color(0xFFD5DCE8)),
        ),
      ],
    ]);
  }
}

class _PromoCard extends StatelessWidget {
  const _PromoCard({required this.banner, required this.index});
  final m.Banner banner;
  final int index;

  @override
  Widget build(BuildContext context) {
    final b = banner;
    final orange = b.theme == 'orange';
    // An admin "full poster" is a finished image with its own text.
    if (b.poster && (b.image ?? '').isNotEmpty) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(Radii.lg),
        child: InkWell(onTap: () => openSitePath(context, b.ctaHref), child: NetImage(b.image!, fit: BoxFit.cover, semanticLabel: b.imageAlt)),
      );
    }
    return Material(
      clipBehavior: Clip.antiAlias,
      borderRadius: BorderRadius.circular(Radii.lg),
      child: Ink(
        decoration: BoxDecoration(gradient: orange ? AppGradients.orange : AppGradients.brand),
        child: InkWell(
          onTap: b.ctaHref.isEmpty ? null : () => openSitePath(context, b.ctaHref),
          child: Stack(children: [
            Positioned(
              right: -10,
              top: 0,
              bottom: 0,
              width: 170,
              child: (b.image ?? '').isNotEmpty
                  ? NetImage(b.image!, fit: BoxFit.contain, semanticLabel: b.imageAlt)
                  : ExcludeSemantics(child: Image.asset('assets/brand/emblem-art.png', fit: BoxFit.contain, opacity: const AlwaysStoppedAnimation(0.95))),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 16, 150, 16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                Text(b.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 19, height: 1.2, fontWeight: FontWeight.w800)),
                if (b.subtitle.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(b.subtitle, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white70, fontSize: 12, height: 1.3)),
                ],
                const SizedBox(height: 10),
                if (b.ctaLabel.isNotEmpty)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                    decoration: BoxDecoration(color: orange ? Colors.white : AppColors.accent, borderRadius: BorderRadius.circular(Radii.sm)),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Text(b.ctaLabel, style: TextStyle(color: orange ? AppColors.accentText : AppColors.slate, fontWeight: FontWeight.w700, fontSize: 12.5)),
                      const SizedBox(width: 4),
                      Icon(LucideIcons.arrowRight, size: 14, color: orange ? AppColors.accentText : AppColors.slate),
                    ]),
                  ),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Round category icons (Mobiles, Fashion, Electronics, Home & Kitchen …).
class _CategoryCircles extends StatelessWidget {
  const _CategoryCircles({required this.categories});
  final List<m.Category> categories;
  @override
  Widget build(BuildContext context) {
    if (categories.isEmpty) return const SizedBox(height: Space.sm);
    return SizedBox(
      height: 112,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
        scrollDirection: Axis.horizontal,
        itemCount: categories.length,
        separatorBuilder: (_, _) => const SizedBox(width: 14),
        itemBuilder: (_, i) {
          final c = categories[i];
          return InkWell(
            borderRadius: BorderRadius.circular(Radii.md),
            onTap: () => context.push('/category/${c.slug}'),
            child: SizedBox(
              width: 68,
              child: Column(children: [
                Container(
                  width: 58,
                  height: 58,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: AppColors.blueSoft, border: Border.all(color: AppColors.line)),
                  clipBehavior: Clip.antiAlias,
                  child: (c.image ?? '').isNotEmpty ? NetImage(c.image!, fit: BoxFit.cover, semanticLabel: c.name) : const Icon(LucideIcons.shoppingBag, color: AppColors.primary),
                ),
                const SizedBox(height: 6),
                Text(c.name, maxLines: 2, textAlign: TextAlign.center, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, height: 1.2, fontWeight: FontWeight.w600, color: AppColors.slate)),
              ]),
            ),
          );
        },
      ),
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading(this.title, {this.onSeeAll});
  final String title;
  final VoidCallback? onSeeAll;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.xs, Space.xs),
        child: Row(children: [
          Expanded(child: Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.slate))),
          if (onSeeAll != null)
            TextButton(
              onPressed: onSeeAll,
              child: const Row(mainAxisSize: MainAxisSize.min, children: [Text('See All'), SizedBox(width: 2), Icon(LucideIcons.chevronRight, size: 16)]),
            ),
        ]),
      );
}

/// Two-column product grid; hidden when empty (optionally falls back to another list).
class _ProductGrid extends ConsumerWidget {
  const _ProductGrid({required this.provider, this.fallback, this.max = 6});
  final FutureProvider<List<m.ProductSummary>> provider;
  final FutureProvider<List<m.ProductSummary>>? fallback;
  final int max;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    var async = ref.watch(provider);
    if (async.hasValue && async.value!.isEmpty && fallback != null) async = ref.watch(fallback!);
    final width = (MediaQuery.sizeOf(context).width - Space.gutter * 2 - Space.sm) / 2;
    final extent = ProductCardVertical.extentFor(context, width);
    return SliverPadding(
      padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
      sliver: async.when(
        loading: () => SliverGrid.builder(
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: Space.sm, crossAxisSpacing: Space.sm, mainAxisExtent: extent),
          itemCount: 4,
          itemBuilder: (_, _) => const ProductCardSkeleton(),
        ),
        error: (e, _) => SliverToBoxAdapter(child: ErrorState(error: e, compact: true, onRetry: () => ref.invalidate(provider))),
        data: (items) => items.isEmpty
            ? const SliverToBoxAdapter(child: EmptyState(compact: true, title: 'New products are on the way'))
            : SliverGrid.builder(
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: Space.sm, crossAxisSpacing: Space.sm, mainAxisExtent: extent),
                itemCount: items.length.clamp(0, max),
                itemBuilder: (_, i) => ProductCardVertical(product: items[i]),
              ),
      ),
    );
  }
}

class _ProductRail extends ConsumerWidget {
  const _ProductRail({required this.provider});
  final FutureProvider<List<m.ProductSummary>> provider;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final items = ref.watch(provider).value ?? const [];
    if (items.isEmpty) return const SizedBox.shrink();
    return SizedBox(
      height: ProductCardVertical.extentFor(context, 150),
      child: ListView.separated(
        padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
        scrollDirection: Axis.horizontal,
        itemCount: items.length,
        separatorBuilder: (_, _) => const SizedBox(width: 10),
        itemBuilder: (_, i) => ProductCardVertical(width: 150, product: items[i]),
      ),
    );
  }
}

/// Secure Payments · Fast Delivery · Easy Returns (the logo's trust row).
class _TrustRow extends StatelessWidget {
  const _TrustRow();
  @override
  Widget build(BuildContext context) {
    const items = [
      (LucideIcons.shieldCheck, 'Secure\nPayments'),
      (LucideIcons.truck, 'Fast\nDelivery'),
      (LucideIcons.rotateCcw, 'Easy\nReturns'),
      (LucideIcons.globe, 'Worldwide\nShopping'),
    ];
    return Container(
      margin: const EdgeInsets.fromLTRB(Space.gutter, Space.lg, Space.gutter, 0),
      padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
      decoration: BoxDecoration(gradient: AppGradients.brand, borderRadius: BorderRadius.circular(Radii.lg)),
      child: Row(children: [
        for (final (icon, label) in items)
          Expanded(
            child: Column(children: [
              Icon(icon, color: AppColors.accentBright, size: 22),
              const SizedBox(height: 6),
              Text(label, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 11, height: 1.25, fontWeight: FontWeight.w600)),
            ]),
          ),
      ]),
    );
  }
}

class _SellBanner extends ConsumerWidget {
  const _SellBanner();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).user;
    if (user?.isSeller == true) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.fromLTRB(Space.gutter, Space.lg, Space.gutter, 0),
      padding: const EdgeInsets.all(Space.md),
      decoration: BoxDecoration(color: AppColors.accentSoft, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: const Color(0xFFFFD9B3))),
      child: Row(children: [
        const Icon(LucideIcons.store, color: AppColors.accentText, size: 28),
        const SizedBox(width: 12),
        const Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Sell on ZorinMart', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
            SizedBox(height: 2),
            Text('Reach customers across India. Verified sellers only.', style: TextStyle(fontSize: 12, color: AppColors.muted)),
          ]),
        ),
        TextButton(onPressed: () => context.push(user == null ? '/register?role=seller' : '/seller/onboarding'), child: const Text('Start', style: TextStyle(color: AppColors.accentText))),
      ]),
    );
  }
}

class _HomeDrawer extends ConsumerWidget {
  const _HomeDrawer();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).user;
    void go(String path) {
      Navigator.of(context).pop();
      if (path.startsWith('/home') || path.startsWith('/categories') || path.startsWith('/account')) {
        context.go(path);
      } else {
        context.push(path);
      }
    }

    Widget item(IconData icon, String label, String path) => ListTile(leading: Icon(icon, color: AppColors.primary), title: Text(label, style: const TextStyle(fontWeight: FontWeight.w600)), onTap: () => go(path));
    return Drawer(
      backgroundColor: Colors.white,
      child: SafeArea(
        child: ListView(children: [
          const Padding(padding: EdgeInsets.fromLTRB(Space.md, Space.md, Space.md, Space.sm), child: Align(alignment: Alignment.centerLeft, child: BrandLogo(size: 38, showTagline: true))),
          if (user != null) Padding(padding: const EdgeInsets.fromLTRB(Space.md, 0, Space.md, Space.sm), child: Text('Hi, ${user.name}', style: const TextStyle(color: AppColors.muted))),
          const Divider(),
          item(LucideIcons.house, 'Home', '/home'),
          item(LucideIcons.layoutGrid, 'All Categories', '/categories'),
          item(LucideIcons.package, 'My Orders', '/orders'),
          item(LucideIcons.heart, 'Wishlist', '/saved'),
          item(LucideIcons.shoppingCart, 'My Cart', '/cart'),
          item(LucideIcons.store, 'Sell on ZorinMart', user == null ? '/register?role=seller' : '/seller/onboarding'),
          const Divider(),
          item(LucideIcons.circleQuestionMark, 'Help & Support', '/faq'),
          item(LucideIcons.info, 'About ZorinMart', '/page/about'),
        ]),
      ),
    );
  }
}

class _HomeSkeleton extends StatelessWidget {
  const _HomeSkeleton();
  @override
  Widget build(BuildContext context) => const Padding(
        padding: EdgeInsets.all(Space.gutter),
        child: Column(children: [
          Skeleton(height: 48, radius: Radii.md),
          SizedBox(height: Space.md),
          Skeleton(height: 150, radius: Radii.lg),
          SizedBox(height: Space.md),
          Skeleton(height: 80, radius: Radii.lg),
          SizedBox(height: Space.md),
          Skeleton(height: 200, radius: Radii.lg),
        ]),
      );
}
