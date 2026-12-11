import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/tokens.dart';
import '../../data/models/catalog.dart';
import '../../data/providers.dart';
import '../../data/repositories/catalog_repository.dart';
import '../../widgets/common.dart';
import '../../widgets/icon_map.dart';
import '../../widgets/net_image.dart';
import '../../widgets/paged_view.dart';
import '../../widgets/states.dart';
import '../../widgets/supplier_card.dart';
import 'product_browser.dart';

/// Search with recent terms, category shortcuts, live product suggestions (debounced) and
/// Products / Suppliers result tabs.
class SearchScreen extends ConsumerStatefulWidget {
  const SearchScreen({super.key, this.initialQuery});
  final String? initialQuery;
  @override
  ConsumerState<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends ConsumerState<SearchScreen> {
  late final _ctrl = TextEditingController(text: widget.initialQuery ?? '');
  final _focus = FocusNode();
  final _debounce = Debouncer();
  String? _submitted;
  List<ProductSummary> _suggestions = const [];
  bool _loadingSuggestions = false;
  int _reqId = 0;

  @override
  void initState() {
    super.initState();
    final q = widget.initialQuery?.trim();
    if (q != null && q.isNotEmpty) _submitted = q;
  }

  @override
  void dispose() {
    _ctrl.dispose();
    _focus.dispose();
    _debounce.dispose();
    super.dispose();
  }

  void _onChanged(String v) {
    setState(() => _submitted = null);
    final q = v.trim();
    if (q.length < 2) {
      setState(() => _suggestions = const []);
      return;
    }
    _debounce(() async {
      final id = ++_reqId;
      setState(() => _loadingSuggestions = true);
      try {
        final res = await ref.read(catalogRepoProvider).products(ProductQuery(q: q), limit: 6);
        if (mounted && id == _reqId) setState(() => _suggestions = res.items);
      } catch (_) {
        // Suggestions are best-effort; the full search still works.
      } finally {
        if (mounted && id == _reqId) setState(() => _loadingSuggestions = false);
      }
    });
  }

  Future<void> _submit(String v) async {
    final q = v.trim();
    if (q.isEmpty) return;
    _focus.unfocus();
    await ref.read(prefsProvider).addRecentSearch(q);
    setState(() => _submitted = q);
  }

  void _searchFor(String q) {
    _ctrl.text = q;
    _submit(q);
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          titleSpacing: 0,
          title: Padding(
            padding: const EdgeInsets.only(right: Space.gutter),
            child: TextField(
              controller: _ctrl,
              focusNode: _focus,
              autofocus: _submitted == null,
              textInputAction: TextInputAction.search,
              onChanged: _onChanged,
              onSubmitted: _submit,
              decoration: InputDecoration(
                hintText: 'Search products, brands, suppliers',
                contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                prefixIcon: const Icon(LucideIcons.search, size: 18),
                suffixIcon: _ctrl.text.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Clear',
                        icon: const Icon(LucideIcons.x, size: 18),
                        onPressed: () {
                          _ctrl.clear();
                          _onChanged('');
                          _focus.requestFocus();
                        },
                      ),
              ),
            ),
          ),
          bottom: _submitted == null
              ? null
              : const TabBar(tabs: [Tab(text: 'Products'), Tab(text: 'Suppliers')]),
        ),
        body: _submitted == null ? _idle() : _results(_submitted!),
      ),
    );
  }

  Widget _results(String q) => TabBarView(children: [
        ProductBrowser(initial: ProductQuery(q: q)),
        PagedView<SupplierSummary>(
          key: ValueKey('suppliers-$q'),
          fetch: (page) => ref.read(catalogRepoProvider).suppliers(q: q, page: page),
          itemBuilder: (_, s, _) => SupplierCard(supplier: s),
          empty: const EmptyState(illustration: 'no-results', title: 'No suppliers found', message: 'Try a different name, brand or city.'),
        ),
      ]);

  Widget _idle() {
    final recent = ref.watch(prefsProvider).recentSearches;
    final cats = ref.watch(categoriesProvider).value ?? const <Category>[];
    final typed = _ctrl.text.trim();
    final matchingCats = typed.length < 2 ? const <Category>[] : cats.where((c) => c.name.toLowerCase().contains(typed.toLowerCase())).toList();

    return ListView(padding: const EdgeInsets.only(bottom: Space.xl), children: [
      if (typed.length >= 2) ...[
        ListTile(
          leading: const Icon(LucideIcons.search, color: AppColors.accentText),
          title: Text.rich(TextSpan(children: [const TextSpan(text: 'Search for '), TextSpan(text: '"$typed"', style: const TextStyle(fontWeight: FontWeight.w700))])),
          onTap: () => _submit(typed),
        ),
        for (final c in matchingCats)
          ListTile(
            leading: Icon(categoryIcon(c.slug, c.icon), color: AppColors.navy),
            title: Text(c.name),
            subtitle: const Text('Category'),
            onTap: () => context.push('/category/${c.slug}'),
          ),
        if (_loadingSuggestions && _suggestions.isEmpty) const LinearProgressIndicator(minHeight: 2),
        for (final p in _suggestions)
          ListTile(
            leading: SizedBox(width: 44, height: 40, child: ClipRRect(borderRadius: BorderRadius.circular(8), child: NetImage(p.image.url, fit: BoxFit.cover))),
            title: Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis),
            subtitle: Text(p.category?.name ?? '', maxLines: 1),
            onTap: () => context.push('/product/${p.slug}'),
          ),
        const Divider(height: Space.lg),
      ],
      if (recent.isNotEmpty) ...[
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.xs, 0),
          child: Row(children: [
            const Expanded(child: Text('Recent searches', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15))),
            TextButton(
              onPressed: () async {
                await ref.read(prefsProvider).clearRecentSearches();
                setState(() {});
              },
              child: const Text('Clear'),
            ),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
          child: Wrap(spacing: 8, runSpacing: 8, children: [
            for (final r in recent) ActionChip(avatar: const Icon(LucideIcons.history, size: 15), label: Text(r), onPressed: () => _searchFor(r)),
          ]),
        ),
      ],
      const Padding(
        padding: EdgeInsets.fromLTRB(Space.gutter, Space.lg, Space.gutter, Space.sm),
        child: Text('Popular categories', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
      ),
      for (final c in cats)
        ListTile(
          leading: Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(color: AppColors.accentSoft, borderRadius: BorderRadius.circular(10)),
            child: Icon(categoryIcon(c.slug, c.icon), size: 19, color: AppColors.accentText),
          ),
          title: Text(c.name, style: const TextStyle(fontWeight: FontWeight.w600)),
          trailing: Text('${c.productCount}', style: const TextStyle(color: AppColors.muted, fontWeight: FontWeight.w600)),
          onTap: () => context.push('/category/${c.slug}'),
        ),
    ]);
  }
}
