import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../models/engagement.dart';
import '../models/json.dart';

class EngagementRepository {
  EngagementRepository(this._api);
  final ApiClient _api;

  // ---------------- Loans & logistics ----------------

  Future<void> loanEnquiry({
    required String name,
    required String phone,
    String? email,
    required String purpose,
    int? amount,
    String? businessName,
    required String city,
    required String state,
    String? pincode,
    String? message,
  }) =>
      _api.post('/loans/enquiries', body: {
        'name': name,
        'phone': phone,
        'email': email ?? '',
        'purpose': purpose,
        'amount': ?amount,
        'businessName': businessName ?? '',
        'city': city,
        'state': state,
        'pincode': ?pincode,
        'message': message ?? '',
      });

  Future<void> transportRequest({
    required String name,
    required String phone,
    String? email,
    required String pickupCity,
    required String pickupState,
    required String dropCity,
    required String dropState,
    String? pickupPincode,
    String? dropPincode,
    required String loadType,
    required String quantity,
    DateTime? preferredDate,
    String? message,
  }) =>
      _api.post('/logistics/requests', body: {
        'name': name,
        'phone': phone,
        'email': email ?? '',
        'pickupCity': pickupCity,
        'pickupState': pickupState,
        'dropCity': dropCity,
        'dropState': dropState,
        'pickupPincode': ?pickupPincode,
        'dropPincode': ?dropPincode,
        'loadType': loadType,
        'quantity': quantity,
        if (preferredDate != null) 'preferredDate': preferredDate.toIso8601String().substring(0, 10),
        'message': message ?? '',
      });

  Future<Paged<LoanEnquiry>> myLoans({int page = 1}) => _api.getPage('/loans/my-enquiries', query: {'page': page}, item: LoanEnquiry.fromJson);
  Future<Paged<TransportRequest>> myTransport({int page = 1}) => _api.getPage('/logistics/my-requests', query: {'page': page}, item: TransportRequest.fromJson);

  // ---------------- Notifications & devices ----------------

  Future<Paged<AppNotification>> notifications({int page = 1}) => _api.getPage('/notifications', query: {'page': page}, item: AppNotification.fromJson);
  Future<int> unreadCount() => _api.get('/notifications/unread-count', parse: (d) => intOf(asJson(d)['unread']));
  Future<void> markRead(String id) => _api.patch('/notifications/$id/read');
  Future<void> markAllRead() => _api.post('/notifications/read-all');
  Future<void> registerDevice(String token, String platform) => _api.post('/devices/push-token', body: {'token': token, 'platform': platform});
  Future<void> unregisterDevice(String token) async {
    try {
      await _api.dio.delete('/devices/push-token', data: {'token': token});
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  // ---------------- Uploads & seller products ----------------

  /// Uploads local image files; returns their server URLs (`/uploads/...webp`).
  Future<List<String>> uploadImages(List<String> paths) async {
    try {
      final form = FormData();
      for (final p in paths) {
        form.files.add(MapEntry('images', await MultipartFile.fromFile(p, filename: p.split(RegExp(r'[\\/]')).last)));
      }
      final res = await _api.dio.post('/uploads/images', data: form, options: Options(sendTimeout: const Duration(minutes: 2), receiveTimeout: const Duration(minutes: 2)));
      return strList(asJson((res.data as Map)['data'])['urls']);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<Paged<SellerProduct>> sellerProducts({int page = 1, String? status}) =>
      _api.getPage('/seller/products', query: {'page': page, 'status': status}, item: SellerProduct.fromJson);

  Future<SellerProduct> sellerProduct(String id) => _api.get('/seller/products/$id', parse: (d) => SellerProduct.fromJson(asJson(d)));

  Future<SellerProduct> saveSellerProduct(String? id, Json body) => id == null
      ? _api.post('/seller/products', body: body, parse: (d) => SellerProduct.fromJson(asJson(d)))
      : _api.patch('/seller/products/$id', body: body, parse: (d) => SellerProduct.fromJson(asJson(d)));

  Future<void> deleteSellerProduct(String id) async {
    try {
      await _api.dio.delete('/seller/products/$id');
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  // ---------------- Account ----------------

  Future<void> deleteAccount() async {
    try {
      await _api.dio.delete('/account', data: {'confirm': 'DELETE'});
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }
}
