import 'json.dart';

class MediaImage {
  const MediaImage({required this.url, this.alt = ''});
  final String url;
  final String alt;
  factory MediaImage.fromJson(Object? v) {
    final j = asJson(v);
    return MediaImage(url: str(j['url']), alt: str(j['alt']));
  }
  Json toJson() => {'url': url, 'alt': alt};
}

class NamedRef {
  const NamedRef({required this.name, required this.slug});
  final String name;
  final String slug;
  factory NamedRef.fromJson(Object? v) {
    final j = asJson(v);
    return NamedRef(name: str(j['name']), slug: str(j['slug']));
  }
  Json toJson() => {'name': name, 'slug': slug};
}

class Location {
  const Location({this.city = '', this.state = '', this.stateSlug = ''});
  final String city;
  final String state;
  final String stateSlug;
  factory Location.fromJson(Object? v) {
    final j = asJson(v);
    return Location(city: str(j['city']), state: str(j['state']), stateSlug: str(j['stateSlug']));
  }
  String get label => [city, state].where((s) => s.isNotEmpty).join(', ');
  Json toJson() => {'city': city, 'state': state, 'stateSlug': stateSlug};
}

class SellerRef {
  const SellerRef({required this.name, required this.slug, this.verified = false});
  final String name;
  final String slug;
  final bool verified;
  factory SellerRef.fromJson(Object? v) {
    final j = asJson(v);
    return SellerRef(name: str(j['name']), slug: str(j['slug']), verified: boolOf(j['verified']));
  }
  Json toJson() => {'name': name, 'slug': slug, 'verified': verified};
}

/// Card-level product as returned by listing endpoints.
class ProductSummary {
  const ProductSummary({
    required this.id,
    required this.title,
    required this.slug,
    required this.image,
    this.priceMinor,
    this.mrpMinor,
    this.inStock = true,
    this.priceUnit = 'Piece',
    this.moq = 1,
    this.moqUnit = 'Piece',
    this.location = const Location(),
    this.category,
    this.seller,
  });

  final String id;
  final String title;
  final String slug;
  final MediaImage image;
  final int? priceMinor;
  /// List price (MRP); shown struck through next to the selling price with the % off.
  final int? mrpMinor;
  final bool inStock;
  final String priceUnit;
  final int moq;
  final String moqUnit;
  final Location location;
  final NamedRef? category;
  final SellerRef? seller;

  /// Whole-number discount vs MRP, or null when there is none.
  int? get discountPercent {
    final p = priceMinor, m = mrpMinor;
    if (p == null || m == null || m <= p || m == 0) return null;
    return ((m - p) * 100 / m).round();
  }

  factory ProductSummary.fromJson(Json j) => ProductSummary(
        id: idOf(j),
        title: str(j['title']),
        slug: str(j['slug']),
        image: MediaImage.fromJson(j['image'] ?? (j['images'] is List && (j['images'] as List).isNotEmpty ? (j['images'] as List).first : null)),
        priceMinor: intOrNull(j['priceMinor']),
        mrpMinor: intOrNull(j['mrpMinor']),
        inStock: j['inStock'] != false,
        priceUnit: str(j['priceUnit'], 'Piece'),
        moq: intOf(j['moq'], 1),
        moqUnit: str(j['moqUnit'], 'Piece'),
        location: Location.fromJson(j['location']),
        category: j['category'] == null ? null : NamedRef.fromJson(j['category']),
        seller: j['seller'] == null ? null : SellerRef.fromJson(j['seller']),
      );

  Json toJson() => {
        'id': id,
        'title': title,
        'slug': slug,
        'image': image.toJson(),
        'priceMinor': priceMinor,
        'priceUnit': priceUnit,
        'moq': moq,
        'moqUnit': moqUnit,
        'location': location.toJson(),
        'category': category?.toJson(),
        'seller': seller?.toJson(),
      };
}

class Spec {
  const Spec(this.label, this.value);
  final String label;
  final String value;
}

class Brand {
  const Brand({required this.name, required this.slug, this.accent});
  final String name;
  final String slug;
  final String? accent;
  factory Brand.fromJson(Object? v) {
    final j = asJson(v);
    return Brand(name: str(j['name']), slug: str(j['slug']), accent: strOrNull(j['accent']));
  }
}

class SupplierSummary {
  const SupplierSummary({
    required this.id,
    required this.name,
    required this.slug,
    this.businessType = '',
    this.city = '',
    this.state = '',
    this.verified = false,
    this.yearEstablished,
    this.responseRate,
    this.about = '',
    this.categories = const [],
    this.productCount = 0,
    this.employeeRange,
    this.brands = const [],
    this.memberSince,
    this.storefront,
  });

  final String id;
  final String name;
  final String slug;
  final String businessType;
  final String city;
  final String state;
  final bool verified;
  final int? yearEstablished;
  final int? responseRate;
  final String about;
  final List<NamedRef> categories;
  final int productCount;
  final String? employeeRange;
  final List<Brand> brands;
  final DateTime? memberSince;
  final Storefront? storefront;

  String get location => [city, state].where((s) => s.isNotEmpty).join(', ');

  factory SupplierSummary.fromJson(Json j) => SupplierSummary(
        id: idOf(j),
        name: str(j['name']),
        slug: str(j['slug']),
        businessType: str(j['businessType']),
        city: str(j['city']),
        state: str(j['state']),
        verified: boolOf(j['verified']),
        yearEstablished: intOrNull(j['yearEstablished']),
        responseRate: intOrNull(j['responseRate']),
        about: str(j['about']),
        categories: asJsonList(j['categories']).map(NamedRef.fromJson).toList(),
        productCount: intOf(j['productCount']),
        employeeRange: strOrNull(j['employeeRange']),
        brands: asJsonList(j['brands']).map(Brand.fromJson).toList(),
        memberSince: dateOf(j['memberSince']),
        storefront: j['storefront'] is Map ? Storefront.fromJson(asJson(j['storefront'])) : null,
      );
}

/// Vendor storefront (IndiaMART-style supplier page): only what the vendor chose to show.
/// Direct contacts (phone / WhatsApp / email) are present only for subscribed vendors.
class Storefront {
  const Storefront({this.subscriber = false, this.membership = 'none', this.display = const {}, this.vendorCategories = const [], this.offerings = const [], this.origin, this.phone, this.whatsapp, this.email, this.website, this.address, this.mapLink, this.gstin, this.factory, this.serviceArea, this.serviceStates = const [], this.team = const [], this.gallery = const [], this.videos = const []});
  final bool subscriber;
  final String membership;
  final Map<String, bool> display;
  final List<String> vendorCategories;
  final List<String> offerings;
  final String? origin;
  final String? phone;
  final String? whatsapp;
  final String? email;
  final String? website;
  final String? address;
  final String? mapLink;
  final String? gstin;
  final String? factory;
  final String? serviceArea;
  final List<String> serviceStates;
  final List<({String role, String name, String mobile, String email})> team;
  final List<String> gallery;
  final List<({String url, String id})> videos;

  bool shows(String key) => display[key] != false;

  factory Storefront.fromJson(Json j) {
    final addr = asJson(j['address']);
    final fac = asJson(j['factory']);
    final team = asJson(j['team']);
    const roles = {'md': 'Managing director', 'sales': 'Sales', 'service': 'Service'};
    return Storefront(
      subscriber: boolOf(j['subscriber']),
      membership: str(j['membership'], 'none'),
      display: asJson(j['display']).map((k, v) => MapEntry(k, v == true)),
      vendorCategories: asJsonList(j['vendorCategories']).map((c) => str(c['label'])).toList(),
      offerings: strList(j['offerings']),
      origin: strOrNull(j['origin']),
      phone: strOrNull(j['phone']),
      whatsapp: strOrNull(j['whatsapp']),
      email: strOrNull(j['email']),
      website: strOrNull(j['website']),
      address: addr.isEmpty ? null : [addr['line'], addr['city'], addr['state']].where((x) => x != null && '$x'.isNotEmpty).join(', '),
      mapLink: strOrNull(addr['mapLink']),
      gstin: strOrNull(j['gstin']),
      factory: fac.isEmpty ? null : [fac['address'], fac['city'], fac['state'], if (fac['capacity'] != null) 'capacity ${fac['capacity']}/month'].where((x) => x != null && '$x'.isNotEmpty).join(', '),
      serviceArea: [str(j['serviceArea']), strList(j['serviceStates']).join(', ')].where((x) => x.isNotEmpty).join(' · ').isEmpty ? null : [str(j['serviceArea']), strList(j['serviceStates']).join(', ')].where((x) => x.isNotEmpty).join(' · '),
      serviceStates: strList(j['serviceStates']),
      team: [for (final e in roles.entries) if (team[e.key] is Map) (role: e.value, name: str(asJson(team[e.key])['name']), mobile: str(asJson(team[e.key])['mobile']), email: str(asJson(team[e.key])['email']))],
      gallery: strList(j['gallery']),
      videos: asJsonList(j['videos']).map((v) => (url: str(v['url']), id: str(v['id']))).where((v) => v.id.isNotEmpty).toList(),
    );
  }
}

class ProductDetail {
  const ProductDetail({
    required this.summary,
    this.shortDescription = '',
    this.description = '',
    this.specifications = const [],
    this.images = const [],
    this.tags = const [],
    this.subcategory,
    this.brand,
    this.supplier,
    this.related = const [],
    this.buyOptions = const [],
    this.listing = const {},
    this.stockQty,
  });

  /// Price options buyers can put in the cart (empty = price on request).
  final List<Json> buyOptions;
  /// Seller-entered models with front / rear specs, colours and price list.
  final Json listing;
  /// Units in stock; null = not tracked.
  final int? stockQty;
  final ProductSummary summary;
  final String shortDescription;
  final String description;
  final List<Spec> specifications;
  final List<MediaImage> images;
  final List<String> tags;
  final NamedRef? subcategory;
  final Brand? brand;
  final SupplierSummary? supplier;
  final List<ProductSummary> related;

  factory ProductDetail.fromJson(Object? data) {
    final d = asJson(data);
    final p = asJson(d['product']);
    final supplierJson = asJson(d['seller']);
    final images = asJsonList(p['images']).map(MediaImage.fromJson).toList();
    final summary = ProductSummary.fromJson({
      ...p,
      'image': images.isNotEmpty ? images.first.toJson() : null,
      'seller': supplierJson.isEmpty ? null : {...supplierJson, 'name': supplierJson['name']},
    });
    return ProductDetail(
      summary: summary,
      shortDescription: str(p['shortDescription']),
      description: str(p['description']),
      specifications: asJsonList(p['specifications']).map((s) => Spec(str(s['label']), str(s['value']))).toList(),
      images: images,
      tags: strList(p['tags']),
      subcategory: p['subcategory'] == null ? null : NamedRef.fromJson(p['subcategory']),
      brand: p['brand'] == null ? null : Brand.fromJson(p['brand']),
      supplier: supplierJson.isEmpty ? null : SupplierSummary.fromJson(supplierJson),
      related: asJsonList(d['related']).map(ProductSummary.fromJson).toList(),
      buyOptions: asJsonList(p['buyOptions']),
      listing: asJson(p['listing']),
      stockQty: intOrNull(p['stockQty']),
    );
  }
}

class Category {
  const Category({required this.id, required this.name, required this.slug, this.image, this.icon, this.description = '', this.productCount = 0, this.children = const []});
  final String id;
  final String name;
  final String slug;
  final String? image;
  final String? icon;
  final String description;
  final int productCount;
  final List<Category> children;

  factory Category.fromJson(Json j) => Category(
        id: idOf(j),
        name: str(j['name']),
        slug: str(j['slug']),
        image: strOrNull(j['image']),
        icon: strOrNull(j['icon']),
        description: str(j['description']),
        productCount: intOf(j['productCount']),
        children: asJsonList(j['children']).map(Category.fromJson).toList(),
      );
}

class CategoryDetail {
  const CategoryDetail({required this.category, this.parent, this.children = const []});
  final Category category;
  final Category? parent;
  final List<Category> children;
  factory CategoryDetail.fromJson(Object? v) {
    final j = asJson(v);
    return CategoryDetail(
      category: Category.fromJson(asJson(j['category'])),
      parent: j['parent'] == null ? null : Category.fromJson(asJson(j['parent'])),
      children: asJsonList(j['children']).map(Category.fromJson).toList(),
    );
  }
}

class Region {
  const Region({required this.id, required this.name, required this.slug, this.image, this.tagline = '', this.productCount = 0, this.supplierCount});
  final String id;
  final String name;
  final String slug;
  final String? image;
  final String tagline;
  final int productCount;
  final int? supplierCount;
  factory Region.fromJson(Json j) => Region(
        id: idOf(j),
        name: str(j['name']),
        slug: str(j['slug']),
        image: strOrNull(j['image']),
        tagline: str(j['tagline']),
        productCount: intOf(j['productCount']),
        supplierCount: intOrNull(j['supplierCount']),
      );
}

class Banner {
  const Banner({required this.placement, required this.title, this.eyebrow = '', this.subtitle = '', this.ctaLabel = '', this.ctaHref = '', this.image, this.imageAlt = '', this.theme = 'navy', this.metrics = const [], this.poster = false});
  final String placement;
  final String eyebrow;
  final String title;
  final String subtitle;
  final String ctaLabel;
  final String ctaHref;
  final String? image;
  final String imageAlt;
  final String theme;
  final List<({String value, String label})> metrics;
  /// Admin "Full poster": the image is a finished poster with its own text.
  final bool poster;

  factory Banner.fromJson(Json j) => Banner(
        placement: str(j['placement']),
        eyebrow: str(j['eyebrow']),
        title: str(j['title']),
        subtitle: str(j['subtitle']),
        ctaLabel: str(j['ctaLabel']),
        ctaHref: str(j['ctaHref']),
        image: strOrNull(j['image']),
        imageAlt: str(j['imageAlt']),
        theme: str(j['theme'], 'navy'),
        metrics: asJsonList(j['metrics']).map((m) => (value: str(m['value']), label: str(m['label']))).toList(),
        poster: j['poster'] == true,
      );
}

class IconText {
  const IconText({required this.icon, required this.title, this.text = ''});
  final String icon;
  final String title;
  final String text;
  factory IconText.fromJson(Json j) => IconText(icon: str(j['icon']), title: str(j['title'] ?? j['text']), text: str(j['title'] == null ? '' : j['text']));
}

class ShowcaseSection {
  const ShowcaseSection({required this.title, this.subtitle = '', this.categories = const []});
  final String title;
  final String subtitle;
  final List<Category> categories;
}

/// Homepage catalogue section: one top-level category with its sub-categories as picture cards.
class CategorySection {
  const CategorySection({required this.name, required this.slug, this.description = '', this.cards = const []});
  final String name;
  final String slug;
  final String description;
  final List<SectionCard> cards;
  factory CategorySection.fromJson(Json j) => CategorySection(
        name: str(j['name']),
        slug: str(j['slug']),
        description: str(j['description']),
        cards: asJsonList(j['cards']).map(SectionCard.fromJson).toList(),
      );
}

class SectionCard {
  const SectionCard({required this.name, required this.slug, required this.href, this.image, this.productCount = 0, this.items = const []});
  final String name;
  final String slug;
  final String href;
  final String? image;
  final int productCount;
  final List<({String title, String slug})> items;
  factory SectionCard.fromJson(Json j) => SectionCard(
        name: str(j['name']),
        slug: str(j['slug']),
        href: str(j['href']),
        image: strOrNull(j['image']),
        productCount: intOf(j['productCount']),
        items: asJsonList(j['items']).map((p) => (title: str(p['title']), slug: str(p['slug']))).toList(),
      );
}

class HomeData {
  const HomeData({
    this.categorySections = const [],
    required this.introTitle,
    required this.introSubtitle,
    required this.banners,
    required this.categories,
    required this.regions,
    required this.trust,
    required this.steps,
    required this.stepsTitle,
    required this.showcase,
    required this.rfqTitleLines,
    required this.rfqBenefits,
  });

  final String introTitle;
  final String introSubtitle;
  final List<Banner> banners;
  final List<Category> categories;
  final List<Region> regions;
  final List<IconText> trust;
  final List<IconText> steps;
  final String stepsTitle;
  final List<ShowcaseSection> showcase;
  final List<CategorySection> categorySections;
  final List<String> rfqTitleLines;
  final List<IconText> rfqBenefits;

  static const _bannerOrder = ['hero-center', 'hero-left-top', 'hero-right-top', 'hero-left-bottom', 'hero-right-bottom'];

  factory HomeData.fromJson(Object? v) {
    final d = asJson(v);
    final home = asJson(d['home']);
    final bannerMap = asJson(d['banners']);
    final banners = <Banner>[
      for (final key in _bannerOrder)
        if (bannerMap[key] is Map) Banner.fromJson(asJson(bannerMap[key])),
      for (final e in bannerMap.entries)
        if (!_bannerOrder.contains(e.key) && e.value is Map) Banner.fromJson(asJson(e.value)),
    ];
    final steps = asJson(home['steps']);
    final rfq = asJson(home['rfq']);
    final intro = asJson(home['intro']);
    return HomeData(
      introTitle: str(intro['title']),
      introSubtitle: str(intro['subtitle']),
      banners: banners,
      categories: asJsonList(d['categories']).map(Category.fromJson).toList(),
      regions: asJsonList(d['regions']).map(Region.fromJson).toList(),
      trust: asJsonList(home['trust']).map(IconText.fromJson).toList(),
      steps: asJsonList(steps['items']).map(IconText.fromJson).toList(),
      stepsTitle: str(steps['title'], 'Source In 4 Simple Steps'),
      showcase: asJsonList(d['showcase'])
          .map((s) => ShowcaseSection(title: str(s['title']), subtitle: str(s['subtitle']), categories: asJsonList(s['categories']).map(Category.fromJson).toList()))
          .toList(),
      categorySections: asJsonList(d['categorySections']).map(CategorySection.fromJson).toList(),
      rfqTitleLines: strList(rfq['titleLines']),
      rfqBenefits: asJsonList(rfq['benefits']).map(IconText.fromJson).toList(),
    );
  }
}

class Plan {
  const Plan({required this.name, required this.slug, this.id = '', this.tagline = '', this.priceMinor = 0, this.taxPercent = 0, this.durationDays = 365, this.trialDays = 0, this.leadQuota, this.listingLimit, this.features = const [], this.highlighted = false, this.isProvisional = false});
  final String id;
  final String name;
  final String slug;
  final String tagline;
  final int priceMinor;
  final int taxPercent;
  final int durationDays;
  final int trialDays;
  final String? leadQuota;
  final int? listingLimit;
  final List<String> features;
  final bool highlighted;
  final bool isProvisional;

  factory Plan.fromJson(Json j) {
    final q = asJson(j['leadQuota']);
    return Plan(
      id: idOf(j),
      name: str(j['name']),
      slug: str(j['slug']),
      tagline: str(j['tagline']),
      priceMinor: intOf(j['priceMinor']),
      taxPercent: intOf(j['taxPercent']),
      durationDays: intOf(j['durationDays'], 365),
      trialDays: intOf(j['trialDays']),
      leadQuota: '${intOf(q['quantity']) + intOf(j['freeLeads'])} leads / ${str(q['period'], 'term')}',
      listingLimit: intOrNull(j['listingLimit']),
      features: strList(j['displayFeatures'] ?? j['features']),
      highlighted: boolOf(j['highlighted']),
      isProvisional: boolOf(j['isProvisional']),
    );
  }
}

class Faq {
  const Faq({required this.question, required this.answer, this.group = ''});
  final String question;
  final String answer;
  final String group;
  factory Faq.fromJson(Json j) => Faq(question: str(j['question']), answer: str(j['answer']), group: str(j['group']));
}

class CmsPage {
  const CmsPage({required this.title, this.summary = '', this.sections = const []});
  final String title;
  final String summary;
  final List<({String heading, String body})> sections;
  factory CmsPage.fromJson(Object? v) {
    final j = asJson(v);
    return CmsPage(
      title: str(j['title']),
      summary: str(j['summary']),
      sections: asJsonList(j['sections']).map((s) => (heading: str(s['heading']), body: str(s['body']))).toList(),
    );
  }
}
