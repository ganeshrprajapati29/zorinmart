import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zorinmart/core/network/api_client.dart';
import 'package:zorinmart/core/network/api_exception.dart';
import 'package:zorinmart/core/storage/secure_store.dart';

class MemoryStore extends SecureStore {
  final Map<String, String> data = {};
  @override
  Future<String?> read(String key) async => data[key];
  @override
  Future<void> write(String key, String value) async => data[key] = value;
  @override
  Future<void> delete(String key) async => data.remove(key);
}

/// Scripted backend: `/auth/me` needs the newest access token; `/auth/refresh` rotates tokens.
class FakeServer implements HttpClientAdapter {
  int refreshCalls = 0;
  String validAccess = 'access-2';
  String validRefresh = 'refresh-1';
  bool rejectRefresh = false;
  final List<String> seenHeaders = [];

  ResponseBody _json(int status, Object body) =>
      ResponseBody.fromString(jsonEncode(body), status, headers: {Headers.contentTypeHeader: ['application/json']});

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    seenHeaders.add('${o.headers['X-Client-Platform']}');
    if (o.path == '/auth/refresh') {
      refreshCalls++;
      await Future<void>.delayed(const Duration(milliseconds: 20));
      final sent = (o.data as Map)['refreshToken'];
      if (rejectRefresh || sent != validRefresh) return _json(401, {'success': false, 'error': {'code': 'UNAUTHORIZED', 'message': 'Session revoked'}});
      validRefresh = 'refresh-$refreshCalls-next';
      return _json(200, {
        'success': true,
        'data': {'accessToken': validAccess, 'refreshToken': validRefresh, 'user': {'id': 'u1', 'name': 'Asha', 'roles': ['buyer']}},
      });
    }
    if (o.headers['Authorization'] != 'Bearer $validAccess') {
      return _json(401, {'success': false, 'error': {'code': 'UNAUTHORIZED', 'message': 'Token expired'}});
    }
    return _json(200, {'success': true, 'data': {'ok': o.path}});
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  late MemoryStore store;
  late SessionTokens tokens;
  late FakeServer server;
  late ApiClient api;
  Map<String, dynamic>? lastSession;
  var sessionEvents = 0;

  setUp(() {
    store = MemoryStore()..data[SecureStore.refreshKey] = 'refresh-1';
    tokens = SessionTokens(store)..accessToken = 'access-1-expired';
    server = FakeServer();
    api = ApiClient(tokens, dio: Dio(BaseOptions(baseUrl: 'https://api.test/api/v1', headers: {'X-Client-Platform': 'mobile'}))..httpClientAdapter = server);
    sessionEvents = 0;
    api.onSessionChanged = (u) {
      sessionEvents++;
      lastSession = u;
    };
  });

  test('refreshes once for concurrent 401s, rotates the stored token and retries', () async {
    final results = await Future.wait([
      api.get<Map>('/buyer/dashboard', parse: (d) => d as Map),
      api.get<Map>('/buyer/enquiries', parse: (d) => d as Map),
      api.get<Map>('/auth/me', parse: (d) => d as Map),
    ]);
    expect(results.map((r) => r['ok']), ['/buyer/dashboard', '/buyer/enquiries', '/auth/me']);
    expect(server.refreshCalls, 1);
    expect(tokens.accessToken, 'access-2');
    expect(store.data[SecureStore.refreshKey], 'refresh-1-next');
    expect(lastSession?['name'], 'Asha');
    expect(server.seenHeaders.toSet(), {'mobile'});
  });

  test('a rejected refresh clears the session and surfaces the 401', () async {
    server.rejectRefresh = true;
    await expectLater(api.get('/buyer/dashboard'), throwsA(isA<ApiException>().having((e) => e.status, 'status', 401)));
    expect(store.data.containsKey(SecureStore.refreshKey), isFalse);
    expect(tokens.accessToken, isNull);
    expect(sessionEvents, 1);
    expect(lastSession, isNull);
  });

  test('guests without a refresh token are not refreshed', () async {
    store.data.clear();
    tokens.accessToken = null;
    await expectLater(api.get('/buyer/dashboard'), throwsA(isA<ApiException>()));
    expect(server.refreshCalls, 0);
  });

  test('restores a session at launch from the stored refresh token', () async {
    tokens.accessToken = null;
    expect(await api.refreshSession(), isTrue);
    expect(tokens.accessToken, 'access-2');
    expect(sessionEvents, 1);
  });
}
