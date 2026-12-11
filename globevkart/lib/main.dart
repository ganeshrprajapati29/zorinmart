import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_native_splash/flutter_native_splash.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:package_info_plus/package_info_plus.dart';

import 'app/app_gate.dart';
import 'app/router.dart';
import 'core/config/remote_config.dart';
import 'core/push/push_service.dart';
import 'core/storage/prefs.dart';
import 'core/theme/app_theme.dart';
import 'data/providers.dart';
import 'features/auth/auth_controller.dart';
import 'features/notifications/notification_providers.dart';

Future<void> main() async {
  final binding = WidgetsFlutterBinding.ensureInitialized();
  // Keep the static native splash until preferences and the saved session are restored.
  if (!kIsWeb) FlutterNativeSplash.preserve(widgetsBinding: binding);
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(statusBarColor: Colors.transparent));

  final prefs = await Prefs.load();
  final info = await PackageInfo.fromPlatform();
  final container = ProviderContainer(overrides: [prefsProvider.overrideWithValue(prefs), appVersionProvider.overrideWithValue(info.version)]);
  // Maintenance / forced-update rules from the admin; the cached copy is used when offline.
  final configLoaded = container.read(remoteConfigProvider.notifier).refresh().timeout(const Duration(seconds: 3), onTimeout: () {});
  // Never hold the splash for long on a slow network; guests can browse immediately.
  await container.read(authProvider.notifier).bootstrap().timeout(const Duration(seconds: 4), onTimeout: () {});
  await configLoaded;
  await _initPush(container, prefs);
  if (!kIsWeb) FlutterNativeSplash.remove();

  runApp(UncontrolledProviderScope(container: container, child: const ZorinMartApp()));
  // Ask for notification permission once the user is past onboarding (first launch asks after it).
  if (prefs.onboardingDone) unawaited(PushService.instance.requestPermissionAndToken());
}

/// Wires Firebase push to the API: the device token follows the signed-in user (or guest),
/// taps open the linked screen, and incoming messages refresh the unread badge.
Future<void> _initPush(ProviderContainer container, Prefs prefs) async {
  final push = PushService.instance;
  await push.init();
  if (!push.enabled) return;
  Future<void> register(String token) async {
    try {
      await container.read(engagementRepoProvider).registerDevice(token, push.platform);
    } catch (_) {
      // Retried on the next token refresh or sign-in.
    }
  }
  push.onToken = register;
  push.onMessage = () => container.invalidate(unreadCountProvider);
  push.onOpenLink = (link) => container.read(routerProvider).push(appRouteFor(link));
  container.listen<AuthState>(authProvider, (prev, next) {
    if (prev?.status != next.status && push.token != null) register(push.token!);
  });
}

class ZorinMartApp extends ConsumerWidget {
  const ZorinMartApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(publicDataRefresherProvider);
    return MaterialApp.router(
      title: 'ZorinMart',
      debugShowCheckedModeBanner: false,
      theme: buildAppTheme(),
      themeMode: ThemeMode.light,
      routerConfig: ref.watch(routerProvider),
      builder: (context, child) {
        // Respect the user's font scale but cap it so dense B2B layouts stay usable.
        final mq = MediaQuery.of(context);
        return MediaQuery(data: mq.copyWith(textScaler: mq.textScaler.clamp(minScaleFactor: 0.9, maxScaleFactor: 1.35)), child: AppGate(child: child!));
      },
    );
  }
}
