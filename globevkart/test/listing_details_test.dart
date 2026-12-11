import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zorinmart/data/models/engagement.dart';
import 'package:zorinmart/data/models/json.dart';
import 'package:zorinmart/features/seller/listing_details_editor.dart';

void main() {
  test(
    'seller product round trip retains warranty prices and custom service details',
    () {
      final details = <String, dynamic>{
        'category': 'ev-batteries',
        'items': [
          {
            'group': 'Battery prices',
            'name': 'LFP',
            'price': 18000,
            'note': '2-year warranty',
          },
        ],
        'details': {'bms': 'Smart BMS'},
      };
      final product = SellerProduct.fromJson({
        'id': 'p1',
        'title': 'LFP pack',
        'listingDetails': details,
      });
      expect(product.listingDetails, details);
      final clean = cleanListingDetails({
        ...details,
        'items': [
          {
            'name': 'LFP',
            '_editorKey': 'private-ui-key',
            'moq': '',
            'price': 18000,
          },
          {'name': '', 'price': ''},
        ],
      });
      expect(clean['items'], [
        {'name': 'LFP', 'price': 18000},
      ]);
    },
  );

  testWidgets(
    'upload editor loads server category fields and saves the selected type',
    (tester) async {
      Json value = {};
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            listingFieldsProvider.overrideWith(
              (ref) async => {
                'categories': [
                  {
                    'key': 'ev-batteries',
                    'title': 'EV Batteries',
                    'kind': 'battery',
                    'fields': [
                      [
                        'bms',
                        'BMS',
                        ['Smart BMS', 'Non-smart BMS'],
                      ],
                    ],
                  },
                ],
                'batteryRows': <dynamic>[],
                'specFields': <dynamic>[],
              },
            ),
          ],
          child: MaterialApp(
            home: Scaffold(
              body: SingleChildScrollView(
                child: StatefulBuilder(
                  builder: (context, setState) => ListingDetailsEditor(
                    value: value,
                    onChanged: (v) => setState(() => value = v),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Products & services'), findsOneWidget);
      await tester.tap(find.byType(DropdownButtonFormField<String>).first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('EV Batteries').last);
      await tester.pumpAndSettle();
      expect(value['category'], 'ev-batteries');
      expect(find.text('BMS'), findsOneWidget);
      await tester.tap(find.byType(DropdownButtonFormField<String>).last);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Smart BMS').last);
      await tester.pumpAndSettle();
      expect(asJson(value['details'])['bms'], 'Smart BMS');
    },
  );
}
