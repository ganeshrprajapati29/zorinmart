import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../../app/links.dart';
import '../../core/config/env.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/format.dart';
import '../../data/models/catalog.dart';
import '../../data/providers.dart';
import '../../widgets/badges.dart';
import '../../widgets/logo.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';

final memberPlansProvider = FutureProvider.autoDispose<List<Plan>>((ref) {
  final user = ref.watch(authProvider.select((state) => state.user));
  final roles = user?.roles ?? const ['seller'];
  final audience = ['seller', 'logistics', 'provider'].where(roles.contains).firstOrNull ?? 'buyer';
  return ref.watch(catalogRepoProvider).plans(audience: audience);
});

class FaqScreen extends ConsumerWidget {
  const FaqScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(faqsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Help & FAQ')),
      body: async.when(
        loading: () => const ListSkeleton(),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(faqsProvider)),
        data: (faqs) {
          final groups = <String, List<Faq>>{};
          for (final f in faqs) {
            groups.putIfAbsent(f.group.isEmpty ? 'General' : f.group, () => []).add(f);
          }
          return ListView(padding: const EdgeInsets.all(Space.gutter), children: [
            for (final g in groups.entries) ...[
              Padding(padding: const EdgeInsets.fromLTRB(4, Space.sm, 4, Space.xs), child: Text(g.key, style: Theme.of(context).textTheme.titleMedium)),
              Container(
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
                clipBehavior: Clip.antiAlias,
                child: Column(children: [
                  for (final f in g.value)
                    ExpansionTile(
                      shape: const Border(),
                      title: Text(f.question, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14.5)),
                      childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                      expandedAlignment: Alignment.centerLeft,
                      children: [Text(f.answer, style: const TextStyle(color: AppColors.muted, height: 1.55))],
                    ),
                ]),
              ),
            ],
            const SizedBox(height: Space.lg),
            OutlinedButton.icon(onPressed: () => context.push('/request/support'), icon: const Icon(LucideIcons.headphones, size: 18), label: const Text('Still need help? Contact us')),
          ]);
        },
      ),
    );
  }
}

class PlansScreen extends ConsumerWidget {
  const PlansScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(memberPlansProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Membership plans')),
      body: async.when(
        loading: () => const ListSkeleton(),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(memberPlansProvider)),
        data: (plans) => ListView(padding: const EdgeInsets.all(Space.gutter), children: [
          if (plans.any((p) => p.isProvisional))
            const Padding(
              padding: EdgeInsets.only(bottom: Space.md),
              child: Text('Provisional prices may change. Your exact total is confirmed before payment. UPI and bank transfers are activated after admin verification.',
                  style: TextStyle(color: AppColors.muted, fontSize: 12.5, height: 1.5)),
            ),
          for (final p in plans) _PlanCard(plan: p),
        ]),
      ),
    );
  }
}

class _PlanCard extends StatelessWidget {
  const _PlanCard({required this.plan});
  final Plan plan;
  @override
  Widget build(BuildContext context) {
    final p = plan;
    return Container(
      margin: const EdgeInsets.only(bottom: Space.md),
      padding: const EdgeInsets.all(Space.md),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: p.highlighted ? AppColors.accent : AppColors.line, width: p.highlighted ? 1.8 : 1),
        boxShadow: p.highlighted ? Shadows.raised : null,
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(p.name, style: Theme.of(context).textTheme.titleLarge)),
          if (p.highlighted) const StatusChip('Most popular', tone: Tone.brand),
        ]),
        Text(p.tagline, style: const TextStyle(color: AppColors.muted)),
        const SizedBox(height: Space.sm),
        Text.rich(TextSpan(children: [
          TextSpan(text: p.priceMinor == 0 ? 'Free' : formatInr(p.priceMinor), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, letterSpacing: -0.5)),
          if (p.priceMinor > 0) TextSpan(text: ' / ${p.durationDays >= 365 ? 'year' : p.durationDays <= 31 ? 'month' : '${p.durationDays} days'} + ${p.taxPercent}% GST', style: const TextStyle(color: AppColors.muted, fontSize: 13)),
        ])),
        if (p.trialDays > 0) ...[const SizedBox(height: Space.xs), StatusChip('${p.trialDays}-day free trial', tone: Tone.success)],
        const SizedBox(height: Space.sm),
        _Feature(p.leadQuota ?? '0 included leads / term'),
        for (final f in p.features) _Feature(f),
        const SizedBox(height: Space.sm),
        SizedBox(
          width: double.infinity,
          child: FilledButton(onPressed: () => context.push(p.priceMinor > 0 ? '/checkout/${p.id}' : '/leads'), child: Text(p.priceMinor > 0 ? 'Buy ${p.name}' : 'Use free membership')),
        ),
      ]),
    );
  }
}

class _Feature extends StatelessWidget {
  const _Feature(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Icon(LucideIcons.circleCheck, size: 17, color: AppColors.success),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 13.5))),
        ]),
      );
}

class CmsScreen extends ConsumerWidget {
  const CmsScreen({super.key, required this.slug});
  final String slug;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(cmsPageProvider(slug));
    return Scaffold(
      appBar: AppBar(title: Text(async.value?.title ?? '')),
      body: async.when(
        loading: () => const FullScreenLoader(),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(cmsPageProvider(slug))),
        data: (p) => ListView(padding: const EdgeInsets.all(Space.gutter), children: [
          Text(p.title, style: Theme.of(context).textTheme.headlineSmall),
          if (p.summary.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(p.summary, style: const TextStyle(color: AppColors.muted, fontSize: 15))),
          for (final s in p.sections) ...[
            const SizedBox(height: Space.lg),
            if (s.heading.isNotEmpty) Text(s.heading, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 6),
            Text(s.body, style: const TextStyle(height: 1.6)),
          ],
          const SizedBox(height: Space.xl),
        ]),
      ),
    );
  }
}

class AboutAppScreen extends StatelessWidget {
  const AboutAppScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('About the app')),
        body: FutureBuilder<PackageInfo>(
          future: PackageInfo.fromPlatform(),
          builder: (context, snap) {
            final info = snap.data;
            return ListView(padding: const EdgeInsets.all(Space.lg), children: [
              const Center(child: BrandBadge(size: 210)),
              const SizedBox(height: Space.lg),
              _row('Version', info == null ? '…' : '${info.version} (${info.buildNumber})'),
              _row('Server', Uri.parse(Env.apiBaseUrl).host),
              const SizedBox(height: Space.lg),
              OutlinedButton.icon(onPressed: () => openExternal(Env.siteUrl), icon: const Icon(LucideIcons.globe, size: 18), label: const Text('Open website')),
              const SizedBox(height: Space.sm),
              OutlinedButton.icon(
                onPressed: () => showLicensePage(context: context, applicationName: 'ZorinMart', applicationIcon: const Padding(padding: EdgeInsets.all(8), child: BrandMark(size: 48))),
                icon: const Icon(LucideIcons.scroll, size: 18),
                label: const Text('Open-source licences'),
              ),
              const SizedBox(height: Space.lg),
              const Text('ZorinMart logo © ZorinMart. Inter typeface © The Inter Project Authors (SIL Open Font License). Icons by Lucide (ISC).',
                  style: TextStyle(color: AppColors.muted, fontSize: 12, height: 1.5), textAlign: TextAlign.center),
            ]);
          },
        ),
      );

  Widget _row(String k, String v) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(children: [Expanded(child: Text(k, style: const TextStyle(color: AppColors.muted))), Text(v, style: const TextStyle(fontWeight: FontWeight.w600))]),
      );
}

class NotFoundScreen extends StatelessWidget {
  const NotFoundScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(Space.lg),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              SvgPicture.asset('assets/illustrations/no-results.svg', height: 140),
              const SizedBox(height: Space.md),
              Text('Page not found', style: Theme.of(context).textTheme.headlineSmall),
              const SizedBox(height: Space.xs),
              const Text('This link is broken or the content was removed.', style: TextStyle(color: AppColors.muted), textAlign: TextAlign.center),
              const SizedBox(height: Space.lg),
              FilledButton(onPressed: () => context.go('/home'), child: const Text('Go to home')),
            ]),
          ),
        ),
      );
}
