import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../data/repositories/catalog_repository.dart';
import 'product_browser.dart';

class ProductListScreen extends StatelessWidget {
  const ProductListScreen({super.key, required this.title, this.q, this.category, this.sub, this.state, this.sort});
  final String title;
  final String? q;
  final String? category;
  final String? sub;
  final String? state;
  final String? sort;

  @override
  Widget build(BuildContext context) {
    final featured = title.toLowerCase().startsWith('featured');
    return Scaffold(
      appBar: AppBar(
        title: Text(title),
        actions: [IconButton(tooltip: 'Search', icon: const Icon(LucideIcons.search), onPressed: () => context.push('/search'))],
      ),
      body: ProductBrowser(
        initial: ProductQuery(q: q, category: category, sub: sub, state: state, sort: sort ?? 'relevance', featured: featured),
      ),
    );
  }
}
