import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/providers.dart';
import '../auth/auth_controller.dart';

/// Unread notification count for the signed-in user (0 for guests). Invalidated when a push arrives.
final unreadCountProvider = FutureProvider<int>((ref) async {
  final signedIn = ref.watch(authProvider.select((s) => s.isSignedIn));
  if (!signedIn) return 0;
  try {
    return await ref.watch(engagementRepoProvider).unreadCount();
  } catch (_) {
    return 0;
  }
});

/// Maps notification links (shared with the website) to app routes.
String appRouteFor(String link) {
  if (link == '/seller' || link == '/buyer') return '/dashboard';
  if (link.startsWith('/account/')) return '/account/requests';
  return link;
}
