import '../../core/network/api_client.dart';
import '../models/account.dart';
import '../models/json.dart';

class AuthRepository {
  AuthRepository(this._api);
  final ApiClient _api;

  Future<AuthSession> register({required String name, required String email, required String phone, required String password, required String role}) =>
      _api.post('/auth/register', body: {'name': name, 'email': email, 'phone': phone, 'password': password, 'role': role}, parse: AuthSession.fromJson);

  Future<AuthSession> login(String identifier, String password) =>
      _api.post('/auth/login', body: {'identifier': identifier, 'password': password}, parse: AuthSession.fromJson);

  /// Returns the demo code when the server runs without an SMS provider.
  Future<String?> sendOtp(String phone, {String purpose = 'login'}) =>
      _api.post('/auth/otp/send', body: {'phone': phone, 'purpose': purpose}, parse: (d) => strOrNull(asJson(d)['devCode']));

  Future<AuthSession> verifyOtp(String phone, String code, {String purpose = 'login'}) =>
      _api.post('/auth/otp/verify', body: {'phone': phone, 'code': code, 'purpose': purpose}, parse: AuthSession.fromJson);

  Future<AppUser> me() => _api.get('/auth/me', parse: (d) => AppUser.fromJson(asJson(d)));

  Future<void> logout(String? refreshToken) => _api.post('/auth/logout', body: {'refreshToken': refreshToken});

  Future<void> forgotPassword(String email) => _api.post('/auth/forgot-password', body: {'email': email});
}

class BuyerRepository {
  BuyerRepository(this._api);
  final ApiClient _api;

  Future<BuyerDashboard> dashboard() => _api.get('/buyer/dashboard', parse: BuyerDashboard.fromJson);

  Future<Paged<Requirement>> requirements({int page = 1, String? status}) =>
      _api.getPage('/buyer/requirements', query: {'page': page, 'status': status}, item: Requirement.fromJson);

  Future<Requirement> closeRequirement(String id) => _api.patch('/buyer/requirements/$id/close', parse: (d) => Requirement.fromJson(asJson(d)));

  Future<Paged<Enquiry>> enquiries({int page = 1}) => _api.getPage('/buyer/enquiries', query: {'page': page}, item: Enquiry.fromJson);
}

class SellerRepository {
  SellerRepository(this._api);
  final ApiClient _api;

  Future<SellerDashboard> dashboard() => _api.get('/seller/dashboard', parse: SellerDashboard.fromJson);

  Future<SellerProfile?> profile() => _api.get('/seller/profile', parse: (d) => d == null ? null : SellerProfile.fromJson(d));

  Future<void> onboard({
    required String legalName,
    required String publicName,
    required String businessType,
    required String city,
    required String state,
    String? gstin,
    int? yearEstablished,
    String? about,
    required List<String> categoryIds,
  }) =>
      _api.post('/seller/onboarding', body: {
        'legalName': legalName,
        'publicName': publicName,
        'businessType': businessType,
        'city': city,
        'state': state,
        'gstin': gstin ?? '',
        'yearEstablished': ?yearEstablished,
        if (about != null && about.isNotEmpty) 'about': about,
        'categoryIds': categoryIds,
      });

  Future<Paged<Enquiry>> enquiries({int page = 1, String? status}) =>
      _api.getPage('/seller/enquiries', query: {'page': page, 'status': status}, item: Enquiry.fromJson);

  Future<Enquiry> updateEnquiry(String id, String status) =>
      _api.patch('/seller/enquiries/$id', body: {'status': status}, parse: (d) => Enquiry.fromJson(asJson(d)));
}
