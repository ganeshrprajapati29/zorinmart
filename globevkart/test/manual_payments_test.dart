import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zorinmart/core/theme/app_theme.dart';
import 'package:zorinmart/data/models/json.dart';
import 'package:zorinmart/features/payments/payments_screen.dart';

Json payment(String status) => {
  '_id': 'order1', 'reference': 'GEV-P-TEST', 'status': status, 'amountMinor': 117882,
  'plan': {'name': 'Lead Plan'}, 'utr': '123456789012',
  'merchant': {'bankName': 'IDBI Bank', 'accountNumber': '1206102000025498', 'accountHolder': 'GLOBAL GROUP OF COMPANIES', 'ifsc': 'IBKL0001206', 'vpa': 'globalgroupofcompanies@idbi', 'mmid': '9259588'},
};

void main() {
  testWidgets('pending transfer shows verification state and does not offer paid leads', (tester) async {
    await tester.pumpWidget(ProviderScope(overrides: [paymentOrderProvider('order1').overrideWith((ref) async => payment('pending'))], child: MaterialApp(theme: buildAppTheme(), home: const PaymentOrderScreen(orderId: 'order1'))));
    await tester.pumpAndSettle();
    expect(find.text('Waiting for admin verification'), findsOneWidget);
    expect(find.text('Open my leads'), findsNothing);
    expect(find.textContaining('1,178.82'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('1206102000025498'), 200, scrollable: find.byType(Scrollable).first);
    expect(find.text('1206102000025498'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });
  testWidgets('approved payment offers the activated lead view', (tester) async {
    await tester.pumpWidget(ProviderScope(overrides: [paymentOrderProvider('order1').overrideWith((ref) async => payment('approved'))], child: MaterialApp(theme: buildAppTheme(), home: const PaymentOrderScreen(orderId: 'order1'))));
    await tester.pumpAndSettle();
    expect(find.text('Approved — plan activated'), findsOneWidget);
    expect(find.text('Open my leads'), findsOneWidget);
    expect(find.text('Submit for verification'), findsNothing);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
