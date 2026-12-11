import 'json.dart';

class SellerSummary {
  const SellerSummary({required this.id, required this.slug, required this.publicName, this.verificationStatus = 'unsubmitted'});
  final String id;
  final String slug;
  final String publicName;
  final String verificationStatus;
  factory SellerSummary.fromJson(Json j) =>
      SellerSummary(id: idOf(j), slug: str(j['slug']), publicName: str(j['publicName']), verificationStatus: str(j['verificationStatus'], 'unsubmitted'));
}

class AppUser {
  const AppUser({
    required this.id,
    required this.name,
    this.email,
    this.phone,
    this.roles = const ['buyer'],
    this.status = 'active',
    this.phoneVerified = false,
    this.emailVerified = false,
    this.seller,
  });

  final String id;
  final String name;
  final String? email;
  final String? phone;
  final List<String> roles;
  final String status;
  final bool phoneVerified;
  final bool emailVerified;
  final SellerSummary? seller;

  bool get isSeller => roles.contains('seller');
  bool get isBuyer => roles.contains('buyer');
  bool get isAdmin => roles.contains('admin');

  factory AppUser.fromJson(Json j) => AppUser(
        id: idOf(j),
        name: str(j['name']),
        email: strOrNull(j['email']),
        phone: strOrNull(j['phone']),
        roles: strList(j['roles']).isEmpty ? const ['buyer'] : strList(j['roles']),
        status: str(j['status'], 'active'),
        phoneVerified: boolOf(j['phoneVerified']),
        emailVerified: boolOf(j['emailVerified']),
        seller: j['seller'] is Map ? SellerSummary.fromJson(asJson(j['seller'])) : null,
      );
}

/// Result of register/login/OTP verify.
class AuthSession {
  const AuthSession({required this.user, required this.accessToken, this.refreshToken, this.devOtp});
  final AppUser user;
  final String accessToken;
  final String? refreshToken;
  /// Only present on demo/development servers without an SMS provider.
  final String? devOtp;

  factory AuthSession.fromJson(Object? v) {
    final j = asJson(v);
    return AuthSession(
      user: AppUser.fromJson(asJson(j['user'])),
      accessToken: str(j['accessToken']),
      refreshToken: strOrNull(j['refreshToken']),
      devOtp: strOrNull(asJson(j['otp'])['devCode']),
    );
  }
}

class Requirement {
  const Requirement({
    required this.id,
    required this.title,
    this.categoryName,
    this.quantity = 1,
    this.unit = 'Piece',
    this.state = '',
    this.city = '',
    this.message = '',
    this.status = 'open',
    this.moderationStatus = 'pending',
    this.createdAt,
  });

  final String id;
  final String title;
  final String? categoryName;
  final int quantity;
  final String unit;
  final String state;
  final String city;
  final String message;
  final String status;
  final String moderationStatus;
  final DateTime? createdAt;

  bool get canClose => status == 'open' || status == 'quoted';

  factory Requirement.fromJson(Json j) => Requirement(
        id: idOf(j),
        title: str(j['title']),
        categoryName: j['categoryId'] is Map ? str((j['categoryId'] as Map)['name']) : null,
        quantity: intOf(j['quantity'], 1),
        unit: str(j['unit'], 'Piece'),
        state: str(j['state']),
        city: str(j['city']),
        message: str(j['message']),
        status: str(j['status'], 'open'),
        moderationStatus: str(j['moderationStatus'], 'pending'),
        createdAt: dateOf(j['createdAt']),
      );
}

class Enquiry {
  const Enquiry({
    required this.id,
    this.productTitle,
    this.productSlug,
    this.productImage,
    this.sellerName,
    this.sellerSlug,
    this.contactName = '',
    this.contactPhone,
    this.contactEmail,
    this.quantity,
    this.message = '',
    this.status = 'new',
    this.createdAt,
  });

  final String id;
  final String? productTitle;
  final String? productSlug;
  final String? productImage;
  final String? sellerName;
  final String? sellerSlug;
  final String contactName;
  final String? contactPhone;
  final String? contactEmail;
  final int? quantity;
  final String message;
  final String status;
  final DateTime? createdAt;

  factory Enquiry.fromJson(Json j) {
    final product = asJson(j['productId']);
    final seller = asJson(j['sellerId']);
    final contact = asJson(j['contact']);
    final images = asJsonList(product['images']);
    return Enquiry(
      id: idOf(j),
      productTitle: strOrNull(product['title']),
      productSlug: strOrNull(product['slug']),
      productImage: images.isEmpty ? null : strOrNull(images.first['url']),
      sellerName: strOrNull(seller['publicName']),
      sellerSlug: strOrNull(seller['slug']),
      contactName: str(contact['name']),
      contactPhone: strOrNull(contact['phone']),
      contactEmail: strOrNull(contact['email']),
      quantity: intOrNull(j['quantity']),
      message: str(j['message']),
      status: str(j['status'], 'new'),
      createdAt: dateOf(j['createdAt']),
    );
  }

  Enquiry copyWith({String? status}) => Enquiry(
        id: id,
        productTitle: productTitle,
        productSlug: productSlug,
        productImage: productImage,
        sellerName: sellerName,
        sellerSlug: sellerSlug,
        contactName: contactName,
        contactPhone: contactPhone,
        contactEmail: contactEmail,
        quantity: quantity,
        message: message,
        status: status ?? this.status,
        createdAt: createdAt,
      );
}

class BuyerDashboard {
  const BuyerDashboard({required this.requirements, required this.openRequirements, required this.enquiries, required this.quotations, required this.recentRequirements, required this.recentEnquiries, required this.phoneVerified});
  final int requirements;
  final int openRequirements;
  final int enquiries;
  final int quotations;
  final List<Requirement> recentRequirements;
  final List<Enquiry> recentEnquiries;
  final bool phoneVerified;

  factory BuyerDashboard.fromJson(Object? v) {
    final j = asJson(v);
    final s = asJson(j['stats']);
    return BuyerDashboard(
      requirements: intOf(s['requirements']),
      openRequirements: intOf(s['openRequirements']),
      enquiries: intOf(s['enquiries']),
      quotations: intOf(s['quotations']),
      recentRequirements: asJsonList(j['recentRequirements']).map(Requirement.fromJson).toList(),
      recentEnquiries: asJsonList(j['recentEnquiries']).map(Enquiry.fromJson).toList(),
      phoneVerified: boolOf(j['phoneVerified']),
    );
  }
}

class SellerDashboard {
  const SellerDashboard({this.onboardingRequired = false, this.profile, this.products = 0, this.published = 0, this.enquiries = 0, this.newEnquiries = 0, this.views = 0, this.recentEnquiries = const []});
  final bool onboardingRequired;
  final SellerSummary? profile;
  final int products;
  final int published;
  final int enquiries;
  final int newEnquiries;
  final int views;
  final List<Enquiry> recentEnquiries;

  factory SellerDashboard.fromJson(Object? v) {
    final j = asJson(v);
    if (j['onboardingRequired'] == true) return const SellerDashboard(onboardingRequired: true);
    final s = asJson(j['stats']);
    return SellerDashboard(
      profile: j['profile'] is Map ? SellerSummary.fromJson(asJson(j['profile'])) : null,
      products: intOf(s['products']),
      published: intOf(s['published']),
      enquiries: intOf(s['enquiries']),
      newEnquiries: intOf(s['newEnquiries']),
      views: intOf(s['views']),
      recentEnquiries: asJsonList(j['recentEnquiries']).map(Enquiry.fromJson).toList(),
    );
  }
}

class SellerProfile {
  const SellerProfile({required this.id, required this.publicName, required this.legalName, required this.slug, this.businessType = '', this.city = '', this.state = '', this.gstin, this.yearEstablished, this.about = '', this.categories = const [], this.verificationStatus = 'unsubmitted'});
  final String id;
  final String publicName;
  final String legalName;
  final String slug;
  final String businessType;
  final String city;
  final String state;
  final String? gstin;
  final int? yearEstablished;
  final String about;
  final List<String> categories;
  final String verificationStatus;

  factory SellerProfile.fromJson(Object? v) {
    final j = asJson(v);
    return SellerProfile(
      id: idOf(j),
      publicName: str(j['publicName']),
      legalName: str(j['legalName']),
      slug: str(j['slug']),
      businessType: str(j['businessType']),
      city: str(j['city']),
      state: str(j['state']),
      gstin: strOrNull(j['gstinMasked']),
      yearEstablished: intOrNull(j['yearEstablished']),
      about: str(j['about']),
      categories: asJsonList(j['categoryIds']).map((c) => str(c['name'])).toList(),
      verificationStatus: str(j['verificationStatus'], 'unsubmitted'),
    );
  }
}
