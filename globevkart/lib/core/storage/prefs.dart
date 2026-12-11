import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Non-sensitive device preferences (never tokens or personal data beyond the device user's own choices).
class Prefs {
  Prefs(this._p);
  final SharedPreferences _p;

  static Future<Prefs> load() async => Prefs(await SharedPreferences.getInstance());

  bool get onboardingDone => _p.getBool('onboarding_done') ?? false;
  Future<void> setOnboardingDone() => _p.setBool('onboarding_done', true);

  /// buyer | seller | logistics | provider — chosen during onboarding, used for role-aware CTAs.
  String? get preferredRole => _p.getString('preferred_role');
  Future<void> setPreferredRole(String role) => _p.setString('preferred_role', role);

  List<String> get recentSearches => _p.getStringList('recent_searches') ?? const [];
  Future<void> addRecentSearch(String q) {
    final list = [q, ...recentSearches.where((s) => s.toLowerCase() != q.toLowerCase())].take(8).toList();
    return _p.setStringList('recent_searches', list);
  }

  Future<void> clearRecentSearches() => _p.remove('recent_searches');

  /// Saved products are kept on this device until the server endpoint ships (see API_GAP_REPORT.md).
  List<Map<String, dynamic>> get savedProducts {
    final raw = _p.getString('saved_products');
    if (raw == null) return const [];
    try {
      return (jsonDecode(raw) as List).whereType<Map>().map((m) => Map<String, dynamic>.from(m)).toList();
    } catch (_) {
      return const [];
    }
  }

  Future<void> setSavedProducts(List<Map<String, dynamic>> items) => _p.setString('saved_products', jsonEncode(items));

  /// Last remote app config from the server, so offline launches keep the latest rules.
  String? get mobileConfig => _p.getString('mobile_config');
  Future<void> setMobileConfig(String json) => _p.setString('mobile_config', json);
}
