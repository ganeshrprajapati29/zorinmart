import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/config/remote_config.dart';
import '../data/providers.dart';
import '../features/account/account_screen.dart';
import '../features/account/content_screens.dart';
import '../features/account/saved_screen.dart';
import '../features/account/service_request_screen.dart';
import '../features/auth/auth_controller.dart';
import '../features/auth/auth_screens.dart';
import '../features/buyer/buyer_screens.dart';
import '../features/catalog/categories_screen.dart';
import '../features/catalog/category_screen.dart';
import '../features/catalog/product_list_screen.dart';
import '../features/catalog/regions_screen.dart';
import '../features/catalog/search_screen.dart';
import '../features/dashboard/dashboard_tab.dart';
import '../features/home/home_screen.dart';
import '../features/onboarding/onboarding_screen.dart';
import '../features/product/gallery_screen.dart';
import '../features/product/product_screen.dart';
import '../features/rfq/rfq_screens.dart';
import '../features/seller/growth_screens.dart';
import '../features/shop/shop_screens.dart';
import '../features/seller/seller_screens.dart';
import '../features/leads/leads_screen.dart';
import '../features/payments/payments_screen.dart';
import '../features/supplier/supplier_screens.dart';
import '../features/notifications/notifications_screen.dart';
import '../features/services/service_screens.dart';
import '../features/seller/seller_products_screens.dart';
import 'app_gate.dart';
import 'shell.dart';

final _rootKey = GlobalKey<NavigatorState>();

/// Paths that require a signed-in user; guests are sent to login and returned afterwards.
const _protected = ['/buyer', '/seller', '/leads', '/checkout', '/payments', '/notifications', '/account/requests', '/cart', '/shop', '/orders'];

final routerProvider = Provider<GoRouter>((ref) {
  final prefs = ref.read(prefsProvider);
  final authListenable = AuthListenable(ref);
  ref.onDispose(authListenable.dispose);

  return GoRouter(
    navigatorKey: _rootKey,
    initialLocation: prefs.onboardingDone ? '/home' : '/welcome',
    refreshListenable: authListenable,
    redirect: (context, state) {
      final auth = ref.read(authProvider);
      final path = state.uri.path;
      final config = ref.read(remoteConfigProvider);
      final feature = featureForPath(path);
      if (feature != null && !config.feature(feature)) return '/unavailable';
      final guestRfqBlocked = path == '/rfq/new' && !config.feature('guestRfq');
      final needsAuth = guestRfqBlocked || _protected.any((p) => path.startsWith(p));
      if (needsAuth && auth.status == AuthStatus.guest) {
        return Uri(path: '/login', queryParameters: {'from': state.uri.toString()}).toString();
      }
      // Signed-in users never see the login screen (register handles its own OTP step).
      if (auth.isSignedIn && path == '/login') {
        return state.uri.queryParameters['from'] ?? '/home';
      }
      return null;
    },
    errorBuilder: (context, state) => const NotFoundScreen(),
    routes: [
      GoRoute(path: '/', redirect: (_, _) => '/home'),
      GoRoute(parentNavigatorKey: _rootKey, path: '/unavailable', builder: (_, _) => const FeatureUnavailableScreen()),
      GoRoute(path: '/welcome', builder: (_, _) => const OnboardingScreen()),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => AppShell(shell: shell),
        branches: [
          StatefulShellBranch(routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/categories', builder: (_, _) => const CategoriesScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/cart', builder: (_, _) => const CartScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/account', builder: (_, _) => const AccountScreen())]),
        ],
      ),
      GoRoute(parentNavigatorKey: _rootKey, path: '/search', builder: (_, s) => SearchScreen(initialQuery: s.uri.queryParameters['q'])),
      GoRoute(
        parentNavigatorKey: _rootKey,
        path: '/products',
        builder: (_, s) => ProductListScreen(
          title: s.uri.queryParameters['title'] ?? 'Products',
          q: s.uri.queryParameters['q'],
          category: s.uri.queryParameters['category'],
          sub: s.uri.queryParameters['sub'],
          state: s.uri.queryParameters['state'],
          sort: s.uri.queryParameters['sort'],
        ),
      ),
      GoRoute(parentNavigatorKey: _rootKey, path: '/category/:slug', builder: (_, s) => CategoryScreen(slug: s.pathParameters['slug']!)),
      GoRoute(
        parentNavigatorKey: _rootKey,
        path: '/product/:slug',
        builder: (_, s) => ProductScreen(slug: s.pathParameters['slug']!),
        routes: [
          GoRoute(
            parentNavigatorKey: _rootKey,
            path: 'gallery',
            pageBuilder: (_, s) => CustomTransitionPage(
              opaque: false,
              child: GalleryScreen(slug: s.pathParameters['slug']!, initialIndex: int.tryParse(s.uri.queryParameters['i'] ?? '') ?? 0),
              transitionsBuilder: (_, a, _, child) => FadeTransition(opacity: a, child: child),
            ),
          ),
        ],
      ),
      GoRoute(parentNavigatorKey: _rootKey, path: '/suppliers', builder: (_, s) => SuppliersScreen(state: s.uri.queryParameters['state'])),
      GoRoute(parentNavigatorKey: _rootKey, path: '/supplier/:slug', builder: (_, s) => SupplierScreen(slug: s.pathParameters['slug']!)),
      GoRoute(parentNavigatorKey: _rootKey, path: '/regions', builder: (_, _) => const RegionsScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/region/:slug', builder: (_, s) => RegionScreen(slug: s.pathParameters['slug']!)),
      GoRoute(
        parentNavigatorKey: _rootKey,
        path: '/rfq/new',
        builder: (_, s) => RfqWizardScreen(initialTitle: s.uri.queryParameters['title'], initialCategoryId: s.uri.queryParameters['category'], source: s.uri.queryParameters['source'] ?? 'wizard'),
      ),
      GoRoute(parentNavigatorKey: _rootKey, path: '/login', builder: (_, s) => LoginScreen(from: s.uri.queryParameters['from'])),
      GoRoute(parentNavigatorKey: _rootKey, path: '/register', builder: (_, s) => RegisterScreen(role: s.uri.queryParameters['role'] ?? 'buyer', from: s.uri.queryParameters['from'])),
      GoRoute(
        parentNavigatorKey: _rootKey,
        path: '/verify-otp',
        builder: (_, s) {
          final extra = s.extra is Map ? s.extra as Map : const {};
          return OtpScreen(
            phone: '${extra['phone'] ?? s.uri.queryParameters['phone'] ?? ''}',
            purpose: '${extra['purpose'] ?? 'login'}',
            devCode: extra['devCode'] as String?,
            from: extra['from'] as String?,
          );
        },
      ),
      GoRoute(parentNavigatorKey: _rootKey, path: '/forgot-password', builder: (_, _) => const ForgotPasswordScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/buyer/requirements', builder: (_, _) => const MyRequirementsScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/buyer/enquiries', builder: (_, _) => const MyEnquiriesScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/onboarding', builder: (_, _) => const SellerOnboardingScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/enquiries', builder: (_, _) => const SellerEnquiriesScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/profile', builder: (_, _) => const SellerProfileScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/storefront', builder: (_, _) => const StorefrontSettingsScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/dashboard', builder: (_, _) => const DashboardTab()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/requirement', builder: (_, _) => const RfqLandingScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/shop/checkout', builder: (_, _) => const CheckoutScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/shop/pay/:id', builder: (_, s) => ShopPayScreen(id: s.pathParameters['id']!)),
      GoRoute(parentNavigatorKey: _rootKey, path: '/orders', builder: (_, _) => const MyOrdersScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/orders/:id', builder: (_, s) => OrderScreen(id: s.pathParameters['id']!)),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/orders', builder: (_, _) => const SellerOrdersScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/orders/:id', builder: (_, s) => SellerOrderScreen(id: s.pathParameters['id']!)),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/facebook-leads', builder: (_, _) => const FacebookLeadsScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/facebook-leads/:id', builder: (_, s) => LeadOrderScreen(orderId: s.pathParameters['id']!)),
      GoRoute(parentNavigatorKey: _rootKey, path: '/saved', builder: (_, _) => const SavedScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/faq', builder: (_, _) => const FaqScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/plans', builder: (_, _) => const PlansScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/leads', builder: (_, _) => const MemberLeadsScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/checkout/:planId', builder: (_, s) => PaymentCheckoutScreen(planId: s.pathParameters['planId']!)),
      GoRoute(parentNavigatorKey: _rootKey, path: '/payments', builder: (_, _) => const PaymentHistoryScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/payments/:id', builder: (_, s) => PaymentOrderScreen(orderId: s.pathParameters['id']!)),
      GoRoute(parentNavigatorKey: _rootKey, path: '/page/:slug', builder: (_, s) => CmsScreen(slug: s.pathParameters['slug']!)),
      GoRoute(parentNavigatorKey: _rootKey, path: '/request/:topic', builder: (_, s) => ServiceRequestScreen(topic: s.pathParameters['topic']!, subject: s.uri.queryParameters['subject'])),
      GoRoute(parentNavigatorKey: _rootKey, path: '/about-app', builder: (_, _) => const AboutAppScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/notifications', builder: (_, _) => const NotificationsScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/logistics/book', builder: (_, _) => const TruckBookingScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/loans/apply', builder: (_, _) => const LoanApplyScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/account/requests', builder: (_, _) => const MyRequestsScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/products', builder: (_, _) => const SellerProductsScreen()),
      GoRoute(parentNavigatorKey: _rootKey, path: '/seller/products/:id', builder: (_, s) => SellerProductEditorScreen(productId: s.pathParameters['id'] == 'new' ? null : s.pathParameters['id'])),
    ],
  );
});
