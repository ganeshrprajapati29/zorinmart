import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/tokens.dart';
import '../auth/auth_controller.dart';
import '../buyer/buyer_screens.dart';
import '../seller/seller_screens.dart';

final dashboardModeProvider = StateProvider<String?>((_) => null);

/// Fourth tab: guest prompt, buyer dashboard, or seller hub (sellers can switch to buying).
class DashboardTab extends ConsumerWidget {
  const DashboardTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authProvider);
    final user = auth.user;
    if (user == null) return const _GuestPrompt();

    final mode = ref.watch(dashboardModeProvider) ?? (user.isSeller ? 'seller' : 'buyer');
    return Scaffold(
      appBar: AppBar(
        title: Text(mode == 'seller' ? 'Seller Hub' : 'My Deals'),
        bottom: user.isSeller
            ? PreferredSize(
                preferredSize: const Size.fromHeight(56),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.gutter, Space.sm),
                  child: SizedBox(
                    width: double.infinity,
                    child: SegmentedButton<String>(
                      segments: const [
                        ButtonSegment(value: 'seller', label: Text('Selling'), icon: Icon(LucideIcons.store, size: 16)),
                        ButtonSegment(value: 'buyer', label: Text('Buying'), icon: Icon(LucideIcons.shoppingBag, size: 16)),
                      ],
                      selected: {mode},
                      showSelectedIcon: false,
                      style: SegmentedButton.styleFrom(selectedBackgroundColor: AppColors.navy, selectedForegroundColor: Colors.white, minimumSize: const Size(0, 42)),
                      onSelectionChanged: (s) => ref.read(dashboardModeProvider.notifier).state = s.first,
                    ),
                  ),
                ),
              )
            : null,
      ),
      body: mode == 'seller' ? const SellerDashboardView() : const BuyerDashboardView(),
    );
  }
}

class _GuestPrompt extends StatelessWidget {
  const _GuestPrompt();
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    const points = [
      (LucideIcons.clipboardList, 'Track every order from payment to delivery'),
      (LucideIcons.inbox, 'Manage orders and customer questions'),
      (LucideIcons.badgeCheck, 'Build a verified business profile'),
      (LucideIcons.chartColumn, 'See product views and lead activity'),
    ];
    return Scaffold(
      appBar: AppBar(title: const Text('My Business')),
      body: ListView(padding: const EdgeInsets.all(Space.lg), children: [
        SvgPicture.asset('assets/onboarding/shop.svg', height: 200),
        const SizedBox(height: Space.md),
        Text('Your seller business, in one place', style: t.headlineSmall, textAlign: TextAlign.center),
        const SizedBox(height: Space.xs),
        Text('Sign in to see your dashboard. Browsing and posting requirements works without an account.', style: t.bodyMedium?.copyWith(color: AppColors.muted), textAlign: TextAlign.center),
        const SizedBox(height: Space.lg),
        for (final (icon, text) in points)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(children: [
              Container(width: 36, height: 36, decoration: BoxDecoration(color: AppColors.accentSoft, borderRadius: BorderRadius.circular(10)), child: Icon(icon, size: 18, color: AppColors.accentText)),
              const SizedBox(width: 12),
              Expanded(child: Text(text, style: const TextStyle(fontWeight: FontWeight.w500))),
            ]),
          ),
        const SizedBox(height: Space.lg),
        FilledButton(onPressed: () => context.push('/login?from=/dashboard'), child: const Text('Sign in')),
        const SizedBox(height: Space.xs),
        OutlinedButton(onPressed: () => context.push('/register?from=/dashboard'), child: const Text('Create free account')),
      ]),
    );
  }
}
