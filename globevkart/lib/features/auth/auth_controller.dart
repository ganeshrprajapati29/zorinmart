import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/models/account.dart';
import '../../data/providers.dart';

enum AuthStatus { unknown, guest, authenticated }

@immutable
class AuthState {
  const AuthState(this.status, [this.user]);
  final AuthStatus status;
  final AppUser? user;
  bool get isSignedIn => status == AuthStatus.authenticated && user != null;
}

class AuthController extends Notifier<AuthState> {
  @override
  AuthState build() {
    final api = ref.watch(apiClientProvider);
    // Token refreshes triggered anywhere (401 retry) update the signed-in user; failures sign out.
    api.onSessionChanged = (json) => state = json == null ? const AuthState(AuthStatus.guest) : AuthState(AuthStatus.authenticated, AppUser.fromJson(json));
    return const AuthState(AuthStatus.unknown);
  }

  /// Restores the session from the stored refresh token (rotated on every launch).
  Future<void> bootstrap() async {
    final ok = await ref.read(apiClientProvider).refreshSession();
    if (!ok && state.status == AuthStatus.unknown) state = const AuthState(AuthStatus.guest);
  }

  Future<void> _adopt(AuthSession s) async {
    await ref.read(sessionTokensProvider).save(access: s.accessToken, refresh: s.refreshToken);
    state = AuthState(AuthStatus.authenticated, s.user);
  }

  Future<AuthSession> register({required String name, required String email, required String phone, required String password, required String role}) async {
    final s = await ref.read(authRepoProvider).register(name: name, email: email, phone: phone, password: password, role: role);
    await _adopt(s);
    return s;
  }

  Future<void> login(String identifier, String password) async => _adopt(await ref.read(authRepoProvider).login(identifier, password));

  Future<void> verifyOtp(String phone, String code, {String purpose = 'login'}) async =>
      _adopt(await ref.read(authRepoProvider).verifyOtp(phone, code, purpose: purpose));

  Future<void> reloadUser() async {
    final user = await ref.read(authRepoProvider).me();
    state = AuthState(AuthStatus.authenticated, user);
  }

  Future<void> logout() async {
    final tokens = ref.read(sessionTokensProvider);
    try {
      await ref.read(authRepoProvider).logout(await tokens.readRefresh());
    } catch (_) {
      // Signing out locally must always succeed, even offline.
    }
    await tokens.clear();
    state = const AuthState(AuthStatus.guest);
  }
}

final authProvider = NotifierProvider<AuthController, AuthState>(AuthController.new);

/// Bridges auth changes to go_router's refreshListenable.
class AuthListenable extends ChangeNotifier {
  AuthListenable(Ref ref) {
    ref.listen<AuthState>(authProvider, (prev, next) {
      if (prev?.status != next.status || prev?.user?.id != next.user?.id || prev?.user?.roles.length != next.user?.roles.length) notifyListeners();
    });
  }
}

