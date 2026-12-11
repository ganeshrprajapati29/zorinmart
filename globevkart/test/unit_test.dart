import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zorinmart/core/network/api_exception.dart';
import 'package:zorinmart/core/utils/format.dart';
import 'package:zorinmart/core/utils/validators.dart';
import 'package:zorinmart/data/models/account.dart';
import 'package:zorinmart/data/models/catalog.dart';
import 'package:zorinmart/data/repositories/catalog_repository.dart';

Map<String, dynamic> fixture(String name) => jsonDecode(File('test/fixtures/$name.json').readAsStringSync()) as Map<String, dynamic>;

void main() {
  group('format', () {
    test('formats paise as Indian rupees', () {
      expect(formatInr(6800000), '₹68,000');
      expect(formatInr(1234567800), '₹1,23,45,678');
      expect(formatInr(12345), '₹123.45');
      expect(formatInr(null), 'Price on request');
    });
    test('compact Indian numbers', () {
      expect(compactIndian(950), '950');
      expect(compactIndian(1500), '1.5K');
      expect(compactIndian(250000), '2.5L');
      expect(compactIndian(32000000), '3.2Cr');
    });
    test('masks phone numbers', () => expect(maskPhone('9876543210'), '98•••••210'));
    test('relative time', () {
      final now = DateTime(2026, 10, 19, 12);
      expect(timeAgo(now.subtract(const Duration(minutes: 5)), now: now), '5m ago');
      expect(timeAgo(now.subtract(const Duration(hours: 3)), now: now), '3h ago');
    });
  });

  group('validators mirror the API rules', () {
    test('phone', () {
      expect(Validators.phone('9876543210'), isNull);
      expect(Validators.phone('5876543210'), isNotNull);
      expect(Validators.phone('98765'), isNotNull);
    });
    test('password needs 8+ chars, a letter and a number', () {
      expect(Validators.password('secret12'), isNull);
      expect(Validators.password('short1'), isNotNull);
      expect(Validators.password('12345678'), isNotNull);
      expect(Validators.password('abcdefgh'), isNotNull);
    });
    test('GSTIN is optional but must be valid when present', () {
      expect(Validators.gstin(''), isNull);
      expect(Validators.gstin('22AAAAA0000A1Z5'), isNull);
      expect(Validators.gstin('22AAAAA0000A1X5'), isNotNull);
    });
    test('login identifier accepts email or mobile', () {
      expect(Validators.identifier('a@b.in'), isNull);
      expect(Validators.identifier('9876543210'), isNull);
      expect(Validators.identifier('hello'), isNotNull);
    });
    test('otp', () {
      expect(Validators.otp('123456'), isNull);
      expect(Validators.otp('12345'), isNotNull);
    });
  });

  group('models parse real API payloads', () {
    test('home', () {
      final home = HomeData.fromJson(fixture('home')['data']);
      expect(home.categories, isNotEmpty);
      expect(home.banners.first.placement, 'hero-center');
      expect(home.steps.length, 4);
      expect(home.showcase.first.categories, isNotEmpty);
      expect(home.rfqBenefits.first.title, isNotEmpty);
    });
    test('product list + detail', () {
      final list = (fixture('products')['data'] as List).map((j) => ProductSummary.fromJson(j as Map<String, dynamic>)).toList();
      expect(list.first.priceMinor, greaterThan(0));
      expect(list.first.seller?.slug, isNotEmpty);
      final d = ProductDetail.fromJson(fixture('product')['data']);
      expect(d.summary.title, isNotEmpty);
      expect(d.specifications, isNotEmpty);
      expect(d.supplier?.name, isNotEmpty);
      expect(d.related, isNotEmpty);
    });
    test('saved product survives a JSON round trip', () {
      final p = ProductSummary.fromJson((fixture('products')['data'] as List).first as Map<String, dynamic>);
      final back = ProductSummary.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
      expect(back.id, p.id);
      expect(back.priceMinor, p.priceMinor);
      expect(back.seller?.name, p.seller?.name);
    });
    test('auth session reads the demo OTP and body refresh token', () {
      final s = AuthSession.fromJson({
        'user': {'id': 'u1', 'name': 'A', 'roles': ['buyer', 'seller']},
        'accessToken': 'at',
        'refreshToken': 'rt',
        'otp': {'devCode': '123456'},
      });
      expect(s.user.isSeller, isTrue);
      expect(s.refreshToken, 'rt');
      expect(s.devOtp, '123456');
    });
    test('enquiry with populated product and seller', () {
      final e = Enquiry.fromJson({
        '_id': 'e1',
        'productId': {'title': 'Battery', 'slug': 'battery', 'images': [{'url': '/x.svg'}]},
        'sellerId': {'publicName': 'Amperon', 'slug': 'amperon'},
        'contact': {'name': 'Ravi', 'phone': '9876543210'},
        'message': 'Need 50 units',
        'status': 'new',
      });
      expect(e.productImage, '/x.svg');
      expect(e.sellerName, 'Amperon');
      expect(e.copyWith(status: 'read').status, 'read');
    });
  });

  group('product query', () {
    test('omits defaults and counts filters', () {
      const q = ProductQuery(category: 'ev-batteries', verified: true, minPrice: 1000);
      final m = q.toQuery(2, 20);
      expect(m['sort'], isNull);
      expect(m['verified'], 'true');
      expect(m['page'], 2);
      expect(q.activeFilterCount, 2);
      expect(q.clearFilters().activeFilterCount, 0);
      expect(q.clearFilters().category, 'ev-batteries');
    });
    test('value equality restarts lists only when the query changes', () {
      expect(const ProductQuery(q: 'a'), const ProductQuery(q: 'a'));
      expect(const ProductQuery(q: 'a') == const ProductQuery(q: 'b'), isFalse);
      expect(const ProductQuery(q: 'a').copyWith(sort: 'newest').sort, 'newest');
      expect(const ProductQuery(sub: 'x').copyWith(sub: null).sub, isNull);
    });
  });

  group('ApiException', () {
    DioException err(int status, Object? body) => DioException(
          requestOptions: RequestOptions(path: '/x'),
          response: Response(requestOptions: RequestOptions(path: '/x'), statusCode: status, data: body),
          type: DioExceptionType.badResponse,
        );

    test('reads the error envelope and field details', () {
      final e = ApiException.fromDio(err(400, {
        'success': false,
        'error': {'code': 'BAD_REQUEST', 'message': 'Validation failed', 'details': [{'path': 'phone', 'message': 'Bad phone'}], 'requestId': 'r1'},
      }));
      expect(e.code, 'BAD_REQUEST');
      expect(e.fieldError('phone'), 'Bad phone');
      expect(e.requestId, 'r1');
    });
    test('maps network failures to offline', () {
      final e = ApiException.fromDio(DioException(requestOptions: RequestOptions(path: '/x'), type: DioExceptionType.connectionError));
      expect(e.isOffline, isTrue);
    });
    test('falls back for rate limits and server errors', () {
      expect(ApiException.fromDio(err(429, 'Too many')).code, 'RATE_LIMITED');
      expect(ApiException.fromDio(err(502, '<html>')).code, 'SERVER');
    });
  });
}
