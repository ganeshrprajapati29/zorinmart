import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/tokens.dart';
import '../../data/models/json.dart';
import '../../core/utils/constants.dart';
import '../../data/models/catalog.dart';
import '../../data/providers.dart';
import '../../data/repositories/catalog_repository.dart';
import '../../widgets/form_fields.dart';
import '../../widgets/paged_view.dart';
import '../../widgets/product_card.dart';
import '../../widgets/states.dart';
import '../product/enquiry_sheet.dart';

/// Product grid with server-side filters, sort and infinite scroll. Used by category, search,
/// region and "view all" screens. [headerSlivers] render above the toolbar.
class ProductBrowser extends ConsumerStatefulWidget {
  const ProductBrowser({super.key, required this.initial, this.headerSlivers = const [], this.subcategories = const [], this.lockState = false});
  final ProductQuery initial;
  final List<Widget> headerSlivers;
  final List<Category> subcategories;
  final bool lockState;

  @override
  ConsumerState<ProductBrowser> createState() => _ProductBrowserState();
}

class _ProductBrowserState extends ConsumerState<ProductBrowser> {
  late ProductQuery _q = widget.initial;
  int? _total;

  @override
  void didUpdateWidget(covariant ProductBrowser old) {
    super.didUpdateWidget(old);
    if (old.initial != widget.initial) _q = widget.initial;
  }

  /// Child categories of the selected sub-category (main → sub → child).
  List<Category> get _children => _q.sub == null ? const [] : (widget.subcategories.where((s) => s.slug == _q.sub).firstOrNull?.children ?? const []);

  void _set(ProductQuery q) => setState(() {
        _q = q;
        _total = null;
      });

  Future<void> _openSort() async {
    final picked = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.gutter, Space.xs), child: Text('Sort by', style: Theme.of(ctx).textTheme.titleLarge)),
          for (final e in kSortOptions.entries)
            ListTile(
              title: Text(e.value, style: TextStyle(fontWeight: e.key == _q.sort ? FontWeight.w700 : FontWeight.w500)),
              trailing: e.key == _q.sort ? const Icon(LucideIcons.check, color: AppColors.accent) : null,
              onTap: () => Navigator.pop(ctx, e.key),
            ),
          const SizedBox(height: Space.sm),
        ]),
      ),
    );
    if (picked != null && picked != _q.sort) _set(_q.copyWith(sort: picked));
  }

  Future<void> _openFilters() async {
    final next = await showModalBottomSheet<ProductQuery>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => FilterSheet(query: _q, subcategories: widget.subcategories, childCategories: _children, lockState: widget.lockState, lockBrand: widget.initial.brand != null),
    );
    if (next != null) _set(next);
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(catalogRepoProvider);
    // A region screen's state is fixed, so it is not shown as a removable filter.
    final filters = _q.activeFilterCount - (widget.lockState && _q.state != null ? 1 : 0);
    return PagedView<ProductSummary>(
      key: ValueKey(_q),
      grid: true,
      gridExtent: (c, w) => ProductCardVertical.extentFor(c, w),
      fetch: (page) => repo.products(_q, page: page),
      onTotal: (t) {
        if (_total != t) setState(() => _total = t);
      },
      itemBuilder: (c, p, _) => ProductCardVertical(product: p, onEnquire: () => showEnquirySheet(c, product: p)),
      empty: EmptyState(
        illustration: 'no-results',
        title: 'No matching products',
        message: filters > 0 ? 'Try removing a filter, or post a requirement and let suppliers find you.' : 'Post a requirement and matching suppliers will contact you.',
        action: () => context.push(Uri(path: '/rfq/new', queryParameters: {if (_q.q != null) 'title': _q.q}).toString()),
        actionLabel: 'Post Requirement',
      ),
      headerSlivers: [
        ...widget.headerSlivers,
        if (widget.subcategories.isNotEmpty)
          SliverToBoxAdapter(
            child: SizedBox(
              height: 52,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, 0),
                scrollDirection: Axis.horizontal,
                children: [
                  _SubChip(label: 'All', selected: _q.sub == null, onTap: () => _set(_q.copyWith(sub: null, child: null))),
                  for (final s in widget.subcategories)
                    _SubChip(label: '${s.name} (${s.productCount})', selected: _q.sub == s.slug, onTap: () => _set(_q.copyWith(sub: _q.sub == s.slug ? null : s.slug, child: null))),
                ],
              ),
            ),
          ),
        if (_children.isNotEmpty)
          SliverToBoxAdapter(
            child: SizedBox(
              height: 46,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(Space.gutter, 6, Space.gutter, 0),
                scrollDirection: Axis.horizontal,
                children: [
                  for (final c in _children)
                    _SubChip(label: '${c.name} (${c.productCount})', selected: _q.child == c.slug, onTap: () => _set(_q.copyWith(child: _q.child == c.slug ? null : c.slug))),
                ],
              ),
            ),
          ),
        SliverPersistentHeader(
          pinned: true,
          delegate: _ToolbarDelegate(
            child: Container(
              color: AppColors.surface,
              padding: const EdgeInsets.fromLTRB(Space.gutter, Space.xs, Space.gutter, Space.xs),
              child: Row(children: [
                Expanded(
                  child: Text(
                    _total == null ? 'Loading…' : '$_total ${_total == 1 ? 'product' : 'products'}',
                    style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.muted, fontSize: 13),
                  ),
                ),
                _ToolButton(icon: LucideIcons.arrowUpDown, label: kSortOptions[_q.sort] == 'Relevance' ? 'Sort' : kSortOptions[_q.sort]!, onTap: _openSort),
                const SizedBox(width: 8),
                _ToolButton(icon: LucideIcons.slidersHorizontal, label: filters == 0 ? 'Filter' : 'Filter · $filters', onTap: _openFilters, active: filters > 0),
              ]),
            ),
          ),
        ),
      ],
    );
  }
}

class _ToolbarDelegate extends SliverPersistentHeaderDelegate {
  _ToolbarDelegate({required this.child});
  final Widget child;
  @override
  double get minExtent => 56;
  @override
  double get maxExtent => 56;
  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) => child;
  @override
  bool shouldRebuild(covariant _ToolbarDelegate old) => old.child != child;
}

class _ToolButton extends StatelessWidget {
  const _ToolButton({required this.icon, required this.label, required this.onTap, this.active = false});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool active;
  @override
  Widget build(BuildContext context) => Material(
        color: active ? AppColors.navy : Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.pill), side: BorderSide(color: active ? AppColors.navy : AppColors.line)),
        child: InkWell(
          borderRadius: BorderRadius.circular(Radii.pill),
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 40),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(icon, size: 16, color: active ? Colors.white : AppColors.slate),
                const SizedBox(width: 6),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 120),
                  child: Text(label, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: active ? Colors.white : AppColors.slate)),
                ),
              ]),
            ),
          ),
        ),
      );
}

class _SubChip extends StatelessWidget {
  const _SubChip({required this.label, required this.selected, required this.onTap});
  final String label;
  final bool selected;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(right: 8),
        child: ChoiceChip(label: Text(label), selected: selected, onSelected: (_) => onTap(), showCheckmark: false),
      );
}

/// Product types and brands present in the current listing (GET /products/facets).
final productFacetsProvider = FutureProvider.autoDispose.family<Json, ProductQuery>((ref, q) {
  final query = q.copyWith(brand: null, type: null).toQuery(1, 1)..remove('page')..remove('limit')..remove('sort');
  return ref.watch(apiClientProvider).get<Json>('/products/facets', query: query, parse: asJson);
});

/// Filters: sub / child category, brand, product type, state, price range (₹), max MOQ and verified suppliers.
class FilterSheet extends ConsumerStatefulWidget {
  const FilterSheet({super.key, required this.query, this.subcategories = const [], this.childCategories = const [], this.lockState = false, this.lockBrand = false});
  final ProductQuery query;
  final List<Category> subcategories;
  final List<Category> childCategories;
  final bool lockState;
  final bool lockBrand;
  @override
  ConsumerState<FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends ConsumerState<FilterSheet> {
  late String? _sub = widget.query.sub;
  late String? _child = widget.query.child;
  late String? _brand = widget.query.brand;
  late String? _type = widget.query.type;
  late String? _state = widget.query.state;
  late bool _verified = widget.query.verified;
  late final _min = TextEditingController(text: widget.query.minPrice?.toString() ?? '');
  late final _max = TextEditingController(text: widget.query.maxPrice?.toString() ?? '');
  late final _moq = TextEditingController(text: widget.query.moqMax?.toString() ?? '');
  String? _priceError;

  static String _slug(String s) => s.toLowerCase().replaceAll(RegExp('[^a-z0-9]+'), '-').replaceAll(RegExp(r'^-|-$'), '');

  @override
  void dispose() {
    _min.dispose();
    _max.dispose();
    _moq.dispose();
    super.dispose();
  }

  void _apply() {
    final min = int.tryParse(_min.text);
    final max = int.tryParse(_max.text);
    if (min != null && max != null && min > max) {
      setState(() => _priceError = 'Minimum price is higher than maximum');
      return;
    }
    Navigator.pop(
      context,
      widget.query.copyWith(sub: _sub, child: _sub == widget.query.sub ? _child : null, brand: widget.lockBrand ? widget.query.brand : _brand, type: _type, state: _state, minPrice: min, maxPrice: max, moqMax: int.tryParse(_moq.text), verified: _verified),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final stateName = _state == null ? null : kStateNames.firstWhere((s) => _slug(s) == _state, orElse: () => _state!);
    final digits = [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(9)];
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.xs, Space.xs),
          child: Row(children: [
            Expanded(child: Text('Filters', style: t.headlineSmall)),
            TextButton(
              onPressed: () => Navigator.pop(context, widget.lockState ? widget.query.clearFilters().copyWith(state: widget.query.state) : widget.query.clearFilters()),
              child: const Text('Clear all'),
            ),
          ]),
        ),
        Flexible(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (widget.subcategories.isNotEmpty) ...[
                const FieldLabel('Sub-category'),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  for (final s in widget.subcategories)
                    ChoiceChip(label: Text(s.name), selected: _sub == s.slug, showCheckmark: false, onSelected: (v) => setState(() => _sub = v ? s.slug : null)),
                ]),
                const SizedBox(height: Space.md),
              ],
              if (widget.childCategories.isNotEmpty && _sub == widget.query.sub) ...[
                const FieldLabel('Child category'),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  for (final c in widget.childCategories)
                    ChoiceChip(label: Text(c.name), selected: _child == c.slug, showCheckmark: false, onSelected: (v) => setState(() => _child = v ? c.slug : null)),
                ]),
                const SizedBox(height: Space.md),
              ],
              ...ref.watch(productFacetsProvider(widget.query)).when(
                    loading: () => const <Widget>[],
                    error: (_, _) => const <Widget>[],
                    data: (f) => [
                      if (!widget.lockBrand && asJsonList(f['brands']).isNotEmpty) ...[
                        const FieldLabel('Brand'),
                        Wrap(spacing: 8, runSpacing: 8, children: [
                          for (final b in asJsonList(f['brands']))
                            ChoiceChip(label: Text('${str(b['name'])} (${intOf(b['count'])})'), selected: _brand == str(b['slug']), showCheckmark: false, onSelected: (v) => setState(() => _brand = v ? str(b['slug']) : null)),
                        ]),
                        const SizedBox(height: Space.md),
                      ],
                      if (asJsonList(f['productTypes']).isNotEmpty) ...[
                        const FieldLabel('Product type'),
                        Wrap(spacing: 8, runSpacing: 8, children: [
                          for (final t in asJsonList(f['productTypes']))
                            ChoiceChip(label: Text('${str(t['name'])} (${intOf(t['count'])})'), selected: _type == str(t['name']), showCheckmark: false, onSelected: (v) => setState(() => _type = v ? str(t['name']) : null)),
                        ]),
                        const SizedBox(height: Space.md),
                      ],
                    ],
                  ),
              if (!widget.lockState)
                SelectField<String>(
                  label: 'Supplier state',
                  optional: true,
                  hint: 'Any state',
                  options: kStateNames,
                  display: (s) => s,
                  initialValue: stateName,
                  onChanged: (v) => setState(() => _state = v == null ? null : _slug(v)),
                ),
              const FieldLabel('Price per unit (₹)'),
              Row(children: [
                Expanded(child: TextField(controller: _min, keyboardType: TextInputType.number, inputFormatters: digits, decoration: const InputDecoration(hintText: 'Min'))),
                const Padding(padding: EdgeInsets.symmetric(horizontal: 10), child: Text('–', style: TextStyle(color: AppColors.muted))),
                Expanded(child: TextField(controller: _max, keyboardType: TextInputType.number, inputFormatters: digits, decoration: const InputDecoration(hintText: 'Max'))),
              ]),
              if (_priceError != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_priceError!, style: const TextStyle(color: AppColors.error, fontSize: 12.5))),
              const SizedBox(height: Space.md),
              AppTextField(label: 'Maximum MOQ', optional: true, controller: _moq, keyboardType: TextInputType.number, inputFormatters: digits, hint: 'e.g. 10', helper: 'Show products you can order in small quantities'),
              SwitchListTile.adaptive(
                contentPadding: EdgeInsets.zero,
                value: _verified,
                activeTrackColor: AppColors.accent,
                onChanged: (v) => setState(() => _verified = v),
                title: const Text('Verified suppliers only', style: TextStyle(fontWeight: FontWeight.w600)),
                subtitle: const Text('GST and documents reviewed by ZorinMart', style: TextStyle(fontSize: 12.5, color: AppColors.muted)),
              ),
              const SizedBox(height: Space.md),
            ]),
          ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Space.gutter, Space.xs, Space.gutter, Space.md),
            child: SizedBox(width: double.infinity, child: FilledButton(onPressed: _apply, child: const Text('Show results'))),
          ),
        ),
      ]),
    );
  }
}
