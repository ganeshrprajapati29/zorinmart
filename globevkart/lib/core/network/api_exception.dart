import 'package:dio/dio.dart';

class FieldError {
  const FieldError(this.path, this.message);
  final String path;
  final String message;
}

/// Normalised failure from the API envelope `{ success:false, error:{ code, message, details, requestId } }`.
class ApiException implements Exception {
  const ApiException({required this.message, this.code = 'UNKNOWN', this.status, this.details = const [], this.requestId});

  final String message;
  final String code;
  final int? status;
  final List<FieldError> details;
  final String? requestId;

  bool get isOffline => code == 'OFFLINE';
  bool get isUnauthorized => status == 401;
  bool get isNotFound => status == 404;

  String? fieldError(String path) {
    for (final d in details) {
      if (d.path == path) return d.message;
    }
    return null;
  }

  factory ApiException.fromDio(DioException e) {
    switch (e.type) {
      case DioExceptionType.connectionError:
      case DioExceptionType.connectionTimeout:
        return const ApiException(code: 'OFFLINE', message: 'No internet connection. Check your network and try again.');
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.sendTimeout:
        return const ApiException(code: 'TIMEOUT', message: 'The server is taking too long to respond. Please try again.');
      default:
        break;
    }
    final res = e.response;
    final body = res?.data;
    if (body is Map && body['error'] is Map) {
      final err = body['error'] as Map;
      final details = (err['details'] is List ? err['details'] as List : const [])
          .whereType<Map>()
          .map((d) => FieldError('${d['path'] ?? ''}', '${d['message'] ?? ''}'))
          .toList();
      return ApiException(
        message: '${err['message'] ?? 'Something went wrong'}',
        code: '${err['code'] ?? 'ERROR'}',
        status: res?.statusCode,
        details: details,
        requestId: err['requestId']?.toString(),
      );
    }
    if (res?.statusCode == 429) return ApiException(code: 'RATE_LIMITED', status: 429, message: 'Too many attempts. Please wait a few minutes and try again.');
    if ((res?.statusCode ?? 0) >= 500) return ApiException(code: 'SERVER', status: res?.statusCode, message: 'Our server ran into a problem. Please try again shortly.');
    return ApiException(code: 'UNKNOWN', status: res?.statusCode, message: 'Something went wrong. Please try again.');
  }

  @override
  String toString() => 'ApiException($code, $status): $message';
}
