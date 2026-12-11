import 'dart:async';
import 'dart:io' show Platform;
import 'dart:ui' show Color;

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

/// Background FCM entry point. Notification messages are shown by the OS; nothing else to do here.
@pragma('vm:entry-point')
Future<void> firebaseBackgroundHandler(RemoteMessage message) async {
  try {
    await Firebase.initializeApp();
  } catch (_) {}
}

const _channel = AndroidNotificationChannel(
  'zorinmart_updates',
  'ZorinMart updates',
  description: 'Enquiries, leads, approvals and booking updates',
  importance: Importance.high,
);

/// Firebase Cloud Messaging wrapper. Disabled gracefully when the app was built without
/// `google-services.json` (Firebase not configured) or on unsupported platforms.
class PushService {
  PushService._();
  static final instance = PushService._();

  bool _enabled = false;
  bool get enabled => _enabled;
  final _local = FlutterLocalNotificationsPlugin();

  /// Called with an in-app route (e.g. `/seller/enquiries`) when the user taps a notification.
  void Function(String link)? onOpenLink;
  /// Called for every message received while the app is open (refresh badges/lists).
  VoidCallback? onMessage;
  /// Called with the current FCM token whenever it is obtained or refreshed.
  Future<void> Function(String token)? onToken;

  String? _token;
  String? get token => _token;

  Future<void> init() async {
    if (kIsWeb || !(Platform.isAndroid || Platform.isIOS)) return;
    try {
      await Firebase.initializeApp();
    } catch (e) {
      debugPrint('Push disabled: Firebase is not configured ($e)');
      return;
    }
    _enabled = true;
    FirebaseMessaging.onBackgroundMessage(firebaseBackgroundHandler);

    await _local.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('ic_notification'),
        iOS: DarwinInitializationSettings(requestAlertPermission: false, requestBadgePermission: false, requestSoundPermission: false),
      ),
      onDidReceiveNotificationResponse: (r) {
        final link = r.payload;
        if (link != null && link.isNotEmpty) onOpenLink?.call(link);
      },
    );
    await _local.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.createNotificationChannel(_channel);

    final messaging = FirebaseMessaging.instance;
    await messaging.setForegroundNotificationPresentationOptions(alert: true, badge: true, sound: true);

    FirebaseMessaging.onMessage.listen((m) {
      onMessage?.call();
      final n = m.notification;
      // iOS shows foreground notifications itself (presentation options above); Android needs a local one.
      if (n != null && Platform.isAndroid) {
        _local.show(
          id: m.hashCode,
          title: n.title,
          body: n.body,
          notificationDetails: NotificationDetails(
            android: AndroidNotificationDetails(_channel.id, _channel.name, channelDescription: _channel.description, importance: Importance.high, priority: Priority.high, icon: 'ic_notification', color: const Color(0xFF088A2E)),
          ),
          payload: m.data['link'] as String?,
        );
      }
    });
    FirebaseMessaging.onMessageOpenedApp.listen(_openFromMessage);
    final initial = await messaging.getInitialMessage();
    if (initial != null) {
      // Wait for the first frame/router before navigating.
      Future.delayed(const Duration(milliseconds: 600), () => _openFromMessage(initial));
    }

    // Classic registration tokens: what firebase-admin `sendEachForMulticast` on the API targets.
    // ignore: deprecated_member_use
    messaging.onTokenRefresh.listen((t) {
      _token = t;
      onToken?.call(t);
    });
  }

  void _openFromMessage(RemoteMessage m) {
    final link = m.data['link'] as String?;
    if (link != null && link.isNotEmpty) onOpenLink?.call(link);
  }

  /// Asks for notification permission (Android 13+ / iOS) and returns the FCM token if granted.
  Future<String?> requestPermissionAndToken() async {
    if (!_enabled) return null;
    try {
      final settings = await FirebaseMessaging.instance.requestPermission(alert: true, badge: true, sound: true);
      if (settings.authorizationStatus == AuthorizationStatus.denied) return null;
      // ignore: deprecated_member_use
      _token = await FirebaseMessaging.instance.getToken();
      if (_token != null) await onToken?.call(_token!);
      return _token;
    } catch (e) {
      debugPrint('FCM token unavailable: $e');
      return null;
    }
  }

  String get platform => Platform.isIOS ? 'ios' : 'android';
}

