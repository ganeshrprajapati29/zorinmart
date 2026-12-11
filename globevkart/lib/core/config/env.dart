/// Build-time configuration. Override with `--dart-define`, e.g.
/// `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5050/api/v1`.
/// No secrets belong here — everything in an app bundle is public.
abstract final class Env {
  static const apiBaseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: 'https://zorinmart.in/api/v1');

  /// Public website: product images, deep-link and share URLs.
  static const siteUrl = String.fromEnvironment('SITE_URL', defaultValue: 'https://zorinmart.in');

  static const appName = 'ZorinMart';

  /// Resolves server-relative media paths (`/images/...`) against the website.
  static String mediaUrl(String? path) {
    if (path == null || path.isEmpty) return '';
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return '$siteUrl${path.startsWith('/') ? '' : '/'}$path';
  }
}
