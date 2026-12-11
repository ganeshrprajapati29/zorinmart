import 'package:flutter_test/flutter_test.dart';
import 'package:zorinmart/core/config/remote_config.dart';

void main() {
  test('compareVersions orders numerically and ignores build numbers', () {
    expect(compareVersions('1.10.0', '1.9.2'), 1);
    expect(compareVersions('1.0.0', '1.0.1'), -1);
    expect(compareVersions('1.0.1+2', '1.0.1'), 0);
    expect(compareVersions('2', '1.9.9'), 1);
  });

  test('MobileConfig parses maintenance, announcement and flags', () {
    final c = MobileConfig.fromJson({
      'android': {'minVersion': '1.0.1', 'latestVersion': '1.2.0', 'storeUrl': 'https://play.google.com/x'},
      'maintenance': {'enabled': true, 'message': 'Back soon'},
      'announcement': {'enabled': false, 'text': 'Hidden'},
      'featureFlags': {'truckBooking': false},
    });
    expect(c.release.minVersion, '1.0.1');
    expect(c.maintenance, isTrue);
    expect(c.maintenanceMessage, 'Back soon');
    expect(c.announcement, isEmpty);
    expect(c.feature('truckBooking'), isFalse);
    expect(c.feature('evLoans'), isTrue);
  });

  test('routes map to their feature flags', () {
    const off = MobileConfig(flags: {'truckBooking': false, 'sellerProductUpload': false});
    expect(routeEnabled(off, '/logistics/book'), isFalse);
    expect(routeEnabled(off, '/seller/products/new'), isFalse);
    expect(routeEnabled(off, '/seller/products'), isTrue);
    expect(routeEnabled(off, '/loans/apply'), isTrue);
  });
}
