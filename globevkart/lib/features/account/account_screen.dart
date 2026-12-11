import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/links.dart';
import '../../core/config/env.dart';
import '../../core/config/remote_config.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/format.dart';
import '../../data/providers.dart';
import '../../widgets/badges.dart';
import '../../widgets/common.dart';
import '../../widgets/logo.dart';
import '../auth/auth_controller.dart';

class AccountScreen extends ConsumerWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).user;
    final config = ref.watch(remoteConfigProvider);
    final saved = ref.watch(savedProductsProvider).length;

    return Scaffold(
      backgroundColor: AppColors.surface,
      body: ListView(padding: EdgeInsets.zero, children: [
        // Profile header (design: "Profile Screen").
        Container(
          color: Colors.white,
          padding: EdgeInsets.fromLTRB(Space.gutter, MediaQuery.paddingOf(context).top + Space.md, Space.xs, Space.md),
          child: user == null
              ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const BrandLogo(size: 36, showTagline: true),
                  const SizedBox(height: Space.md),
                  const Text('Login to track orders, save your wishlist and check out faster.', style: TextStyle(color: AppColors.muted, height: 1.45)),
                  const SizedBox(height: Space.md),
                  Padding(
                    padding: const EdgeInsets.only(right: Space.sm),
                    child: Row(children: [
                      Expanded(child: FilledButton(onPressed: () => context.push('/login?from=/account'), child: const Text('Login'))),
                      const SizedBox(width: 10),
                      Expanded(child: OutlinedButton(onPressed: () => context.push('/register?from=/account'), child: const Text('Sign Up'))),
                    ]),
                  ),
                ])
              : Row(children: [
                  CircleAvatar(
                    radius: 30,
                    backgroundColor: AppColors.blueSoft,
                    child: Text(initials(user.name), style: const TextStyle(color: AppColors.navy, fontWeight: FontWeight.w800, fontSize: 19)),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(user.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
                      if (user.email != null) Text(user.email!, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
                      if (user.phone != null)
                        Row(children: [
                          Text('+91 ${user.phone}', style: const TextStyle(color: AppColors.muted, fontSize: 13)),
                          const SizedBox(width: 6),
                          user.phoneVerified ? const StatusChip('Verified', tone: Tone.success) : const StatusChip('Unverified', tone: Tone.warning),
                        ]),
                    ]),
                  ),
                  IconButton(tooltip: 'Settings', onPressed: () => context.push('/about-app'), icon: const Icon(LucideIcons.settings, color: AppColors.slate)),
                ]),
        ),
        _Section('', [
          _Item(LucideIcons.package, 'My Orders', onTap: () => context.push(user == null ? '/login?from=/orders' : '/orders')),
          _Item(LucideIcons.heart, 'My Wishlist', trailing: saved == 0 ? null : '$saved', onTap: () => context.push('/saved')),
          _Item(LucideIcons.shoppingCart, 'My Cart', onTap: () => context.go('/cart')),
          _Item(LucideIcons.creditCard, 'Payment History', onTap: () => context.push(user == null ? '/login?from=/payments' : '/payments')),
          _Item(LucideIcons.bell, 'Notifications', onTap: () => context.push(user == null ? '/login?from=/notifications' : '/notifications')),
          _Item(LucideIcons.headphones, 'Help & Support', onTap: () => context.push('/request/support')),
          _Item(LucideIcons.circleHelp, 'FAQs', onTap: () => context.push('/faq')),
          _Item(LucideIcons.info, 'About ZorinMart', onTap: () => context.push('/page/about')),
        ]),
        _Section('Sell on ZorinMart', [
          if (user?.isSeller == true) ...[
            _Item(LucideIcons.store, 'Seller dashboard', onTap: () => context.push('/dashboard')),
            _Item(LucideIcons.package, 'My products', onTap: () => context.push('/seller/products')),
            _Item(LucideIcons.truck, 'Orders to pack & ship', onTap: () => context.push('/seller/orders')),
            _Item(LucideIcons.building2, 'Store profile', onTap: () => context.push('/seller/profile')),
            _Item(LucideIcons.layoutTemplate, 'My storefront', onTap: () => context.push('/seller/storefront')),
          ] else
            _Item(LucideIcons.store, 'Become a seller', onTap: () => context.push(user == null ? '/register?role=seller' : '/seller/onboarding')),
          _Item(LucideIcons.gem, 'Seller plans', onTap: () => context.push('/plans')),
          if (config.feature('sellerPortalLink')) _Item(LucideIcons.monitor, 'Open Seller Portal (web)', onTap: () => openExternal('${Env.siteUrl}/dashboard')),
        ]),
        _Section('Policies', [
          _Item(LucideIcons.fileText, 'Terms & Conditions', onTap: () => context.push('/page/terms')),
          _Item(LucideIcons.shieldCheck, 'Privacy Policy', onTap: () => context.push('/page/privacy')),
          _Item(LucideIcons.receiptText, 'Return & Refund Policy', onTap: () => context.push('/page/refund-policy')),
          _Item(LucideIcons.truck, 'Shipping Policy', onTap: () => context.push('/page/shipping-policy')),
          _Item(LucideIcons.smartphone, 'App version & info', onTap: () => context.push('/about-app')),
        ]),
        if (user != null)
          _Section('', [
            _Item(LucideIcons.logOut, 'Logout', danger: true, onTap: () async {
              if (await confirmDialog(context, title: 'Logout?', message: 'You can log back in any time with your password or mobile OTP.', confirm: 'Logout')) {
                await ref.read(authProvider.notifier).logout();
                if (context.mounted) showToast(context, 'Logged out');
              }
            }),
            _Item(LucideIcons.userX, 'Delete account', danger: true, onTap: () => _deleteAccount(context, ref)),
          ]),
        const SizedBox(height: Space.xl),
      ]),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section(this.title, this.items);
  final String title;
  final List<Widget> items;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (title.isNotEmpty) Padding(
            padding: const EdgeInsets.only(left: 4, bottom: 8),
            child: Semantics(header: true, child: Text(title.toUpperCase(), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.muted, letterSpacing: 0.8))),
          ),
          Container(
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
            clipBehavior: Clip.antiAlias,
            child: Column(children: [
              for (var i = 0; i < items.length; i++) ...[items[i], if (i < items.length - 1) const Divider(indent: 52)],
            ]),
          ),
        ]),
      );
}

class _Item extends StatelessWidget {
  const _Item(this.icon, this.label, {required this.onTap, this.trailing, this.danger = false});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final String? trailing;
  final bool danger;
  @override
  Widget build(BuildContext context) => ListTile(
        minTileHeight: 52,
        leading: Icon(icon, size: 20, color: danger ? AppColors.error : AppColors.slate),
        title: Text(label, style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14.5, color: danger ? AppColors.error : AppColors.slate)),
        trailing: Row(mainAxisSize: MainAxisSize.min, children: [
          if (trailing != null) Text(trailing!, style: const TextStyle(color: AppColors.muted, fontWeight: FontWeight.w600)),
          const SizedBox(width: 4),
          const Icon(LucideIcons.chevronRight, size: 18, color: AppColors.subtle),
        ]),
        onTap: onTap,
      );
}

Future<void> _deleteAccount(BuildContext context, WidgetRef ref) async {
  final controller = TextEditingController();
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text('Delete account permanently?'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Your name, email, mobile number, notifications and sessions are removed. Seller products are taken down. This cannot be undone.', style: TextStyle(color: AppColors.muted, height: 1.45)),
          const SizedBox(height: 14),
          const Text('Type DELETE to confirm', style: TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          TextField(controller: controller, autofocus: true, onChanged: (_) => setState(() {})),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.error, minimumSize: const Size(96, 44)),
            onPressed: controller.text.trim() == 'DELETE' ? () => Navigator.pop(ctx, true) : null,
            child: const Text('Delete'),
          ),
        ],
      ),
    ),
  );
  controller.dispose();
  if (confirmed != true || !context.mounted) return;
  try {
    await ref.read(engagementRepoProvider).deleteAccount();
    await ref.read(authProvider.notifier).logout();
    if (context.mounted) showToast(context, 'Your account has been deleted');
  } catch (e) {
    if (context.mounted) showToast(context, errorMessage(e), error: true);
  }
}
