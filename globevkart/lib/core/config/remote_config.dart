import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/models/json.dart';
import '../../data/providers.dart';

/// Store release rules for one platform, set from Admin → Mobile app control.
class PlatformRelease {
  const PlatformRelease({this.minVersion = '1.0.0', this.latestVersion = '1.0.0', this.storeUrl = '', this.releaseNotes = ''});
  final String minVersion;
  final String latestVersion;
  final String storeUrl;
  final String releaseNotes;

  factory PlatformRelease.fromJson(Json j) => PlatformRelease(
        minVersion: j['minVersion'] as String? ?? '1.0.0',
        latestVersion: j['latestVersion'] as String? ?? '1.0.0',
        storeUrl: j['storeUrl'] as String? ?? '',
        releaseNotes: j['releaseNotes'] as String? ?? '',
      );
}

/// Remote app configuration served by `GET /mobile/config`.
class MobileConfig {
  const MobileConfig({
    this.release = const PlatformRelease(),
    this.maintenance = false,
    this.maintenanceMessage = '',
    this.announcement = '',
    this.announcementLink = '',
    this.flags = const {},
  });

  final PlatformRelease release;
  final bool maintenance;
  final String maintenanceMessage;

  /// Empty when no announcement is switched on.
  final String announcement;
  final String announcementLink;
  final Map<String, bool> flags;

  /// Unknown or missing flags default to on, so an old config never hides features.
  bool feature(String key) => flags[key] ?? true;

  factory MobileConfig.fromJson(Json j) {
    final platform = defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android';
    final maintenance = asJson(j['maintenance']);
    final announcement = asJson(j['announcement']);
    return MobileConfig(
      release: PlatformRelease.fromJson(asJson(j[platform])),
      maintenance: maintenance['enabled'] == true,
      maintenanceMessage: maintenance['message'] as String? ?? '',
      announcement: announcement['enabled'] == true ? (announcement['text'] as String? ?? '').trim() : '',
      announcementLink: announcement['link'] as String? ?? '',
      flags: asJson(j['featureFlags']).map((k, v) => MapEntry(k, v != false)),
    );
  }
}

/// Compares dotted versions numerically ("1.10.0" > "1.9.2"). Build suffixes are ignored.
int compareVersions(String a, String b) {
  List<int> parts(String v) => v.split('+').first.split('.').map((p) => int.tryParse(p.trim()) ?? 0).toList();
  final x = parts(a), y = parts(b);
  for (var i = 0; i < 3; i++) {
    final d = (i < x.length ? x[i] : 0) - (i < y.length ? y[i] : 0);
    if (d != 0) return d.sign;
  }
  return 0;
}

/// Installed app version (e.g. "1.0.1"); overridden in main() from the platform package info.
final appVersionProvider = Provider<String>((_) => '0.0.0');

class RemoteConfigNotifier extends Notifier<MobileConfig> {
  @override
  MobileConfig build() {
    // Re-check whenever the app comes back to the foreground (maintenance or a forced update may have started).
    final lifecycle = AppLifecycleListener(onResume: refresh);
    ref.onDispose(lifecycle.dispose);
    final cached = ref.read(prefsProvider).mobileConfig;
    if (cached != null) {
      try {
        return MobileConfig.fromJson(asJson(jsonDecode(cached)));
      } catch (_) {}
    }
    return const MobileConfig();
  }

  /// Fetches the latest config. Network failures keep the cached (or default) config.
  Future<void> refresh() async {
    try {
      final data = await ref.read(apiClientProvider).get('/mobile/config', parse: asJson);
      state = MobileConfig.fromJson(data);
      await ref.read(prefsProvider).setMobileConfig(jsonEncode(data));
    } catch (_) {}
  }
}

final remoteConfigProvider = NotifierProvider<RemoteConfigNotifier, MobileConfig>(RemoteConfigNotifier.new);

/// Feature flag that guards a route, or null when the route is always available.
String? featureForPath(String path) {
  if (path.startsWith('/logistics/book')) return 'truckBooking';
  if (path.startsWith('/loans/apply')) return 'evLoans';
  if (RegExp(r'^/seller/products/[^/]+').hasMatch(path)) return 'sellerProductUpload';
  return null;
}

/// Whether the admin has left the feature behind [path] switched on.
bool routeEnabled(MobileConfig config, String path) {
  final feature = featureForPath(path);
  return feature == null || config.feature(feature);
}
