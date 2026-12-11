import 'package:intl/intl.dart';

final _inr = NumberFormat.decimalPattern('en_IN');

/// Prices are integer paise on the server (`priceMinor`). Shows whole rupees when exact.
String formatInr(int? minor) {
  if (minor == null) return 'Price on request';
  final rupees = minor / 100;
  if (minor % 100 == 0) return '₹${_inr.format(rupees.round())}';
  return '₹${NumberFormat('#,##,##0.00', 'en_IN').format(rupees)}';
}

/// Compact Indian notation for metrics: 1.2K, 3.4L, 2.1Cr.
String compactIndian(num n) {
  if (n >= 10000000) return '${_trim(n / 10000000)}Cr';
  if (n >= 100000) return '${_trim(n / 100000)}L';
  if (n >= 1000) return '${_trim(n / 1000)}K';
  return '$n';
}

String _trim(num v) => v.toStringAsFixed(v >= 10 ? 0 : 1).replaceAll(RegExp(r'\.0$'), '');

String formatDate(DateTime? d) => d == null ? '' : DateFormat('d MMM yyyy').format(d.toLocal());

String timeAgo(DateTime? d, {DateTime? now}) {
  if (d == null) return '';
  final diff = (now ?? DateTime.now()).difference(d);
  if (diff.inMinutes < 1) return 'just now';
  if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
  if (diff.inHours < 24) return '${diff.inHours}h ago';
  if (diff.inDays < 7) return '${diff.inDays}d ago';
  return formatDate(d);
}

String plural(int n, String one, [String? many]) => '$n ${n == 1 ? one : (many ?? '${one}s')}';

String initials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  return (parts.first[0] + (parts.length > 1 ? parts.last[0] : '')).toUpperCase();
}

/// Masks a phone number for display: 98•••••210.
String maskPhone(String? phone) {
  if (phone == null || phone.length < 6) return phone ?? '';
  return '${phone.substring(0, 2)}${'•' * (phone.length - 5)}${phone.substring(phone.length - 3)}';
}
