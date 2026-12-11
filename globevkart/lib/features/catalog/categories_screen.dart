import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/tokens.dart';
import '../../data/models/catalog.dart';
import '../../data/providers.dart';
import '../../widgets/icon_map.dart';
import '../../widgets/net_image.dart';
import '../../widgets/states.dart';

/// All categories with expandable sub-categories (two-level tree from `/categories`).
class CategoriesScreen extends ConsumerWidget {
  const CategoriesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(categoriesProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('All Categories'),
        actions: [IconButton(tooltip: 'Search', icon: const Icon(LucideIcons.search), onPressed: () => context.push('/search'))],
      ),
      body: async.when(
        loading: () => const ListSkeleton(count: 7),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(categoriesProvider)),
        data: (cats) => RefreshIndicator(
          color: AppColors.accent,
          onRefresh: () {
            ref.invalidate(homeProvider);
            return ref.refresh(categoriesProvider.future);
          },
          child: ListView.separated(
            padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, Space.xl),
            itemCount: cats.length,
            separatorBuilder: (_, _) => const SizedBox(height: Space.sm),
            itemBuilder: (_, i) => _CategoryCard(category: cats[i]),
          ),
        ),
      ),
    );
  }
}

class _CategoryCard extends StatefulWidget {
  const _CategoryCard({required this.category});
  final Category category;
  @override
  State<_CategoryCard> createState() => _CategoryCardState();
}

class _CategoryCardState extends State<_CategoryCard> {
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    final c = widget.category;
    return Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: const BorderSide(color: AppColors.line)),
      clipBehavior: Clip.antiAlias,
      child: Column(children: [
        InkWell(
          onTap: () => context.push('/category/${c.slug}'),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              SizedBox(width: 72, height: 72, child: ClipRRect(borderRadius: BorderRadius.circular(12), child: NetImage(c.image, fit: BoxFit.cover, background: AppColors.cream))),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Icon(categoryIcon(c.slug, c.icon), size: 16, color: AppColors.accentText),
                    const SizedBox(width: 6),
                    Expanded(child: Text(c.name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15))),
                  ]),
                  const SizedBox(height: 4),
                  Text(c.description, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AppColors.muted, height: 1.4)),
                  const SizedBox(height: 4),
                  Text('${c.productCount} products · ${c.children.length} sub-categories', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.navy)),
                ]),
              ),
              IconButton(
                tooltip: _open ? 'Hide sub-categories' : 'Show sub-categories',
                onPressed: () => setState(() => _open = !_open),
                icon: AnimatedRotation(turns: _open ? 0.5 : 0, duration: const Duration(milliseconds: 200), child: const Icon(LucideIcons.chevronDown, size: 20)),
              ),
            ]),
          ),
        ),
        AnimatedCrossFade(
          duration: const Duration(milliseconds: 200),
          crossFadeState: _open ? CrossFadeState.showSecond : CrossFadeState.showFirst,
          firstChild: const SizedBox(width: double.infinity),
          secondChild: Container(
            width: double.infinity,
            color: AppColors.surface,
            padding: const EdgeInsets.all(12),
            child: Wrap(spacing: 8, runSpacing: 8, children: [
              for (final s in c.children)
                ActionChip(
                  label: Text('${s.name} · ${s.productCount}'),
                  onPressed: () => context.push(Uri(path: '/products', queryParameters: {'category': c.slug, 'sub': s.slug, 'title': s.name}).toString()),
                ),
            ]),
          ),
        ),
      ]),
    );
  }
}
