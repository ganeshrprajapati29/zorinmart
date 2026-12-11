/// Client-side checks mirror the API's Zod schemas so users get instant feedback;
/// the server remains the source of truth and its field errors are shown too.
abstract final class Validators {
  static final _phone = RegExp(r'^[6-9]\d{9}$');
  static final _email = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$');
  static final _gstin = RegExp(r'^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$');

  static String? required(String? v, [String label = 'This field']) => (v == null || v.trim().isEmpty) ? '$label is required' : null;

  static String? name(String? v) {
    final t = v?.trim() ?? '';
    if (t.length < 2) return 'Enter your full name';
    if (t.length > 120) return 'Name is too long';
    return null;
  }

  static String? phone(String? v) => _phone.hasMatch(v?.trim() ?? '') ? null : 'Enter a valid 10-digit Indian mobile number';

  static String? email(String? v) => _email.hasMatch(v?.trim() ?? '') ? null : 'Enter a valid email address';

  static String? optionalEmail(String? v) => (v == null || v.trim().isEmpty) ? null : email(v);

  static String? password(String? v) {
    final t = v ?? '';
    if (t.length < 8) return 'Use at least 8 characters';
    if (!RegExp('[A-Za-z]').hasMatch(t)) return 'Add at least one letter';
    if (!RegExp(r'\d').hasMatch(t)) return 'Add at least one number';
    return null;
  }

  static String? otp(String? v) => RegExp(r'^\d{6}$').hasMatch(v?.trim() ?? '') ? null : 'Enter the 6-digit code';

  static String? gstin(String? v) {
    final t = v?.trim().toUpperCase() ?? '';
    if (t.isEmpty) return null;
    return _gstin.hasMatch(t) ? null : 'Enter a valid 15-character GSTIN';
  }

  static String? minLength(String? v, int n, String message) => (v?.trim().length ?? 0) < n ? message : null;

  static String? quantity(String? v) {
    final n = int.tryParse(v?.trim() ?? '');
    if (n == null || n < 1) return 'Enter a quantity of at least 1';
    if (n > 1000000) return 'Quantity is too large';
    return null;
  }

  static String? identifier(String? v) {
    final t = v?.trim() ?? '';
    if (t.contains('@')) return email(t);
    return phone(t) == null ? null : 'Enter your email or 10-digit mobile number';
  }
}
