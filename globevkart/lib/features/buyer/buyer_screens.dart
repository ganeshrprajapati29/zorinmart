import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/format.dart';
import '../../data/models/account.dart';
import '../../data/providers.dart';
import '../../widgets/badges.dart';
import '../../widgets/common.dart';
import '../../widgets/net_image.dart';
import '../../widgets/paged_view.dart';
import '../../widgets/section_heading.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';

final buyerDashboardProvider = FutureProvider.autoDispose<BuyerDashboard>((ref) {
  ref.watch(authProvider.select((s) => s.user?.id));
  return ref.watch(buyerRepoProvider).dashboard();
});

class BuyerDashboardView extends ConsumerWidget {
  const BuyerDashboardView({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(buyerDashboardProvider);
    final user = ref.watch(authProvider).user!;
    return async.when(
      loading: () => const ListSkeleton(),
      error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(buyerDashboardProvider)),
      data: (d) => RefreshIndicator(
        color: AppColors.accent,
        onRefresh: () => ref.refresh(buyerDashboardProvider.future),
        child: ListView(padding: const EdgeInsets.only(bottom: Space.xl), children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
            child: Text('Namaste, ${user.name.split(' ').first} 👋', style: Theme.of(context).textTheme.headlineSmall),
          ),
          if (!d.phoneVerified)
            Padding(
              padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
              child: VerifyPhoneCard(phone: user.phone),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
            child: Row(children: [
              Expanded(child: MetricCard(label: 'Requirements', value: '${d.requirements}', icon: LucideIcons.clipboardList, onTap: () => context.push('/buyer/requirements'))),
              const SizedBox(width: 10),
              Expanded(child: MetricCard(label: 'Open', value: '${d.openRequirements}', icon: LucideIcons.clock, color: AppColors.accentText, onTap: () => context.push('/buyer/requirements'))),
              const SizedBox(width: 10),
              Expanded(child: MetricCard(label: 'Enquiries', value: '${d.enquiries}', icon: LucideIcons.send, color: AppColors.blue, onTap: () => context.push('/buyer/enquiries'))),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
            child: Row(children: [
              Expanded(child: FilledButton.icon(onPressed: () => context.push('/rfq/new'), icon: const Icon(LucideIcons.plus, size: 18), label: const Text('Post RFQ'))),
              const SizedBox(width: 10),
              Expanded(child: OutlinedButton.icon(onPressed: () => context.push('/saved'), icon: const Icon(LucideIcons.heart, size: 18), label: const Text('Saved'))),
            ]),
          ),
          Padding(padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0), child: OutlinedButton.icon(onPressed: () => context.push('/leads'), icon: const Icon(LucideIcons.users, size: 18), label: const Text('My leads & membership'))),
          SectionHeading('Recent requirements', onAction: d.recentRequirements.isEmpty ? null : () => context.push('/buyer/requirements')),
          if (d.recentRequirements.isEmpty)
            const EmptyState(compact: true, title: 'No requirements yet', message: 'Post what you need and matching suppliers will reach out.')
          else
            for (final r in d.recentRequirements)
              Padding(padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.gutter, Space.sm), child: RequirementCard(requirement: r)),
          SectionHeading('Recent enquiries', onAction: d.recentEnquiries.isEmpty ? null : () => context.push('/buyer/enquiries')),
          if (d.recentEnquiries.isEmpty)
            const EmptyState(compact: true, title: 'No enquiries yet', message: 'Tap "Send Enquiry" on any product to contact its supplier.')
          else
            for (final e in d.recentEnquiries)
              Padding(padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.gutter, Space.sm), child: BuyerEnquiryCard(enquiry: e)),
          const Padding(
            padding: EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
            child: NoticeCard(
              title: 'Quotations & chat are coming next',
              message: 'Supplier quotations, side-by-side comparison and in-app chat will appear here once those services go live. Suppliers currently respond by phone or email.',
            ),
          ),
        ]),
      ),
    );
  }
}

/// Prompts a signed-in user to OTP-verify their number (links guest RFQs/enquiries to the account).
class VerifyPhoneCard extends ConsumerStatefulWidget {
  const VerifyPhoneCard({super.key, required this.phone});
  final String? phone;
  @override
  ConsumerState<VerifyPhoneCard> createState() => _VerifyPhoneCardState();
}

class _VerifyPhoneCardState extends ConsumerState<VerifyPhoneCard> {
  bool _busy = false;
  @override
  Widget build(BuildContext context) => NoticeCard(
        icon: LucideIcons.smartphone,
        color: AppColors.warning,
        background: AppColors.warningSoft,
        title: 'Verify your mobile number',
        message: 'Verification links requirements you posted as a guest and builds supplier trust.',
        action: TextButton(
          style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(0, 32)),
          onPressed: _busy || widget.phone == null
              ? null
              : () async {
                  setState(() => _busy = true);
                  try {
                    final code = await ref.read(authRepoProvider).sendOtp(widget.phone!, purpose: 'verify_phone');
                    if (context.mounted) context.push('/verify-otp', extra: {'phone': widget.phone, 'purpose': 'verify_phone', 'devCode': code, 'from': '/dashboard'});
                  } on ApiException catch (e) {
                    if (context.mounted) showToast(context, e.message, error: true);
                  } finally {
                    if (mounted) setState(() => _busy = false);
                  }
                },
          child: Text(_busy ? 'Sending…' : 'Verify now'),
        ),
      );
}

class RequirementCard extends StatelessWidget {
  const RequirementCard({super.key, required this.requirement, this.onClose});
  final Requirement requirement;
  final VoidCallback? onClose;

  @override
  Widget build(BuildContext context) {
    final r = requirement;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(child: Text(r.title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5))),
          const SizedBox(width: 8),
          StatusChip.status(r.status),
        ]),
        const SizedBox(height: 6),
        Text(
          ['${r.quantity} ${r.unit}', if (r.categoryName != null) r.categoryName!, if (r.city.isNotEmpty) '${r.city}, ${r.state}'].join(' · '),
          style: const TextStyle(fontSize: 12.5, color: AppColors.muted),
        ),
        const SizedBox(height: 8),
        Row(children: [
          const Icon(LucideIcons.shieldCheck, size: 14, color: AppColors.subtle),
          const SizedBox(width: 4),
          Text(r.moderationStatus == 'approved' ? 'Approved & shared with suppliers' : (r.moderationStatus == 'pending' ? 'In review by ZorinMart' : 'Not published (${r.moderationStatus})'),
              style: const TextStyle(fontSize: 12, color: AppColors.muted)),
          const Spacer(),
          Text(timeAgo(r.createdAt), style: const TextStyle(fontSize: 12, color: AppColors.subtle)),
        ]),
        if (onClose != null && r.canClose) ...[
          const Divider(height: 20),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton.icon(onPressed: onClose, icon: const Icon(LucideIcons.circleX, size: 16), label: const Text('Close requirement'), style: TextButton.styleFrom(foregroundColor: AppColors.error)),
          ),
        ],
      ]),
    );
  }
}

class BuyerEnquiryCard extends StatelessWidget {
  const BuyerEnquiryCard({super.key, required this.enquiry});
  final Enquiry enquiry;
  @override
  Widget build(BuildContext context) {
    final e = enquiry;
    return Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: const BorderSide(color: AppColors.line)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: e.productSlug != null ? () => context.push('/product/${e.productSlug}') : (e.sellerSlug != null ? () => context.push('/supplier/${e.sellerSlug}') : null),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(width: 56, height: 56, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: NetImage(e.productImage, fit: BoxFit.cover))),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(e.productTitle ?? 'Supplier enquiry', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
                if (e.sellerName != null) Text('To ${e.sellerName}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AppColors.navy, fontWeight: FontWeight.w600)),
                const SizedBox(height: 4),
                Text(e.message, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AppColors.muted)),
                const SizedBox(height: 6),
                Row(children: [StatusChip.status(e.status), const Spacer(), Text(timeAgo(e.createdAt), style: const TextStyle(fontSize: 12, color: AppColors.subtle))]),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

class MyRequirementsScreen extends ConsumerStatefulWidget {
  const MyRequirementsScreen({super.key});
  @override
  ConsumerState<MyRequirementsScreen> createState() => _MyRequirementsScreenState();
}

class _MyRequirementsScreenState extends ConsumerState<MyRequirementsScreen> {
  String? _status;
  final _listKey = GlobalKey<PagedViewState<Requirement>>();

  Future<void> _close(Requirement r) async {
    final ok = await confirmDialog(context, title: 'Close this requirement?', message: 'Suppliers will stop receiving it. You can always post a new one.', confirm: 'Close', destructive: true);
    if (!ok) return;
    try {
      final updated = await ref.read(buyerRepoProvider).closeRequirement(r.id);
      _listKey.currentState?.replaceWhere((x) => x.id == r.id, updated);
      ref.invalidate(buyerDashboardProvider);
      if (mounted) showToast(context, 'Requirement closed');
    } on ApiException catch (e) {
      if (mounted) showToast(context, e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    const filters = {null: 'All', 'open': 'Open', 'quoted': 'Quoted', 'closed': 'Closed', 'expired': 'Expired'};
    return Scaffold(
      appBar: AppBar(title: const Text('My requirements')),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AppColors.accent,
        foregroundColor: Colors.white,
        onPressed: () => context.push('/rfq/new'),
        icon: const Icon(LucideIcons.plus),
        label: const Text('New', style: TextStyle(fontWeight: FontWeight.w700)),
      ),
      body: PagedView<Requirement>(
        key: _listKey,
        fetch: (page) => ref.read(buyerRepoProvider).requirements(page: page, status: _status),
        itemBuilder: (_, r, _) => RequirementCard(requirement: r, onClose: () => _close(r)),
        empty: EmptyState(title: 'No requirements here', message: 'Post a requirement to receive offers from suppliers.', action: () => context.push('/rfq/new'), actionLabel: 'Post requirement'),
        headerSlivers: [
          SliverToBoxAdapter(
            child: SizedBox(
              height: 56,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, 0),
                scrollDirection: Axis.horizontal,
                children: [
                  for (final e in filters.entries)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(e.value),
                        selected: _status == e.key,
                        showCheckmark: false,
                        onSelected: (_) => setState(() {
                          _status = e.key;
                          // Restart the list with the new filter.
                          Future.microtask(() => _listKey.currentState?.refresh());
                        }),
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

class MyEnquiriesScreen extends ConsumerWidget {
  const MyEnquiriesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
        appBar: AppBar(title: const Text('My enquiries')),
        body: PagedView<Enquiry>(
          fetch: (page) => ref.read(buyerRepoProvider).enquiries(page: page),
          itemBuilder: (_, e, _) => BuyerEnquiryCard(enquiry: e),
          empty: EmptyState(title: 'No enquiries yet', message: 'Find a product and tap "Send Enquiry" to contact its supplier.', action: () => context.go('/categories'), actionLabel: 'Browse products'),
        ),
      );
}
