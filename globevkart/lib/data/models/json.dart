/// Small, defensive JSON readers — the API is the contract, but the app must never crash on a missing field.
typedef Json = Map<String, dynamic>;

Json asJson(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

List<Json> asJsonList(Object? v) => v is List ? v.whereType<Map>().map((m) => Map<String, dynamic>.from(m)).toList() : const [];

String str(Object? v, [String fallback = '']) => v == null ? fallback : '$v';

String? strOrNull(Object? v) => (v == null || '$v'.isEmpty) ? null : '$v';

int intOf(Object? v, [int fallback = 0]) => v is num ? v.toInt() : int.tryParse('$v') ?? fallback;

int? intOrNull(Object? v) => v is num ? v.toInt() : int.tryParse('${v ?? ''}');

bool boolOf(Object? v) => v == true;

DateTime? dateOf(Object? v) => v == null ? null : DateTime.tryParse('$v');

List<String> strList(Object? v) => v is List ? v.map((e) => '$e').toList() : const [];

/// Mongo documents expose either `id` or `_id`.
String idOf(Json j) => str(j['id'] ?? j['_id']);
