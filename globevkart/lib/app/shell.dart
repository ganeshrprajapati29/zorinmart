import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../data/models/json.dart';
import '../features/auth/auth_controller.dart';
import '../features/shop/shop_screens.dart' show cartProvider;
import '../core/theme/tokens.dart';
import 'app_gate.dart';
import '../widgets/common.dart';

/// Bottom-tab shell (design): Home · Categories · Cart · Account.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.shell});
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn = ref.watch(authProvider.select((s) => s.isSignedIn));
    final count = signedIn ? intOf(ref.watch(cartProvider).value?['count']) : 0;
    return Scaffold(
      body: Column(
        children: [
          Expanded(child: shell),
          const ConfigBanners(),
          const OfflineBanner(),
        ],
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: Color(0xFFE9EDF4))),
        ),
        // Large system font sizes must not push tab labels out of their slots.
        child: MediaQuery(
          data: MediaQuery.of(context).copyWith(textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.1)),
          child: NavigationBar(
            selectedIndex: shell.currentIndex,
            onDestinationSelected: (i) => shell.goBranch(i, initialLocation: i == shell.currentIndex),
            destinations: [
              const NavigationDestination(icon: Icon(LucideIcons.house), label: 'Home'),
              const NavigationDestination(icon: Icon(LucideIcons.layoutGrid), label: 'Categories'),
              NavigationDestination(
                icon: Badge(isLabelVisible: count > 0, backgroundColor: AppColors.error, label: Text(count > 99 ? '99+' : '$count'), child: const Icon(LucideIcons.shoppingCart)),
                label: 'Cart',
              ),
              const NavigationDestination(icon: Icon(LucideIcons.user), label: 'Account'),
            ],
          ),
        ),
      ),
    );
  }
}
