import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:smooth_page_indicator/smooth_page_indicator.dart';

import '../../app/links.dart';
import '../../core/theme/tokens.dart';
import '../../data/models/catalog.dart' as m;
import '../../widgets/icon_map.dart';
import '../../widgets/logo.dart';
import '../../widgets/net_image.dart';
import '../notifications/notifications_screen.dart';

/// Navy header with logo, search and category chips.
class HomeHeader extends StatelessWidget {
  const HomeHeader({super.key, required this.categories, required this.onSell});
  final List<m.Category> categories;
  final VoidCallback onSell;

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    return Container(
      decoration: const BoxDecoration(
        gradient: AppGradients.brand,
      ),
      padding: EdgeInsets.fromLTRB(Space.gutter, top + Space.sm, Space.gutter, Space.md),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const BrandLogo(size: 30, light: true),
          const Spacer(),
          const NotificationBell(),
          const SizedBox(width: 4),
          Material(
            color: AppColors.accent,
            borderRadius: BorderRadius.circular(Radii.pill),
            child: InkWell(
              borderRadius: BorderRadius.circular(Radii.pill),
              onTap: onSell,
              child: const Padding(
                padding: EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  Icon(LucideIcons.store, size: 16, color: Colors.white),
                  SizedBox(width: 6),
                  Text('Sell', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13.5)),
                ]),
              ),
            ),
          ),
        ]),
        const SizedBox(height: Space.md),
        Semantics(
          button: true,
          label: 'Search products and suppliers',
          child: Material(
            color: Colors.white,
            borderRadius: BorderRadius.circular(Radii.md),
            child: InkWell(
              borderRadius: BorderRadius.circular(Radii.md),
              onTap: () => context.push('/search'),
              child: const SizedBox(
                height: 50,
                child: Row(children: [
                  SizedBox(width: 14),
                  Icon(LucideIcons.search, size: 20, color: AppColors.muted),
                  SizedBox(width: 10),
                  Expanded(child: Text('Search products, brands and more…', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: AppColors.subtle, fontSize: 14.5))),
                  SizedBox(width: 12),
                ]),
              ),
            ),
          ),
        ),
        const SizedBox(height: Space.sm),
        SizedBox(
          height: 36,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: categories.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (_, i) {
              final c = categories[i];
              return Material(
                color: Colors.white.withValues(alpha: 0.12),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.pill), side: BorderSide(color: Colors.white.withValues(alpha: 0.18))),
                child: InkWell(
                  borderRadius: BorderRadius.circular(Radii.pill),
                  onTap: () => context.push('/category/${c.slug}'),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    child: Row(children: [
                      Icon(categoryIcon(c.slug, c.icon), size: 15, color: const Color(0xFF8EF0A6)),
                      const SizedBox(width: 6),
                      Text(c.name, style: const TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w600)),
                    ]),
                  ),
                ),
              );
            },
          ),
        ),
      ]),
    );
  }
}

/// Auto-rotating hero banners from the CMS (pauses when the user prefers reduced motion).
class HeroCarousel extends StatefulWidget {
  const HeroCarousel({super.key, required this.banners});
  final List<m.Banner> banners;
  @override
  State<HeroCarousel> createState() => _HeroCarouselState();
}

class _HeroCarouselState extends State<HeroCarousel> {
  final _pc = PageController(viewportFraction: 0.92);
  Timer? _timer;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _timer?.cancel();
    if (!MediaQuery.disableAnimationsOf(context) && widget.banners.length > 1) {
      _timer = Timer.periodic(const Duration(seconds: 5), (_) {
        if (!_pc.hasClients) return;
        final next = ((_pc.page ?? 0).round() + 1) % widget.banners.length;
        _pc.animateToPage(next, duration: const Duration(milliseconds: 450), curve: Curves.easeOutCubic);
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
    if (widget.banners.isEmpty) return const SizedBox.shrink();
    return Column(children: [
      SizedBox(
        height: 196,
        child: PageView.builder(
          controller: _pc,
          itemCount: widget.banners.length,
          itemBuilder: (_, i) => Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: _BannerCard(banner: widget.banners[i])),
        ),
      ),
      const SizedBox(height: 10),
      SmoothPageIndicator(
        controller: _pc,
        count: widget.banners.length,
        effect: const ExpandingDotsEffect(dotHeight: 6, dotWidth: 6, expansionFactor: 3, spacing: 5, activeDotColor: AppColors.accent, dotColor: Color(0xFFD5DCE8)),
      ),
    ]);
  }
}

class _BannerCard extends StatelessWidget {
  const _BannerCard({required this.banner});
  final m.Banner banner;

  @override
  Widget build(BuildContext context) {
    final b = banner;
    if (b.poster && (b.image ?? '').isNotEmpty) {
      return Semantics(
        button: true,
        label: b.imageAlt.isNotEmpty ? b.imageAlt : b.title,
        child: Material(
          color: Colors.white,
          borderRadius: BorderRadius.circular(Radii.xl),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: () => openSitePath(context, b.ctaHref),
            child: ExcludeSemantics(child: NetImage(b.image, background: Colors.white, fit: BoxFit.contain)),
          ),
        ),
      );
    }
    final (bg, fg, sub) = switch (b.theme) {
      'cream' => (const [Color(0xFFF1FAF3), Color(0xFFDDF3E3)], AppColors.slate, AppColors.muted),
      'green' => (const [Color(0xFFE7F7EE), Color(0xFFD2F0DF)], const Color(0xFF0B4B2C), const Color(0xFF3D6B52)),
      'blue' => (const [Color(0xFFEAF0FF), Color(0xFFD7E2FF)], AppColors.navy, const Color(0xFF475A8C)),
      _ => (const [AppColors.navy, AppColors.blue], Colors.white, const Color(0xFFC9D5F5)),
    };
    final dark = b.theme == 'navy' || !['cream', 'green', 'blue'].contains(b.theme);
    return Semantics(
      button: true,
      label: '${b.title}. ${b.subtitle}',
      child: Material(
        borderRadius: BorderRadius.circular(Radii.xl),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => openSitePath(context, b.ctaHref),
          child: Ink(
            decoration: BoxDecoration(gradient: LinearGradient(colors: bg, begin: Alignment.topLeft, end: Alignment.bottomRight)),
            child: Stack(children: [
              Positioned(
                right: -8,
                bottom: 0,
                top: 18,
                width: 150,
                child: ExcludeSemantics(child: NetImage(b.image, background: Colors.transparent, fit: BoxFit.contain)),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 16, 140, 16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  if (b.eyebrow.isNotEmpty)
                    Text(b.eyebrow.toUpperCase(), style: TextStyle(fontSize: 10.5, letterSpacing: 0.9, fontWeight: FontWeight.w800, color: dark ? const Color(0xFF8EF0A6) : AppColors.accentText)),
                  const SizedBox(height: 6),
                  Text(b.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 19, height: 1.2, fontWeight: FontWeight.w800, color: fg, letterSpacing: -0.3)),
                  const SizedBox(height: 4),
                  Text(b.subtitle, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, height: 1.4, color: sub)),
                  const Spacer(),
                  if (b.ctaLabel.isNotEmpty)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                      decoration: BoxDecoration(color: AppColors.accent, borderRadius: BorderRadius.circular(Radii.pill)),
                      child: Row(mainAxisSize: MainAxisSize.min, children: [
                        Text(b.ctaLabel, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12.5)),
                        const SizedBox(width: 4),
                        const Icon(LucideIcons.arrowRight, size: 14, color: Colors.white),
                      ]),
                    ),
                ]),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}

class QuickAction {
  const QuickAction(this.icon, this.label, this.route, this.color, this.bg);
  final IconData icon;
  final String label;
  final String route;
  final Color color;
  final Color bg;
}

class QuickActionsGrid extends StatelessWidget {
  const QuickActionsGrid({super.key, required this.actions});
  final List<QuickAction> actions;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line), boxShadow: Shadows.card),
          child: LayoutBuilder(builder: (context, c) {
            final w = c.maxWidth / 4;
            return Wrap(
              runSpacing: 12,
              children: [
                for (final a in actions)
                  SizedBox(
                    width: w,
                    child: Semantics(
                      button: true,
                      label: a.label,
                      excludeSemantics: true,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(Radii.md),
                        onTap: () => context.push(a.route),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          child: Column(children: [
                            Container(width: 48, height: 48, decoration: BoxDecoration(color: a.bg, borderRadius: BorderRadius.circular(14)), child: Icon(a.icon, color: a.color, size: 22)),
                            const SizedBox(height: 6),
                            Text(a.label, textAlign: TextAlign.center, maxLines: 2, style: const TextStyle(fontSize: 11.5, height: 1.25, fontWeight: FontWeight.w600, color: AppColors.slate)),
                          ]),
                        ),
                      ),
                    ),
                  ),
              ],
            );
          }),
        ),
      );
}

class TrustStrip extends StatelessWidget {
  const TrustStrip({super.key, required this.items});
  final List<m.IconText> items;
  @override
  Widget build(BuildContext context) => SizedBox(
        height: 76,
        child: ListView.separated(
          padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
          scrollDirection: Axis.horizontal,
          itemCount: items.length,
          separatorBuilder: (_, _) => const SizedBox(width: 10),
          itemBuilder: (_, i) => Container(
            width: 230,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: AppColors.cream, borderRadius: BorderRadius.circular(Radii.md), border: Border.all(color: const Color(0xFFD3EEDB))),
            child: Row(children: [
              Icon(lucideByName(items[i].icon), color: AppColors.accentText, size: 24),
              const SizedBox(width: 10),
              Expanded(
                child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(items[i].title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                  Text(items[i].text, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: AppColors.muted, height: 1.3)),
                ]),
              ),
            ]),
          ),
        ),
      );
}

class CategoryTile extends StatelessWidget {
  const CategoryTile({super.key, required this.category});
  final m.Category category;
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: '${category.name}, ${category.productCount} products',
        excludeSemantics: true,
        child: Material(
          color: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: const BorderSide(color: AppColors.line)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: () => context.push('/category/${category.slug}'),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(child: NetImage(category.image, fit: BoxFit.cover, background: AppColors.cream)),
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(category.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                  Text('${category.productCount} products', style: const TextStyle(fontSize: 11.5, color: AppColors.muted)),
                ]),
              ),
            ]),
          ),
        ),
      );
}

/// Heading of a homepage category section ("Mobiles … View all").
class CategorySectionHeader extends StatelessWidget {
  const CategorySectionHeader({super.key, required this.section});
  final m.CategorySection section;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(Space.gutter, Space.xl, Space.gutter, Space.sm),
      child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Semantics(header: true, child: Text(section.name, style: t.titleLarge)),
            if (section.description.isNotEmpty)
              Padding(padding: const EdgeInsets.only(top: 2), child: Text(section.description, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.bodySmall)),
          ]),
        ),
        TextButton(onPressed: () => context.push('/category/${section.slug}'), child: const Text('View all')),
      ]),
    );
  }
}

/// Sub-category card: picture, name, a few products and "View All".
class SectionCardTile extends StatelessWidget {
  const SectionCardTile({super.key, required this.card, required this.parentSlug});
  final m.SectionCard card;
  final String parentSlug;
  void _open(BuildContext context) => card.slug == parentSlug
      ? context.push('/category/$parentSlug')
      : context.push(Uri(path: '/products', queryParameters: {'category': parentSlug, 'sub': card.slug, 'title': card.name}).toString());
  @override
  Widget build(BuildContext context) => Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(Radii.lg),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => _open(context),
          child: Container(
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              AspectRatio(aspectRatio: 1.1, child: Padding(padding: const EdgeInsets.all(6), child: NetImage(card.image, fit: BoxFit.contain, background: Colors.white))),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(10, 4, 10, 8),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(card.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: AppColors.navy)),
                    Text('${card.productCount} ${card.productCount == 1 ? 'product' : 'products'}', style: const TextStyle(fontSize: 11, color: AppColors.muted)),
                    const SizedBox(height: 4),
                    for (final p in card.items.take(3))
                      GestureDetector(
                        onTap: () => context.push('/product/${p.slug}'),
                        child: Padding(
                          padding: const EdgeInsets.only(top: 2),
                          child: Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: AppColors.muted)),
                        ),
                      ),
                    const Spacer(),
                    const Row(children: [
                      Text('View All', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.accentText)),
                      Icon(LucideIcons.chevronRight, size: 14, color: AppColors.accentText),
                    ]),
                  ]),
                ),
              ),
            ]),
          ),
        ),
      );
}

/// Cream showcase block: category tiles with their sub-categories as chips.
class ShowcaseBlock extends StatelessWidget {
  const ShowcaseBlock({super.key, required this.section});
  final m.ShowcaseSection section;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Container(
      margin: const EdgeInsets.fromLTRB(Space.gutter, Space.lg, Space.gutter, 0),
      padding: const EdgeInsets.all(Space.md),
      decoration: BoxDecoration(color: AppColors.cream, borderRadius: BorderRadius.circular(Radii.xl), border: Border.all(color: const Color(0xFFD3EEDB))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Semantics(header: true, child: Text(section.title, style: t.titleLarge)),
        if (section.subtitle.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text(section.subtitle, style: t.bodySmall)),
        const SizedBox(height: Space.sm),
        for (final c in section.categories)
          Padding(
            padding: const EdgeInsets.only(top: Space.xs),
            child: Material(
              color: Colors.white,
              borderRadius: BorderRadius.circular(Radii.md),
              child: InkWell(
                borderRadius: BorderRadius.circular(Radii.md),
                onTap: () => context.push('/category/${c.slug}'),
                child: Padding(
                  padding: const EdgeInsets.all(10),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    SizedBox(width: 64, height: 64, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: NetImage(c.image, fit: BoxFit.cover, background: AppColors.creamDeep))),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          Expanded(child: Text(c.name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14))),
                          Text('${c.productCount}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.accentText)),
                          const Icon(LucideIcons.chevronRight, size: 16, color: AppColors.subtle),
                        ]),
                        const SizedBox(height: 6),
                        Wrap(spacing: 6, runSpacing: 6, children: [
                          for (final s in c.children.take(4))
                            InkWell(
                              borderRadius: BorderRadius.circular(Radii.pill),
                              onTap: () => context.push(Uri(path: '/products', queryParameters: {'category': c.slug, 'sub': s.slug, 'title': s.name}).toString()),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                                decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(Radii.pill)),
                                child: Text(s.name, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.navy)),
                              ),
                            ),
                        ]),
                      ]),
                    ),
                  ]),
                ),
              ),
            ),
          ),
      ]),
    );
  }
}

class RegionCard extends StatelessWidget {
  const RegionCard({super.key, required this.region, this.width = 150});
  final m.Region region;
  final double width;
  @override
  Widget build(BuildContext context) => SizedBox(
        width: width,
        child: Semantics(
          button: true,
          label: '${region.name}, ${region.productCount} products',
          excludeSemantics: true,
          child: Material(
            borderRadius: BorderRadius.circular(Radii.lg),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () => context.push('/region/${region.slug}'),
              child: Stack(fit: StackFit.expand, children: [
                NetImage(region.image, fit: BoxFit.cover, background: AppColors.blueSoft),
                const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Colors.transparent, Color(0xD9041B52)], stops: [0.35, 1]))),
                Positioned(
                  left: 10,
                  right: 10,
                  bottom: 10,
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(region.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 14)),
                    Text(region.tagline.isNotEmpty ? region.tagline : '${region.productCount} products', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFFD6DFF5), fontSize: 11)),
                  ]),
                ),
              ]),
            ),
          ),
        ),
      );
}

class StepsBlock extends StatelessWidget {
  const StepsBlock({super.key, required this.title, required this.steps});
  final String title;
  final List<m.IconText> steps;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
        child: Container(
          padding: const EdgeInsets.all(Space.md),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.xl), border: Border.all(color: AppColors.line)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Semantics(header: true, child: Text(title, style: Theme.of(context).textTheme.titleLarge)),
            const SizedBox(height: Space.sm),
            for (var i = 0; i < steps.length; i++)
              IntrinsicHeight(
                child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Column(children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(color: i.isEven ? AppColors.accentSoft : AppColors.blueSoft, shape: BoxShape.circle),
                      child: Icon(lucideByName(steps[i].icon), size: 19, color: i.isEven ? AppColors.accentText : AppColors.blue),
                    ),
                    if (i < steps.length - 1) Expanded(child: Container(width: 2, margin: const EdgeInsets.symmetric(vertical: 4), color: AppColors.line)),
                  ]),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Padding(
                      padding: EdgeInsets.only(top: 2, bottom: i < steps.length - 1 ? 14 : 0),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${i + 1}. ${steps[i].title}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5)),
                        const SizedBox(height: 2),
                        Text(steps[i].text, style: const TextStyle(fontSize: 12.5, color: AppColors.muted, height: 1.45)),
                      ]),
                    ),
                  ),
                ]),
              ),
          ]),
        ),
      );
}

class RfqCtaCard extends StatelessWidget {
  const RfqCtaCard({super.key, required this.titleLines, required this.benefits});
  final List<String> titleLines;
  final List<m.IconText> benefits;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
        child: Container(
          padding: const EdgeInsets.all(Space.lg),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.xl),
            gradient: AppGradients.brand,
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (var i = 0; i < titleLines.length; i++)
              Text(titleLines[i], style: TextStyle(color: i == 0 ? Colors.white : const Color(0xFF8EF0A6), fontSize: 21, fontWeight: FontWeight.w800, height: 1.25, letterSpacing: -0.3)),
            const SizedBox(height: Space.md),
            for (final b in benefits)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Icon(lucideByName(b.icon), size: 17, color: const Color(0xFF8CE0B0)),
                  const SizedBox(width: 8),
                  Expanded(child: Text(b.title, style: const TextStyle(color: Color(0xFFE1E8FA), fontSize: 13, height: 1.4))),
                ]),
              ),
            const SizedBox(height: Space.sm),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: () => context.push('/rfq/new'),
                child: const Row(mainAxisSize: MainAxisSize.min, children: [Icon(LucideIcons.clipboardList, size: 18), SizedBox(width: 8), Text('Post Your Requirement')]),
              ),
            ),
          ]),
        ),
      );
}
