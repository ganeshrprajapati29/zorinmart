import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/env.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/constants.dart';
import '../../core/utils/format.dart';
import '../../data/models/catalog.dart';
import '../../data/providers.dart';
import '../../widgets/badges.dart';
import '../../widgets/common.dart';
import '../../widgets/form_fields.dart';
import '../../widgets/net_image.dart';
import '../../widgets/paged_view.dart';
import '../../widgets/product_card.dart';
import '../../widgets/states.dart';
import '../../widgets/supplier_card.dart';
import '../product/enquiry_sheet.dart';

/// OEM / dealer directory with search, state and verified filters.
class SuppliersScreen extends ConsumerStatefulWidget {
  const SuppliersScreen({super.key, this.state});
  final String? state;
  @override
  ConsumerState<SuppliersScreen> createState() => _SuppliersScreenState();
}

class _SuppliersScreenState extends ConsumerState<SuppliersScreen> {
  final _debounce = Debouncer();
  String _q = '';
  late String? _state = widget.state;
  bool _verified = false;
  int? _total;

  static String _slug(String s) => s.toLowerCase().replaceAll(RegExp('[^a-z0-9]+'), '-').replaceAll(RegExp(r'^-|-$'), '');

  @override
  void dispose() {
    _debounce.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final stateName = _state == null ? null : kStateNames.firstWhere((s) => _slug(s) == _state, orElse: () => _state!);
    return Scaffold(
      appBar: AppBar(title: const Text('OEMs & Suppliers')),
      body: PagedView<SupplierSummary>(
        key: ValueKey('$_q|$_state|$_verified'),
        fetch: (page) => ref.read(catalogRepoProvider).suppliers(q: _q, state: _state, verified: _verified, page: page),
        onTotal: (t) {
          if (t != _total) setState(() => _total = t);
        },
        itemBuilder: (_, s, _) => SupplierCard(supplier: s),
        empty: const EmptyState(illustration: 'no-results', title: 'No suppliers found', message: 'Try another name or remove a filter.'),
        headerSlivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
              child: TextField(
                textInputAction: TextInputAction.search,
                onChanged: (v) => _debounce(() => setState(() => _q = v.trim())),
                decoration: const InputDecoration(hintText: 'Search company, brand or city', prefixIcon: Icon(LucideIcons.search, size: 18)),
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: SizedBox(
              height: 56,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, 0),
                scrollDirection: Axis.horizontal,
                children: [
                  FilterChip(
                    label: const Text('Verified only'),
                    selected: _verified,
                    showCheckmark: false,
                    avatar: Icon(LucideIcons.badgeCheck, size: 16, color: _verified ? Colors.white : AppColors.success),
                    onSelected: (v) => setState(() => _verified = v),
                  ),
                  const SizedBox(width: 8),
                  ActionChip(
                    avatar: const Icon(LucideIcons.mapPin, size: 16),
                    label: Text(stateName ?? 'All states'),
                    onPressed: () async {
                      final picked = await showPicker<String>(context, title: 'Supplier state', options: ['All states', ...kStateNames], display: (s) => s, selected: stateName ?? 'All states');
                      if (picked != null) setState(() => _state = picked == 'All states' ? null : _slug(picked));
                    },
                  ),
                ],
              ),
            ),
          ),
          if (_total != null)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(Space.gutter, Space.xs, Space.gutter, 0),
                child: Text(plural(_total!, 'supplier'), style: const TextStyle(color: AppColors.muted, fontWeight: FontWeight.w600, fontSize: 13)),
              ),
            ),
        ],
      ),
    );
  }
}

class SupplierScreen extends ConsumerWidget {
  const SupplierScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(supplierProvider(slug));
    return async.when(
      loading: () => Scaffold(appBar: AppBar(), body: const FullScreenLoader()),
      error: (e, _) => Scaffold(appBar: AppBar(), body: ErrorState(error: e, onRetry: () => ref.invalidate(supplierProvider(slug)))),
      data: (d) => _SupplierView(supplier: d.supplier, products: d.products),
    );
  }
}

class _SupplierView extends StatefulWidget {
  const _SupplierView({required this.supplier, required this.products});
  final SupplierSummary supplier;
  final List<ProductSummary> products;
  @override
  State<_SupplierView> createState() => _SupplierViewState();
}

class _SupplierViewState extends State<_SupplierView> {
  String _tab = 'products';
  String _term = '';

  Future<void> _open(String url) async {
    if (!await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication) && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('No app found to open this link')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.supplier;
    final sf = s.storefront ?? const Storefront();
    final t = Theme.of(context).textTheme;
    final q = _term.trim().toLowerCase();
    final shown = widget.products.where((p) => q.isEmpty || p.title.toLowerCase().contains(q)).toList();
    final years = s.yearEstablished == null ? null : (DateTime.now().year - s.yearEstablished!).clamp(1, 200);
    final tabs = <(String, String)>[
      if (sf.shows('products')) ('products', 'Products (${s.productCount})'),
      if (sf.vendorCategories.isNotEmpty || sf.offerings.isNotEmpty || s.categories.isNotEmpty) ('categories', 'Categories'),
      ('about', 'About'),
      if (sf.gallery.isNotEmpty) ('photos', 'Photos (${sf.gallery.length})'),
      if (sf.videos.isNotEmpty) ('videos', 'Videos (${sf.videos.length})'),
    ];
    final active = tabs.any((e) => e.$1 == _tab) ? _tab : tabs.first.$1;
    final wa = sf.whatsapp;
    final phone = sf.phone;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Supplier profile'),
        actions: [
          IconButton(
            tooltip: 'Share',
            icon: const Icon(LucideIcons.share2),
            onPressed: () => SharePlus.instance.share(ShareParams(text: '${s.name} on ZorinMart', uri: Uri.parse('${Env.siteUrl}/supplier/${s.slug}'))),
          ),
        ],
      ),
      body: CustomScrollView(slivers: [
        SliverToBoxAdapter(
          child: Container(
            margin: const EdgeInsets.all(Space.gutter),
            padding: const EdgeInsets.all(Space.md),
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.xl), gradient: AppGradients.brand),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Container(
                  padding: const EdgeInsets.all(3),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18)),
                  child: SupplierAvatar(name: s.name, size: 58),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(s.name, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 18, height: 1.25)),
                    const SizedBox(height: 4),
                    Text([s.location, if (years != null) '$years yrs', kBusinessTypes[s.businessType] ?? s.businessType].where((x) => x.isNotEmpty).join(' · '), style: const TextStyle(color: Color(0xFFC9D5F5), fontSize: 12.5)),
                  ]),
                ),
              ]),
              const SizedBox(height: Space.sm),
              Wrap(spacing: 6, runSpacing: 6, children: [
                if (s.verified) const VerifiedBadge() else const StatusChip('Verification pending', tone: Tone.warning),
                if (sf.subscriber) StatusChip(sf.membership == 'trial' ? 'New member' : 'ZorinMart member', tone: Tone.success),
                if (sf.origin != null) StatusChip(const {'indian': 'Made in India', 'imported': 'Imported', 'both': 'Indian & imported'}[sf.origin] ?? sf.origin!, tone: Tone.info),
              ]),
              const SizedBox(height: Space.md),
              Row(children: [
                _HeroStat('${s.productCount}', 'Products'),
                if (s.responseRate != null) _HeroStat('${s.responseRate}%', 'Response rate'),
                if (s.yearEstablished != null) _HeroStat('${s.yearEstablished}', 'Established'),
              ]),
            ]),
          ),
        ),
        SliverToBoxAdapter(
          child: SizedBox(
            height: 44,
            child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: Space.gutter), children: [
              for (final (key, label) in tabs)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(label: Text(label), selected: active == key, onSelected: (_) => setState(() => _tab = key)),
                ),
            ]),
          ),
        ),
        const SliverToBoxAdapter(child: SizedBox(height: Space.sm)),
        if (active == 'products') ...[
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.gutter, Space.sm),
              child: TextField(
                onChanged: (v) => setState(() => _term = v),
                decoration: InputDecoration(prefixIcon: const Icon(LucideIcons.search, size: 18), hintText: 'Search in ${s.name}', isDense: true),
              ),
            ),
          ),
          if (shown.isEmpty)
            SliverToBoxAdapter(child: EmptyState(compact: true, title: q.isEmpty ? 'No products listed yet' : 'No matching products'))
          else
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
              sliver: SliverLayoutBuilder(builder: (context, c) {
                final w = (c.crossAxisExtent - Space.sm) / 2;
                return SliverGrid.builder(
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: Space.sm, crossAxisSpacing: Space.sm, mainAxisExtent: ProductCardVertical.extentFor(context, w)),
                  itemCount: shown.length,
                  itemBuilder: (_, i) => ProductCardVertical(product: shown[i], onEnquire: () => showEnquirySheet(context, product: shown[i])),
                );
              }),
            ),
        ],
        if (active == 'categories')
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                if (sf.vendorCategories.isNotEmpty) ...[
                  Text('Business categories', style: t.titleMedium),
                  const SizedBox(height: 8),
                  Wrap(spacing: 6, runSpacing: 6, children: [for (final c in sf.vendorCategories) StatusChip(c, tone: Tone.info)]),
                  const SizedBox(height: Space.md),
                ],
                if (sf.offerings.isNotEmpty) ...[
                  Text('What we offer', style: t.titleMedium),
                  const SizedBox(height: 6),
                  for (final o in sf.offerings)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Row(children: [const Icon(LucideIcons.circleCheck, size: 16, color: AppColors.accentText), const SizedBox(width: 8), Expanded(child: Text(o))]),
                    ),
                  const SizedBox(height: Space.md),
                ],
                if (s.categories.isNotEmpty) ...[
                  Text('Product categories', style: t.titleMedium),
                  const SizedBox(height: 8),
                  Wrap(spacing: 6, runSpacing: 6, children: [for (final c in s.categories) ActionChip(label: Text(c.name), onPressed: () => context.push('/category/${c.slug}'))]),
                ],
              ]),
            ),
          ),
        if (active == 'about')
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                if (s.about.isNotEmpty) ...[
                  Text('About', style: t.titleMedium),
                  const SizedBox(height: 6),
                  Text(s.about, style: t.bodyMedium?.copyWith(height: 1.6)),
                  const SizedBox(height: Space.md),
                ],
                _InfoRow(icon: LucideIcons.mapPin, label: 'Location', value: s.location),
                if (sf.address != null) _InfoRow(icon: LucideIcons.building2, label: 'Office', value: sf.address!),
                if (sf.factory != null) _InfoRow(icon: LucideIcons.factory, label: 'Factory', value: sf.factory!),
                if (sf.serviceArea != null) _InfoRow(icon: LucideIcons.globe, label: 'Service area', value: sf.serviceArea!),
                if (s.employeeRange != null) _InfoRow(icon: LucideIcons.users, label: 'Team size', value: s.employeeRange!),
                if (sf.gstin != null) _InfoRow(icon: LucideIcons.fileBadge, label: 'GST number', value: sf.gstin!),
                if (s.brands.isNotEmpty) _InfoRow(icon: LucideIcons.tag, label: 'Brands', value: s.brands.map((b) => b.name).join(', ')),
                if (s.memberSince != null) _InfoRow(icon: LucideIcons.calendar, label: 'Member since', value: formatDate(s.memberSince)),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  if (sf.mapLink != null) OutlinedButton.icon(onPressed: () => _open(sf.mapLink!), icon: const Icon(LucideIcons.map, size: 16), label: const Text('Google Maps')),
                  if (sf.website != null) OutlinedButton.icon(onPressed: () => _open(sf.website!), icon: const Icon(LucideIcons.globe, size: 16), label: const Text('Website')),
                  if (sf.email != null) OutlinedButton.icon(onPressed: () => _open('mailto:${sf.email}'), icon: const Icon(LucideIcons.mail, size: 16), label: const Text('Email')),
                ]),
                if (sf.team.isNotEmpty) ...[
                  const SizedBox(height: Space.md),
                  Text('Team contacts', style: t.titleMedium),
                  for (final m in sf.team)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(m.name.isEmpty ? m.role : m.name),
                      subtitle: Text([m.role, if (m.mobile.isNotEmpty) '+91 ${m.mobile}', if (m.email.isNotEmpty) m.email].join(' · ')),
                      trailing: m.mobile.isEmpty ? null : IconButton(icon: const Icon(LucideIcons.phone, size: 18), onPressed: () => _open('tel:+91${m.mobile}')),
                    ),
                ],
              ]),
            ),
          ),
        if (active == 'photos')
          SliverPadding(
            padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
            sliver: SliverGrid.count(
              crossAxisCount: 3,
              mainAxisSpacing: 6,
              crossAxisSpacing: 6,
              children: [
                for (final src in sf.gallery)
                  GestureDetector(
                    onTap: () => showDialog<void>(context: context, builder: (_) => Dialog(insetPadding: const EdgeInsets.all(12), child: InteractiveViewer(child: NetImage(src, fit: BoxFit.contain)))),
                    child: ClipRRect(borderRadius: BorderRadius.circular(Radii.md), child: NetImage(src, fit: BoxFit.cover)),
                  ),
              ],
            ),
          ),
        if (active == 'videos')
          SliverList.separated(
            itemCount: sf.videos.length,
            separatorBuilder: (_, _) => const SizedBox(height: Space.sm),
            itemBuilder: (_, i) {
              final v = sf.videos[i];
              return Padding(
                padding: const EdgeInsets.symmetric(horizontal: Space.gutter),
                child: GestureDetector(
                  onTap: () => _open(v.url),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(Radii.lg),
                    child: AspectRatio(
                      aspectRatio: 16 / 9,
                      child: Stack(fit: StackFit.expand, children: [
                        Image.network('https://img.youtube.com/vi/${v.id}/hqdefault.jpg', fit: BoxFit.cover, errorBuilder: (_, _, _) => const ColoredBox(color: Colors.black)),
                        const Center(child: Icon(LucideIcons.circlePlay, size: 56, color: Colors.white)),
                      ]),
                    ),
                  ),
                ),
              );
            },
          ),
        const SliverToBoxAdapter(child: SizedBox(height: Space.xl)),
      ]),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          padding: const EdgeInsets.fromLTRB(Space.gutter, 10, Space.gutter, 10),
          decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: AppColors.line))),
          child: Row(children: [
            Expanded(
              child: FilledButton.icon(
                onPressed: () => showEnquirySheet(context, sellerSlug: s.slug, sellerName: s.name),
                icon: const Icon(LucideIcons.send, size: 18),
                label: const Text('Contact'),
              ),
            ),
            if (wa != null) ...[
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => _open('https://wa.me/91$wa?text=${Uri.encodeComponent('Hello ${s.name}, I found you on ZorinMart and want to know more about your products.')}'),
                  icon: const Icon(LucideIcons.messageCircle, size: 18, color: Color(0xFF128C7E)),
                  label: const Text('WhatsApp'),
                ),
              ),
            ],
            if (phone != null) ...[
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => _open('tel:+91$phone'),
                  icon: const Icon(LucideIcons.phone, size: 18),
                  label: const Text('Call'),
                ),
              ),
            ],
          ]),
        ),
      ),
    );
  }
}

class _HeroStat extends StatelessWidget {
  const _HeroStat(this.value, this.label);
  final String value;
  final String label;
  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          margin: const EdgeInsets.only(right: 8),
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(Radii.md)),
          child: Column(children: [
            Text(value, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 17)),
            Text(label, style: const TextStyle(color: Color(0xFFC9D5F5), fontSize: 11)),
          ]),
        ),
      );
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.icon, required this.label, required this.value});
  final IconData icon;
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 17, color: AppColors.accentText),
          const SizedBox(width: 10),
          SizedBox(width: 100, child: Text(label, style: const TextStyle(color: AppColors.muted, fontSize: 13.5))),
          Expanded(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5))),
        ]),
      );
}
