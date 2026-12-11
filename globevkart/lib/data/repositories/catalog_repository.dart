import '../../core/network/api_client.dart';
import '../models/catalog.dart';
import '../models/engagement.dart';
import '../models/json.dart';

/// Filters accepted by `GET /products` (all applied server-side).
class ProductQuery {
  const ProductQuery({this.q, this.category, this.sub, this.child, this.type, this.state, this.seller, this.brand, this.minPrice, this.maxPrice, this.moqMax, this.verified = false, this.featured = false, this.sort = 'relevance'});

  final String? q;
  final String? category;
  final String? sub;
  /// Third-level (child) category slug under [sub].
  final String? child;
  /// Product type, e.g. "Low speed".
  final String? type;
  final String? state;
  final String? seller;
  final String? brand;
  /// Rupees (the API converts to paise).
  final int? minPrice;
  final int? maxPrice;
  final int? moqMax;
  final bool verified;
  final bool featured;
  final String sort;

  int get activeFilterCount => [sub, child, type, state, minPrice, maxPrice, moqMax].where((v) => v != null).length + (verified ? 1 : 0);

  ProductQuery copyWith({
    Object? q = _keep,
    Object? category = _keep,
    Object? sub = _keep,
    Object? child = _keep,
    Object? type = _keep,
    Object? brand = _keep,
    Object? state = _keep,
    Object? minPrice = _keep,
    Object? maxPrice = _keep,
    Object? moqMax = _keep,
    bool? verified,
    String? sort,
  }) =>
      ProductQuery(
        q: q == _keep ? this.q : q as String?,
        category: category == _keep ? this.category : category as String?,
        sub: sub == _keep ? this.sub : sub as String?,
        child: child == _keep ? this.child : child as String?,
        type: type == _keep ? this.type : type as String?,
        state: state == _keep ? this.state : state as String?,
        seller: seller,
        brand: brand == _keep ? this.brand : brand as String?,
        minPrice: minPrice == _keep ? this.minPrice : minPrice as int?,
        maxPrice: maxPrice == _keep ? this.maxPrice : maxPrice as int?,
        moqMax: moqMax == _keep ? this.moqMax : moqMax as int?,
        verified: verified ?? this.verified,
        featured: featured,
        sort: sort ?? this.sort,
      );

  ProductQuery clearFilters() => ProductQuery(q: q, category: category, seller: seller, brand: brand, featured: featured, sort: sort);

  Map<String, dynamic> toQuery(int page, int limit) => {
        'q': q,
        'category': category,
        'sub': sub,
        'child': child,
        'type': type,
        'state': state,
        'seller': seller,
        'brand': brand,
        'minPrice': minPrice,
        'maxPrice': maxPrice,
        'moqMax': moqMax,
        'verified': verified ? 'true' : null,
        'featured': featured ? 'true' : null,
        'sort': sort == 'relevance' ? null : sort,
        'page': page,
        'limit': limit,
      };

  @override
  bool operator ==(Object other) => other is ProductQuery && other.toQuery(1, 1).toString() == toQuery(1, 1).toString();

  @override
  int get hashCode => toQuery(1, 1).toString().hashCode;
}

const _keep = Object();

class CatalogRepository {
  CatalogRepository(this._api);
  final ApiClient _api;

  Future<HomeData> home() => _api.get('/home', parse: HomeData.fromJson);

  Future<List<Category>> categories() => _api.get('/categories', parse: (d) => asJsonList(d).map(Category.fromJson).toList());

  Future<CategoryDetail> category(String slug) => _api.get('/categories/$slug', parse: CategoryDetail.fromJson);

  Future<Paged<ProductSummary>> products(ProductQuery q, {int page = 1, int limit = 20}) =>
      _api.getPage('/products', query: q.toQuery(page, limit), item: ProductSummary.fromJson);

  Future<ProductDetail> product(String slug) => _api.get('/products/$slug', parse: ProductDetail.fromJson);

  Future<Paged<SupplierSummary>> suppliers({String? q, String? state, String? category, bool verified = false, int page = 1, int limit = 20}) => _api.getPage(
        '/suppliers',
        query: {'q': q, 'state': state, 'category': category, 'verified': verified ? 'true' : null, 'page': page, 'limit': limit},
        item: SupplierSummary.fromJson,
      );

  Future<({SupplierSummary supplier, List<ProductSummary> products})> supplier(String slug) => _api.get('/suppliers/$slug', parse: (d) {
        final j = asJson(d);
        return (supplier: SupplierSummary.fromJson(asJson(j['supplier'])), products: asJsonList(j['products']).map(ProductSummary.fromJson).toList());
      });

  Future<List<Region>> regions() => _api.get('/regions', parse: (d) => asJsonList(d).map(Region.fromJson).toList());

  Future<Region> region(String slug) => _api.get('/regions/$slug', parse: (d) => Region.fromJson(asJson(d)));

  Future<List<Plan>> plans({String audience = 'seller'}) => _api.get('/plans', query: {'audience': audience}, parse: (d) => asJsonList(d).map(Plan.fromJson).toList());

  Future<List<Faq>> faqs() => _api.get('/faqs', parse: (d) => asJsonList(d).map(Faq.fromJson).toList());

  Future<CmsPage> page(String slug) => _api.get('/cms/$slug', parse: CmsPage.fromJson);

  Future<Json> siteSettings() => _api.get('/settings/site', parse: asJson);

  Future<FormOptions> formOptions() => _api.get('/form-options', parse: (d) => FormOptions.fromJson(asJson(d)));
}

/// Public intake forms (rate-limited server-side; honeypot left empty).
class FormsRepository {
  FormsRepository(this._api);
  final ApiClient _api;

  Future<({String id, bool duplicate})> postRequirement({
    required String title,
    String? categoryId,
    required String name,
    required String phone,
    String? email,
    required int quantity,
    required String unit,
    required String state,
    required String city,
    String? pincode,
    String? message,
    String source = 'wizard',
  }) =>
      _api.post('/requirements',
          body: {
            'title': title,
            'categoryId': ?categoryId,
            'name': name,
            'phone': phone,
            'email': email ?? '',
            'quantity': quantity,
            'unit': unit,
            'state': state,
            'city': city,
            'pincode': ?pincode,
            'message': message ?? '',
            'source': source,
          },
          parse: (d) => (id: str(asJson(d)['id']), duplicate: boolOf(asJson(d)['duplicate'])));

  Future<void> sendEnquiry({String? productId, String? sellerSlug, required String name, required String phone, String? email, int? quantity, required String message}) => _api.post('/enquiries', body: {
        'productId': ?productId,
        'sellerSlug': ?sellerSlug,
        'name': name,
        'phone': phone,
        'email': email ?? '',
        'quantity': ?quantity,
        'message': message,
      });

  /// topic: general | advertise | logistics | loans | services | support
  Future<void> contact({required String topic, required String name, required String email, String? phone, String? subject, required String message}) => _api.post('/contact', body: {
        'topic': topic,
        'name': name,
        'email': email,
        if (phone != null && phone.isNotEmpty) 'phone': phone,
        if (subject != null && subject.isNotEmpty) 'subject': subject,
        'message': message,
      });
}
