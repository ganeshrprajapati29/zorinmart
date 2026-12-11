import 'json.dart';

/// Fallback labels (current defaults + keys used by older enquiries). The live lists come from
/// GET /form-options (admin-editable) through formOptionsProvider.
const kLoanPurposes = {
  'business-loan': 'Business Loan',
  'personal-loan': 'Personal Loan',
  'od-limit': 'OD Limit',
  'ev-2-wheeler-loan': 'EV 2-Wheeler Loan Support',
  'e-rickshaw-l5': 'E-Rickshaw & L5',
  'dealership': 'Dealership / showroom finance',
  'fleet': 'Fleet purchase',
  'customer-finance': 'Retail customer finance',
  'manufacturing': 'Manufacturing expansion',
  'working-capital': 'Working capital',
  'other': 'Other',
};

const kLoadTypes = {
  'scooters': 'Electric scooters',
  'e-rickshaws': 'E-rickshaws',
  'l5-cargo': 'L5 cargo vehicles',
  'ckd-container': 'CKD container',
  'batteries-parts': 'Batteries / spare parts',
  'other': 'Other',
};

class FormOption {
  const FormOption(this.key, this.label, [this.link]);
  final String key;
  final String label;
  final String? link;
}

class FormOptions {
  const FormOptions(this.loanPurposes, this.loadTypes);
  final List<FormOption> loanPurposes;
  final List<FormOption> loadTypes;

  static final fallback = FormOptions(
    [for (final k in ['business-loan', 'personal-loan', 'od-limit', 'ev-2-wheeler-loan', 'e-rickshaw-l5', 'other']) FormOption(k, kLoanPurposes[k]!)],
    [for (final e in kLoadTypes.entries) FormOption(e.key, e.value)],
  );

  factory FormOptions.fromJson(Json j) {
    List<FormOption> list(Object? v) => (v is List ? v : const [])
        .whereType<Map>()
        .map((m) => FormOption(str(m['key']), str(m['label']), (m['link'] as String?)?.isNotEmpty == true ? m['link'] as String : null))
        .where((o) => o.key.isNotEmpty && o.label.isNotEmpty)
        .toList();
    final loans = list(j['loanPurposes']);
    final loads = list(j['loadTypes']);
    return FormOptions(loans.isEmpty ? fallback.loanPurposes : loans, loads.isEmpty ? fallback.loadTypes : loads);
  }

  String loanLabel(String key) => loanPurposes.where((o) => o.key == key).firstOrNull?.label ?? kLoanPurposes[key] ?? key;
  String loadLabel(String key) => loadTypes.where((o) => o.key == key).firstOrNull?.label ?? kLoadTypes[key] ?? key;
}

const kLoanStatus = {'submitted': 'Submitted', 'contacted': 'Contacted', 'referred': 'Referred to lender', 'closed': 'Closed'};
const kTransportStatus = {'requested': 'Requested', 'quoted': 'Quote shared', 'confirmed': 'Confirmed', 'in_transit': 'In transit', 'delivered': 'Delivered', 'cancelled': 'Cancelled'};

class LoanEnquiry {
  const LoanEnquiry({required this.id, required this.purpose, this.amountMinor, this.city = '', this.state = '', this.status = 'submitted', this.adminNote, this.createdAt});
  final String id;
  final String purpose;
  final int? amountMinor;
  final String city;
  final String state;
  final String status;
  final String? adminNote;
  final DateTime? createdAt;
  factory LoanEnquiry.fromJson(Json j) => LoanEnquiry(
        id: idOf(j),
        purpose: str(j['purpose']),
        amountMinor: intOrNull(j['amountMinor']),
        city: str(j['city']),
        state: str(j['state']),
        status: str(j['status'], 'submitted'),
        adminNote: strOrNull(j['adminNote']),
        createdAt: dateOf(j['createdAt']),
      );
}

class TransportRequest {
  const TransportRequest({required this.id, required this.pickupCity, required this.dropCity, required this.loadType, this.quantity = '', this.preferredDate, this.status = 'requested', this.quoteMinor, this.adminNote, this.createdAt});
  final String id;
  final String pickupCity;
  final String dropCity;
  final String loadType;
  final String quantity;
  final DateTime? preferredDate;
  final String status;
  final int? quoteMinor;
  final String? adminNote;
  final DateTime? createdAt;
  factory TransportRequest.fromJson(Json j) => TransportRequest(
        id: idOf(j),
        pickupCity: str(asJson(j['pickup'])['city']),
        dropCity: str(asJson(j['drop'])['city']),
        loadType: str(j['loadType']),
        quantity: str(j['quantity']),
        preferredDate: dateOf(j['preferredDate']),
        status: str(j['status'], 'requested'),
        quoteMinor: intOrNull(j['quoteMinor']),
        adminNote: strOrNull(j['adminNote']),
        createdAt: dateOf(j['createdAt']),
      );
}

class AppNotification {
  const AppNotification({required this.id, required this.title, this.body = '', this.type = 'general', this.link, this.read = false, this.createdAt});
  final String id;
  final String title;
  final String body;
  final String type;
  final String? link;
  final bool read;
  final DateTime? createdAt;
  factory AppNotification.fromJson(Json j) => AppNotification(
        id: idOf(j),
        title: str(j['title']),
        body: str(j['body']),
        type: str(j['type'], 'general'),
        link: strOrNull(j['link']),
        read: j['readAt'] != null,
        createdAt: dateOf(j['createdAt']),
      );
}

/// Seller's own product (owner view with moderation status).
class SellerProduct {
  const SellerProduct({
    required this.id,
    required this.title,
    required this.slug,
    required this.status,
    this.moderationNote,
    this.images = const [],
    this.priceMinor,
    this.priceUnit = 'Piece',
    this.moq = 1,
    this.moqUnit = 'Piece',
    this.shortDescription = '',
    this.description = '',
    this.specifications = const [],
    this.tags = const [],
    this.categoryId,
    this.subcategoryId,
    this.childCategoryId,
    this.brandId,
    this.productType = '',
    this.variants = const [],
    this.categoryName,
    this.updatedAt,
    this.listingDetails = const {},
  });

  final String id;
  final String title;
  final String slug;
  final String status;
  final String? moderationNote;
  final List<String> images;
  final int? priceMinor;
  final String priceUnit;
  final int moq;
  final String moqUnit;
  final String shortDescription;
  final String description;
  final List<({String label, String value})> specifications;
  final List<String> tags;
  final String? categoryId;
  final String? subcategoryId;
  final String? childCategoryId;
  final String? brandId;
  final String productType;
  final List<Json> variants;
  final String? categoryName;
  final DateTime? updatedAt;
  final Json listingDetails;

  factory SellerProduct.fromJson(Json j) => SellerProduct(
        id: idOf(j),
        title: str(j['title']),
        slug: str(j['slug']),
        status: str(j['status'], 'submitted'),
        moderationNote: strOrNull(j['moderationNote']),
        images: asJsonList(j['images']).map((i) => str(i['url'])).where((u) => u.isNotEmpty).toList(),
        priceMinor: intOrNull(j['priceMinor']),
        priceUnit: str(j['priceUnit'], 'Piece'),
        moq: intOf(j['moq'], 1),
        moqUnit: str(j['moqUnit'], 'Piece'),
        shortDescription: str(j['shortDescription']),
        description: str(j['description']),
        specifications: asJsonList(j['specifications']).map((s) => (label: str(s['label']), value: str(s['value']))).toList(),
        tags: strList(j['tags']),
        categoryId: strOrNull(j['categoryId']),
        subcategoryId: strOrNull(j['subcategoryId']),
        childCategoryId: strOrNull(j['childCategoryId']),
        brandId: strOrNull(j['brandId']),
        productType: str(j['productType']),
        variants: asJsonList(j['variants']),
        categoryName: strOrNull(asJson(j['category'])['name']),
        updatedAt: dateOf(j['updatedAt']),
        listingDetails: asJson(j['listingDetails']),
      );
}
