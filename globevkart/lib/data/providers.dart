import 'package:flutter/widgets.dart' show AppLifecycleListener;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/network/api_client.dart';
import '../core/storage/prefs.dart';
import '../core/storage/secure_store.dart';
import 'models/catalog.dart';
import 'models/engagement.dart';
import 'repositories/account_repository.dart';
import 'repositories/catalog_repository.dart';
import 'repositories/engagement_repository.dart';

/// Overridden in `main()` once SharedPreferences has loaded.
final prefsProvider = Provider<Prefs>((_) => throw UnimplementedError('prefsProvider must be overridden'));

final secureStoreProvider = Provider((_) => SecureStore());
final sessionTokensProvider = Provider((ref) => SessionTokens(ref.watch(secureStoreProvider)));
final apiClientProvider = Provider((ref) => ApiClient(ref.watch(sessionTokensProvider)));

final catalogRepoProvider = Provider((ref) => CatalogRepository(ref.watch(apiClientProvider)));
final formsRepoProvider = Provider((ref) => FormsRepository(ref.watch(apiClientProvider)));
final authRepoProvider = Provider((ref) => AuthRepository(ref.watch(apiClientProvider)));
final buyerRepoProvider = Provider((ref) => BuyerRepository(ref.watch(apiClientProvider)));
final sellerRepoProvider = Provider((ref) => SellerRepository(ref.watch(apiClientProvider)));
final engagementRepoProvider = Provider((ref) => EngagementRepository(ref.watch(apiClientProvider)));

// ---------------- Cached public data ----------------

final homeProvider = FutureProvider<HomeData>((ref) => ref.watch(catalogRepoProvider).home());
final categoriesProvider = FutureProvider<List<Category>>((ref) => ref.watch(catalogRepoProvider).categories());
final regionsProvider = FutureProvider<List<Region>>((ref) => ref.watch(catalogRepoProvider).regions());

/// Categories, home sections and form options are edited live in the admin panel. The cached copies
/// above are dropped whenever the app returns to the foreground after a minute or more, so new
/// categories / sub-categories show up without reinstalling or force-closing the app.
final publicDataRefresherProvider = Provider<void>((ref) {
  var pausedAt = DateTime.now();
  final listener = AppLifecycleListener(
    onHide: () => pausedAt = DateTime.now(),
    onResume: () {
      if (DateTime.now().difference(pausedAt) < const Duration(minutes: 1)) return;
      ref.invalidate(homeProvider);
      ref.invalidate(categoriesProvider);
      ref.invalidate(regionsProvider);
      ref.invalidate(formOptionsProvider);
      ref.invalidate(featuredProductsProvider);
      ref.invalidate(newArrivalsProvider);
      ref.invalidate(trendingProvider);
      ref.invalidate(homeSuppliersProvider);
    },
  );
  ref.onDispose(listener.dispose);
});

final categoryProvider = FutureProvider.autoDispose.family<CategoryDetail, String>((ref, slug) => ref.watch(catalogRepoProvider).category(slug));
final productProvider = FutureProvider.autoDispose.family<ProductDetail, String>((ref, slug) => ref.watch(catalogRepoProvider).product(slug));
final supplierProvider = FutureProvider.autoDispose.family((ref, String slug) => ref.watch(catalogRepoProvider).supplier(slug));
final regionProvider = FutureProvider.autoDispose.family<Region, String>((ref, slug) => ref.watch(catalogRepoProvider).region(slug));
final plansProvider = FutureProvider.autoDispose<List<Plan>>((ref) => ref.watch(catalogRepoProvider).plans());
final faqsProvider = FutureProvider.autoDispose<List<Faq>>((ref) => ref.watch(catalogRepoProvider).faqs());
/// Loan purposes / load types (admin-editable). Falls back to built-in lists when offline.
final formOptionsProvider = FutureProvider<FormOptions>((ref) async {
  try {
    return await ref.watch(catalogRepoProvider).formOptions();
  } catch (_) {
    return FormOptions.fallback;
  }
});
final cmsPageProvider = FutureProvider.autoDispose.family<CmsPage, String>((ref, slug) => ref.watch(catalogRepoProvider).page(slug));

/// Featured products for the home rails.
final featuredProductsProvider = FutureProvider<List<ProductSummary>>(
  (ref) async => (await ref.watch(catalogRepoProvider).products(const ProductQuery(featured: true), limit: 10)).items,
);
final newArrivalsProvider = FutureProvider<List<ProductSummary>>(
  (ref) async => (await ref.watch(catalogRepoProvider).products(const ProductQuery(sort: 'newest'), limit: 10)).items,
);
final trendingProvider = FutureProvider<List<ProductSummary>>(
  (ref) async => (await ref.watch(catalogRepoProvider).products(const ProductQuery(sort: 'popular'), limit: 10)).items,
);
final homeSuppliersProvider = FutureProvider((ref) async => (await ref.watch(catalogRepoProvider).suppliers(limit: 8)).items);

// ---------------- Saved products (device-local until the API ships) ----------------

class SavedProductsNotifier extends Notifier<List<ProductSummary>> {
  @override
  List<ProductSummary> build() => ref.watch(prefsProvider).savedProducts.map(ProductSummary.fromJson).toList();

  bool isSaved(String id) => state.any((p) => p.id == id);

  Future<bool> toggle(ProductSummary p) async {
    final saved = isSaved(p.id);
    state = saved ? state.where((x) => x.id != p.id).toList() : [p, ...state];
    await ref.read(prefsProvider).setSavedProducts(state.map((e) => e.toJson()).toList());
    return !saved;
  }
}

final savedProductsProvider = NotifierProvider<SavedProductsNotifier, List<ProductSummary>>(SavedProductsNotifier.new);
