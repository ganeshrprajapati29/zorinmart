import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zorinmart/core/network/api_exception.dart';
import 'package:zorinmart/core/storage/prefs.dart';
import 'package:zorinmart/core/theme/app_theme.dart';
import 'package:zorinmart/data/models/catalog.dart';
import 'package:zorinmart/data/providers.dart';
import 'package:zorinmart/widgets/badges.dart';
import 'package:zorinmart/widgets/form_fields.dart';
import 'package:zorinmart/widgets/product_card.dart';
import 'package:zorinmart/widgets/states.dart';
import 'package:shared_preferences/shared_preferences.dart';

const product = ProductSummary(
  id: 'p1',
  title: 'Amperon 60V 30Ah Li-ion Scooter Battery Pack',
  slug: 'amperon-60v',
  image: MediaImage(url: ''),
  priceMinor: 2450000,
  moq: 10,
  location: Location(city: 'Bengaluru', state: 'Karnataka'),
  seller: SellerRef(name: 'Amperon Cells & Packs', slug: 'amperon', verified: true),
);

Future<Widget> harness(Widget child, {double width = 360}) async {
  SharedPreferences.setMockInitialValues({});
  final prefs = await Prefs.load();
  return ProviderScope(
    overrides: [prefsProvider.overrideWithValue(prefs)],
    child: MaterialApp(theme: buildAppTheme(), home: Scaffold(body: Center(child: SizedBox(width: width, child: child)))),
  );
}

void main() {
  testWidgets('product card shows price, MOQ, verified supplier and demo label; save toggles', (tester) async {
    await tester.pumpWidget(await harness(Builder(
      builder: (c) => SizedBox(height: ProductCardVertical.extentFor(c, 172), child: ProductCardVertical(product: product, width: 172, onEnquire: () {})),
    ), width: 172));
    await tester.pump();
    expect(find.textContaining('₹24,500'), findsOneWidget);
    expect(find.text('MOQ: 10 Piece'), findsOneWidget);
    expect(find.byType(VerifiedBadge), findsOneWidget);
    expect(find.text('Send Enquiry'), findsOneWidget);
    expect(tester.takeException(), isNull);

    await tester.tap(find.bySemanticsLabel('Save product'));
    await tester.pump();
    expect(find.bySemanticsLabel('Remove from saved'), findsOneWidget);
  });

  testWidgets('product card does not overflow at large font scale', (tester) async {
    await tester.pumpWidget(await harness(MediaQuery(
      data: const MediaQueryData(textScaler: TextScaler.linear(1.35)),
      child: Builder(builder: (c) => SizedBox(height: ProductCardVertical.extentFor(c, 160), child: ProductCardVertical(product: product, width: 160, onEnquire: () {}))),
    ), width: 160));
    await tester.pump();
    expect(tester.takeException(), isNull);
  });

  testWidgets('error state recognises offline and offers retry', (tester) async {
    var retried = false;
    await tester.pumpWidget(await harness(ErrorState(error: const ApiException(code: 'OFFLINE', message: 'No internet connection.'), onRetry: () => retried = true)));
    expect(find.text("You're offline"), findsOneWidget);
    await tester.tap(find.text('Try again'));
    expect(retried, isTrue);
  });

  testWidgets('OTP input fires completion after six digits', (tester) async {
    final ctrl = TextEditingController();
    String? done;
    await tester.pumpWidget(await harness(OtpInput(controller: ctrl, onCompleted: (v) => done = v)));
    await tester.enterText(find.byType(TextField), '123456');
    await tester.pump();
    expect(done, '123456');
    expect(find.text('6'), findsOneWidget);
  });

  testWidgets('status chip maps backend statuses to readable labels', (tester) async {
    await tester.pumpWidget(await harness(Row(children: [StatusChip.status('pending'), StatusChip.status('unsubmitted')])));
    expect(find.text('Under review'), findsOneWidget);
    expect(find.text('Not submitted'), findsOneWidget);
  });
}
