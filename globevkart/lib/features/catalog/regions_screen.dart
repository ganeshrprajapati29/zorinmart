import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/tokens.dart';
import '../../data/providers.dart';
import '../../data/repositories/catalog_repository.dart';
import '../../widgets/net_image.dart';
import '../../widgets/states.dart';
import '../home/home_widgets.dart';
import 'product_browser.dart';

class RegionsScreen extends ConsumerWidget {
  const RegionsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(regionsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Products by Region')),
      body: async.when(
        loading: () => const FullScreenLoader(),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(regionsProvider)),
        data: (regions) => GridView.builder(
          padding: const EdgeInsets.all(Space.gutter),
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: Space.sm, crossAxisSpacing: Space.sm, childAspectRatio: 1.2),
          itemCount: regions.length,
          itemBuilder: (_, i) => RegionCard(region: regions[i], width: double.infinity),
        ),
      ),
    );
  }
}

class RegionScreen extends ConsumerWidget {
  const RegionScreen({super.key, required this.slug});
  final String slug;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(regionProvider(slug));
    return Scaffold(
      appBar: AppBar(title: Text(async.value?.name ?? 'Region')),
      body: async.when(
        loading: () => const FullScreenLoader(),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(regionProvider(slug))),
        data: (r) => ProductBrowser(
          initial: ProductQuery(state: r.slug),
          lockState: true,
          headerSlivers: [
            SliverToBoxAdapter(
              child: Container(
                height: 150,
                margin: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.xl)),
                child: Stack(fit: StackFit.expand, children: [
                  NetImage(r.image, fit: BoxFit.cover, background: AppColors.blueSoft),
                  const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(colors: [Color(0xE6041B52), Color(0x33041B52)]))),
                  Padding(
                    padding: const EdgeInsets.all(Space.md),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.end, children: [
                      Text(r.name, style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                      Text(r.tagline, style: const TextStyle(color: Color(0xFFD6DFF5), fontSize: 13)),
                      const SizedBox(height: 8),
                      Row(children: [
                        _Pill(icon: LucideIcons.package, text: '${r.productCount} products'),
                        if (r.supplierCount != null) ...[const SizedBox(width: 8), _Pill(icon: LucideIcons.factory, text: '${r.supplierCount} suppliers')],
                      ]),
                    ]),
                  ),
                ]),
              ),
            ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, 0),
                child: OutlinedButton.icon(
                  onPressed: () => context.push('/suppliers?state=${r.slug}'),
                  icon: const Icon(LucideIcons.factory, size: 18),
                  label: Text('Suppliers in ${r.name}'),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.icon, required this.text});
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(Radii.pill)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 13, color: Colors.white),
          const SizedBox(width: 5),
          Text(text, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
        ]),
      );
}
