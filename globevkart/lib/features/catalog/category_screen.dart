import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/tokens.dart';
import '../../data/providers.dart';
import '../../data/repositories/catalog_repository.dart';
import '../../widgets/net_image.dart';
import '../../widgets/states.dart';
import 'product_browser.dart';

class CategoryScreen extends ConsumerWidget {
  const CategoryScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(categoryProvider(slug));
    final name = async.value?.category.name;
    return Scaffold(
      appBar: AppBar(
        title: Text(name ?? 'Category'),
        actions: [IconButton(tooltip: 'Search', icon: const Icon(LucideIcons.search), onPressed: () => context.push('/search'))],
      ),
      body: async.when(
        loading: () => const FullScreenLoader(),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(categoryProvider(slug))),
        data: (d) {
          final c = d.category;
          // A sub-category slug opens its parent with the sub filter applied.
          final parentSlug = d.parent?.slug;
          return ProductBrowser(
            initial: ProductQuery(category: parentSlug ?? c.slug, sub: parentSlug != null ? c.slug : null),
            subcategories: parentSlug == null ? d.children : const [],
            headerSlivers: [
              SliverToBoxAdapter(
                child: Container(
                  margin: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
                  decoration: BoxDecoration(color: AppColors.cream, borderRadius: BorderRadius.circular(Radii.xl), border: Border.all(color: const Color(0xFFD3EEDB))),
                  clipBehavior: Clip.antiAlias,
                  child: Row(children: [
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.all(Space.md),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(c.name, style: Theme.of(context).textTheme.titleLarge),
                          const SizedBox(height: 4),
                          Text(c.description, maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AppColors.muted, height: 1.45)),
                          const SizedBox(height: 10),
                          InkWell(
                            onTap: () => context.push(Uri(path: '/rfq/new', queryParameters: {'title': c.name, 'category': d.parent?.id ?? c.id}).toString()),
                            child: const Row(mainAxisSize: MainAxisSize.min, children: [
                              Text('Get quotes for this category', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: AppColors.accentText)),
                              SizedBox(width: 4),
                              Icon(LucideIcons.arrowRight, size: 15, color: AppColors.accentText),
                            ]),
                          ),
                        ]),
                      ),
                    ),
                    SizedBox(width: 110, height: 130, child: NetImage(c.image, fit: BoxFit.cover, background: AppColors.creamDeep)),
                  ]),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
