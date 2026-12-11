import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/remote_config.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/constants.dart';
import '../../core/utils/format.dart';
import '../../core/utils/validators.dart';
import '../../data/models/account.dart';
import '../../data/models/catalog.dart';
import '../../data/providers.dart';
import '../../widgets/badges.dart';
import '../../widgets/common.dart';
import '../../widgets/form_fields.dart';
import '../../widgets/location_fields.dart';
import '../../widgets/paged_view.dart';
import '../../widgets/section_heading.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';

final sellerDashboardProvider = FutureProvider.autoDispose<SellerDashboard>((ref) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(sellerRepoProvider).dashboard();
});
final sellerProfileProvider = FutureProvider.autoDispose<SellerProfile?>((ref) => ref.watch(sellerRepoProvider).profile());

class SellerDashboardView extends ConsumerWidget {
  const SellerDashboardView({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(sellerDashboardProvider);
    return async.when(
      loading: () => const ListSkeleton(),
      error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(sellerDashboardProvider)),
      data: (d) => d.onboardingRequired ? const _OnboardingPrompt() : _Dashboard(d: d),
    );
  }
}

class _OnboardingPrompt extends StatelessWidget {
  const _OnboardingPrompt();
  @override
  Widget build(BuildContext context) => EmptyState(
        illustration: 'empty-box',
        title: 'Set up your business profile',
        message: 'Add your company details and categories to start receiving enquiries from dealers and buyers.',
        action: () => context.push('/seller/onboarding'),
        actionLabel: 'Complete profile',
      );
}

class _Dashboard extends ConsumerWidget {
  const _Dashboard({required this.d});
  final SellerDashboard d;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = d.profile;
    return RefreshIndicator(
      color: AppColors.accent,
      onRefresh: () => ref.refresh(sellerDashboardProvider.future),
      child: ListView(padding: const EdgeInsets.only(bottom: Space.xl), children: [
        if (p != null)
          Container(
            margin: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
            padding: const EdgeInsets.all(Space.md),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(Radii.xl),
              gradient: AppGradients.brand,
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(p.publicName, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 18)),
              const SizedBox(height: 6),
              Row(children: [
                const Text('Verification: ', style: TextStyle(color: Color(0xFFC9D5F5), fontSize: 13)),
                StatusChip.status(p.verificationStatus),
              ]),
              const SizedBox(height: Space.sm),
              Row(children: [
                Expanded(
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Color(0x55FFFFFF)), minimumSize: const Size(0, 44)),
                    onPressed: () => context.push('/supplier/${p.slug}'),
                    child: const Text('Storefront'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => context.push('/seller/profile'), child: const Text('Profile')),
                ),
              ]),
            ]),
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
          child: GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.45,
            children: [
              MetricCard(label: 'New enquiries', value: '${d.newEnquiries}', icon: LucideIcons.bellRing, color: AppColors.accentText, onTap: () => context.push('/seller/enquiries')),
              MetricCard(label: 'Total enquiries', value: '${d.enquiries}', icon: LucideIcons.inbox, color: AppColors.blue, onTap: () => context.push('/seller/enquiries')),
              MetricCard(label: 'Live products', value: '${d.published}', icon: LucideIcons.package, caption: '${d.products} total'),
              MetricCard(label: 'Product views', value: compactIndian(d.views), icon: LucideIcons.eye, color: AppColors.success),
            ],
          ),
        ),
        if (p != null && p.verificationStatus != 'verified')
          const Padding(
            padding: EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
            child: NoticeCard(
              icon: LucideIcons.shieldCheck,
              color: AppColors.warning,
              background: AppColors.warningSoft,
              title: 'Get the Verified badge',
              message: 'Share your GSTIN with the ZorinMart team. Once your business details are checked, the Verified badge appears on your storefront and products.',
            ),
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
          child: Row(children: [
            if (ref.watch(remoteConfigProvider).feature('sellerProductUpload')) ...[
              Expanded(child: FilledButton.icon(onPressed: () => context.push('/seller/products/new'), icon: const Icon(LucideIcons.packagePlus, size: 18), label: const Text('Add product'))),
              const SizedBox(width: 10),
            ],
            Expanded(child: OutlinedButton.icon(onPressed: () => context.push('/seller/products'), icon: const Icon(LucideIcons.package, size: 18), label: const Text('My products'))),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, 0),
          child: Row(children: [
            Expanded(child: OutlinedButton.icon(onPressed: () => context.push('/seller/enquiries'), icon: const Icon(LucideIcons.inbox, size: 18), label: const Text('Enquiries'))),
            const SizedBox(width: 10),
            Expanded(child: OutlinedButton.icon(onPressed: () => context.push('/leads'), icon: const Icon(LucideIcons.gem, size: 18), label: const Text('Leads & plan'))),
          ]),
        ),
        SectionHeading('Latest enquiries', onAction: d.recentEnquiries.isEmpty ? null : () => context.push('/seller/enquiries')),
        if (d.recentEnquiries.isEmpty)
          const EmptyState(compact: true, title: 'No enquiries yet', message: 'Buyers who contact you from your products or storefront appear here.')
        else
          for (final e in d.recentEnquiries)
            Padding(padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.gutter, Space.sm), child: SellerEnquiryCard(enquiry: e, compact: true)),
      ]),
    );
  }
}

class SellerEnquiryCard extends StatelessWidget {
  const SellerEnquiryCard({super.key, required this.enquiry, this.onStatus, this.compact = false});
  final Enquiry enquiry;
  final ValueChanged<String>? onStatus;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final e = enquiry;
    final isNew = e.status == 'new';
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: isNew ? AppColors.accent.withValues(alpha: 0.5) : AppColors.line, width: isNew ? 1.4 : 1),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(e.contactName.isEmpty ? 'Buyer' : e.contactName, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15))),
          StatusChip.status(e.status),
        ]),
        const SizedBox(height: 2),
        Text(
          [if (e.productTitle != null) e.productTitle!, if (e.quantity != null) 'Qty ${e.quantity}', timeAgo(e.createdAt)].join(' · '),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontSize: 12.5, color: AppColors.muted),
        ),
        const SizedBox(height: 8),
        Text(e.message, maxLines: compact ? 2 : 6, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, height: 1.45)),
        if (!compact) ...[
          const SizedBox(height: 12),
          Row(children: [
            if (e.contactPhone != null) _ContactButton(icon: LucideIcons.phone, label: 'Call', onTap: () => launchUrl(Uri(scheme: 'tel', path: '+91${e.contactPhone}'))),
            if (e.contactPhone != null)
              _ContactButton(
                icon: LucideIcons.messageCircle,
                label: 'WhatsApp',
                onTap: () => launchUrl(Uri.parse('https://wa.me/91${e.contactPhone}?text=${Uri.encodeComponent('Hello ${e.contactName}, regarding your ZorinMart enquiry${e.productTitle != null ? ' for ${e.productTitle}' : ''}')}'), mode: LaunchMode.externalApplication),
              ),
            if (e.contactEmail != null) _ContactButton(icon: LucideIcons.mail, label: 'Email', onTap: () => launchUrl(Uri(scheme: 'mailto', path: e.contactEmail, query: 'subject=${Uri.encodeComponent('Your ZorinMart enquiry')}'))),
            const Spacer(),
            if (onStatus != null)
              PopupMenuButton<String>(
                tooltip: 'Update status',
                onSelected: onStatus,
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'read', child: Text('Mark as read')),
                  PopupMenuItem(value: 'replied', child: Text('Mark as replied')),
                  PopupMenuItem(value: 'closed', child: Text('Close')),
                  PopupMenuItem(value: 'spam', child: Text('Report spam')),
                ],
                child: const Padding(
                  padding: EdgeInsets.all(8),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [Text('Status', style: TextStyle(fontWeight: FontWeight.w600)), Icon(LucideIcons.chevronDown, size: 16)]),
                ),
              ),
          ]),
        ],
      ]),
    );
  }
}

class _ContactButton extends StatelessWidget {
  const _ContactButton({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(right: 8),
        child: Tooltip(
          message: label,
          child: Material(
            color: AppColors.surface,
            shape: const CircleBorder(),
            child: InkWell(customBorder: const CircleBorder(), onTap: onTap, child: SizedBox.square(dimension: 44, child: Icon(icon, size: 19, color: AppColors.navy))),
          ),
        ),
      );
}

class SellerEnquiriesScreen extends ConsumerStatefulWidget {
  const SellerEnquiriesScreen({super.key});
  @override
  ConsumerState<SellerEnquiriesScreen> createState() => _SellerEnquiriesScreenState();
}

class _SellerEnquiriesScreenState extends ConsumerState<SellerEnquiriesScreen> {
  String? _status;
  final _listKey = GlobalKey<PagedViewState<Enquiry>>();

  Future<void> _update(Enquiry e, String status) async {
    try {
      final updated = await ref.read(sellerRepoProvider).updateEnquiry(e.id, status);
      // The PATCH response omits populated product info; keep what the list already shows.
      _listKey.currentState?.replaceWhere((x) => x.id == e.id, e.copyWith(status: updated.status));
      ref.invalidate(sellerDashboardProvider);
      if (mounted) showToast(context, 'Marked as ${updated.status}');
    } on ApiException catch (err) {
      if (mounted) showToast(context, err.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    const filters = {null: 'All', 'new': 'New', 'read': 'Read', 'replied': 'Replied', 'closed': 'Closed'};
    return Scaffold(
      appBar: AppBar(title: const Text('Enquiry inbox')),
      body: PagedView<Enquiry>(
        key: _listKey,
        fetch: (page) => ref.read(sellerRepoProvider).enquiries(page: page, status: _status),
        itemBuilder: (_, e, _) => SellerEnquiryCard(enquiry: e, onStatus: (s) => _update(e, s)),
        empty: const EmptyState(title: 'No enquiries', message: 'Enquiries from buyers appear here with their contact details.'),
        headerSlivers: [
          SliverToBoxAdapter(
            child: SizedBox(
              height: 56,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, 0),
                scrollDirection: Axis.horizontal,
                children: [
                  for (final f in filters.entries)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(f.value),
                        selected: _status == f.key,
                        showCheckmark: false,
                        onSelected: (_) {
                          setState(() => _status = f.key);
                          Future.microtask(() => _listKey.currentState?.refresh());
                        },
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class SellerOnboardingScreen extends ConsumerStatefulWidget {
  const SellerOnboardingScreen({super.key});
  @override
  ConsumerState<SellerOnboardingScreen> createState() => _SellerOnboardingScreenState();
}

class _SellerOnboardingScreenState extends ConsumerState<SellerOnboardingScreen> {
  final _form = GlobalKey<FormState>();
  final _legal = TextEditingController();
  final _public = TextEditingController();
  final _gstin = TextEditingController();
  final _year = TextEditingController();
  final _about = TextEditingController();
  String? _type;
  String? _state;
  String? _city;
  final Set<String> _cats = {};
  bool _busy = false;
  ApiException? _error;

  @override
  void dispose() {
    for (final c in [_legal, _public, _gstin, _year, _about]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    if (_cats.isEmpty) {
      setState(() => _error = const ApiException(message: 'Choose at least one category you deal in.'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(sellerRepoProvider).onboard(
            legalName: _legal.text.trim(),
            publicName: _public.text.trim(),
            businessType: _type!,
            city: _city!,
            state: _state!,
            gstin: _gstin.text.trim().toUpperCase(),
            yearEstablished: int.tryParse(_year.text),
            about: _about.text.trim(),
            categoryIds: _cats.toList(),
          );
      await ref.read(authProvider.notifier).reloadUser();
      ref.invalidate(sellerDashboardProvider);
      if (!mounted) return;
      showToast(context, 'Business profile created');
      context.go('/dashboard');
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cats = ref.watch(categoriesProvider).value ?? const <Category>[];
    final e = _error;
    return Scaffold(
      appBar: AppBar(title: const Text('Business profile')),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, Space.xl), children: [
          const NoticeCard(message: 'This information appears on your public storefront. GSTIN is used only for verification and is never shown publicly.'),
          const SizedBox(height: Space.lg),
          if (e != null && e.details.isEmpty) ...[
            NoticeCard(message: e.message, icon: LucideIcons.circleAlert, color: AppColors.error, background: AppColors.errorSoft),
            const SizedBox(height: Space.md),
          ],
          AppTextField(label: 'Legal business name', controller: _legal, validator: (v) => Validators.minLength(v, 2, 'Enter the registered business name'), errorText: e?.fieldError('legalName'), textCapitalization: TextCapitalization.words),
          AppTextField(label: 'Display name', controller: _public, hint: 'Shown to buyers', validator: (v) => Validators.minLength(v, 2, 'Enter a display name'), errorText: e?.fieldError('publicName'), textCapitalization: TextCapitalization.words),
          SelectField<String>(
            label: 'Business type',
            options: kBusinessTypes.keys.toList(),
            display: (k) => kBusinessTypes[k]!,
            searchable: false,
            validator: (v) => v == null ? 'Select your business type' : null,
            onChanged: (v) => _type = v,
          ),
          LocationFields(
            onChanged: (p) {
              _state = p.state;
              _city = p.city;
            },
          ),
          AppTextField(
            label: 'GSTIN',
            optional: true,
            controller: _gstin,
            hint: '22AAAAA0000A1Z5',
            textCapitalization: TextCapitalization.characters,
            maxLength: 15,
            validator: Validators.gstin,
            errorText: e?.fieldError('gstin'),
            helper: 'Adding GSTIN starts verification',
          ),
          AppTextField(
            label: 'Year established',
            optional: true,
            controller: _year,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(4)],
            validator: (v) {
              if (v == null || v.isEmpty) return null;
              final y = int.tryParse(v) ?? 0;
              return (y < 1900 || y > DateTime.now().year) ? 'Enter a valid year' : null;
            },
          ),
          const FieldLabel('Categories you deal in'),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final c in cats)
              FilterChip(
                label: Text(c.name),
                selected: _cats.contains(c.id),
                showCheckmark: false,
                onSelected: (v) => setState(() => v ? (_cats.length < 8 ? _cats.add(c.id) : null) : _cats.remove(c.id)),
              ),
          ]),
          const SizedBox(height: Space.md),
          AppTextField(label: 'About your business', optional: true, controller: _about, maxLines: 4, maxLength: 4000, hint: 'Products, capacity, certifications, dealer network…'),
          const SizedBox(height: Space.sm),
          BusyButton(label: 'Save & continue', busy: _busy, onPressed: _submit),
        ]),
      ),
    );
  }
}

class SellerProfileScreen extends ConsumerWidget {
  const SellerProfileScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(sellerProfileProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Company profile')),
      body: async.when(
        loading: () => const FullScreenLoader(),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(sellerProfileProvider)),
        data: (p) {
          if (p == null) return const _OnboardingPrompt();
          final rows = <(String, String)>[
            ('Display name', p.publicName),
            ('Legal name', p.legalName),
            ('Business type', kBusinessTypes[p.businessType] ?? p.businessType),
            ('Location', '${p.city}, ${p.state}'),
            ('GSTIN', p.gstin ?? 'Not added'),
            if (p.yearEstablished != null) ('Established', '${p.yearEstablished}'),
            ('Categories', p.categories.isEmpty ? '—' : p.categories.join(', ')),
          ];
          return ListView(padding: const EdgeInsets.all(Space.gutter), children: [
            Row(children: [
              const Text('Verification status: ', style: TextStyle(fontWeight: FontWeight.w600)),
              StatusChip.status(p.verificationStatus),
            ]),
            const SizedBox(height: Space.md),
            Container(
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
              child: Column(children: [
                for (var i = 0; i < rows.length; i++) ...[
                  Padding(
                    padding: const EdgeInsets.all(14),
                    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      SizedBox(width: 120, child: Text(rows[i].$1, style: const TextStyle(color: AppColors.muted))),
                      Expanded(child: Text(rows[i].$2, style: const TextStyle(fontWeight: FontWeight.w600))),
                    ]),
                  ),
                  if (i < rows.length - 1) const Divider(),
                ],
              ]),
            ),
            if (p.about.isNotEmpty) ...[
              const SizedBox(height: Space.md),
              Text('About', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 6),
              Text(p.about, style: const TextStyle(height: 1.55)),
            ],
            const SizedBox(height: Space.lg),
            const NoticeCard(message: 'To change your registered business details or add a GSTIN, use the website seller centre or contact support.'),
            const SizedBox(height: Space.sm),
            OutlinedButton.icon(onPressed: () => context.push('/request/support'), icon: const Icon(LucideIcons.headphones, size: 18), label: const Text('Contact support')),
          ]);
        },
      ),
    );
  }
}
