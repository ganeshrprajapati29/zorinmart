import 'dart:async';

import 'package:dio/dio.dart';

import '../config/env.dart';
import '../storage/secure_store.dart';
import 'api_exception.dart';

/// A page of results with the API's pagination meta.
class Paged<T> {
  const Paged({required this.items, required this.page, required this.totalPages, required this.total});
  final List<T> items;
  final int page;
  final int totalPages;
  final int total;
  bool get hasNextPage => page < totalPages;
}

/// Session tokens: the access token lives only in memory, the refresh token in the
/// platform keystore/keychain. The server rotates the refresh token on every use.
class SessionTokens {
  SessionTokens(this._store);
  final SecureStore _store;
  String? accessToken;

  Future<String?> readRefresh() => _store.read(SecureStore.refreshKey);
  Future<void> save({required String access, String? refresh}) async {
    accessToken = access;
    if (refresh != null) await _store.write(SecureStore.refreshKey, refresh);
  }

  Future<void> clear() async {
    accessToken = null;
    await _store.delete(SecureStore.refreshKey);
  }
}

typedef SessionListener = void Function(Map<String, dynamic>? user);

class ApiClient {
  ApiClient(this.tokens, {Dio? dio})
      : dio = dio ??
            Dio(BaseOptions(
              baseUrl: Env.apiBaseUrl,
              connectTimeout: const Duration(seconds: 15),
              receiveTimeout: const Duration(seconds: 25),
              // Tells the API to return the refresh token in the body (native secure storage) instead of a cookie.
              headers: {'X-Client-Platform': 'mobile', 'Accept': 'application/json'},
            )) {
    this.dio.interceptors.add(InterceptorsWrapper(onRequest: _attachToken, onError: _refreshOn401));
  }

  final Dio dio;
  final SessionTokens tokens;

  /// Called when a refresh succeeds (new user payload) or the session ends (null).
  SessionListener? onSessionChanged;
  Future<bool>? _refreshing;

  void _attachToken(RequestOptions options, RequestInterceptorHandler handler) {
    final token = tokens.accessToken;
    if (token != null && !options.path.startsWith('/auth/refresh')) options.headers['Authorization'] = 'Bearer $token';
    handler.next(options);
  }

  Future<void> _refreshOn401(DioException err, ErrorInterceptorHandler handler) async {
    final req = err.requestOptions;
    final isAuthCall = req.path.startsWith('/auth/') && req.path != '/auth/me';
    if (err.response?.statusCode != 401 || isAuthCall || req.extra['retried'] == true || tokens.accessToken == null) {
      return handler.next(err);
    }
    final refreshed = await refreshSession();
    if (!refreshed) return handler.next(err);
    try {
      req.extra['retried'] = true;
      req.headers['Authorization'] = 'Bearer ${tokens.accessToken}';
      handler.resolve(await dio.fetch(req));
    } on DioException catch (e) {
      handler.next(e);
    }
  }

  /// Single-flight refresh shared by concurrent 401s. Returns false when the session is gone.
  Future<bool> refreshSession() {
    return _refreshing ??= _doRefresh().whenComplete(() => _refreshing = null);
  }

  Future<bool> _doRefresh() async {
    final refresh = await tokens.readRefresh();
    if (refresh == null) return false;
    try {
      final res = await dio.post('/auth/refresh', data: {'refreshToken': refresh});
      final data = res.data is Map ? (res.data as Map)['data'] : null;
      if (data is! Map || data['accessToken'] == null) {
        await tokens.clear();
        onSessionChanged?.call(null);
        return false;
      }
      await tokens.save(access: data['accessToken'] as String, refresh: data['refreshToken'] as String?);
      onSessionChanged?.call(Map<String, dynamic>.from(data['user'] as Map));
      return true;
    } on DioException catch (e) {
      // Only a definitive rejection ends the session; network errors keep the stored token for later.
      if (e.response?.statusCode == 401) {
        await tokens.clear();
        onSessionChanged?.call(null);
      }
      return false;
    }
  }

  // ---------------- Envelope helpers ----------------

  Future<T> get<T>(String path, {Map<String, dynamic>? query, T Function(dynamic data)? parse}) =>
      _send(() => dio.get(path, queryParameters: _clean(query)), parse);

  Future<T> post<T>(String path, {Object? body, T Function(dynamic data)? parse}) => _send(() => dio.post(path, data: body), parse);

  Future<T> patch<T>(String path, {Object? body, T Function(dynamic data)? parse}) => _send(() => dio.patch(path, data: body), parse);

  Future<T> delete<T>(String path, {T Function(dynamic data)? parse}) => _send(() => dio.delete(path), parse);

  Future<Paged<T>> getPage<T>(String path, {Map<String, dynamic>? query, required T Function(Map<String, dynamic>) item}) async {
    try {
      final res = await dio.get(path, queryParameters: _clean(query));
      final body = res.data as Map;
      final list = (body['data'] as List? ?? const []).whereType<Map>().map((m) => item(Map<String, dynamic>.from(m))).toList();
      final meta = (body['meta'] as Map?) ?? const {};
      return Paged(
        items: list,
        page: (meta['page'] as num?)?.toInt() ?? 1,
        totalPages: (meta['totalPages'] as num?)?.toInt() ?? 1,
        total: (meta['total'] as num?)?.toInt() ?? list.length,
      );
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<T> _send<T>(Future<Response<dynamic>> Function() call, T Function(dynamic data)? parse) async {
    try {
      final res = await call();
      final data = res.data is Map ? (res.data as Map)['data'] : res.data;
      return parse != null ? parse(data) : data as T;
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  static Map<String, dynamic>? _clean(Map<String, dynamic>? q) {
    if (q == null) return null;
    return {
      for (final e in q.entries)
        if (e.value != null && '${e.value}'.isNotEmpty && e.value != false) e.key: e.value,
    };
  }
}
