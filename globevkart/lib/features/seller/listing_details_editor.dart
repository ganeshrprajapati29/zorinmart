import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/models/json.dart';
import '../../data/providers.dart';

final listingFieldsProvider = FutureProvider<Json>(
  (ref) =>
      ref.watch(apiClientProvider).get<Json>('/listing-fields', parse: asJson),
);

/// The same category-specific catalogue data used by the website product editor.
/// Registration collects business/KYC information; listing fields belong here.
class ListingDetailsEditor extends ConsumerWidget {
  const ListingDetailsEditor({
    super.key,
    required this.value,
    required this.onChanged,
  });
  final Json value;
  final ValueChanged<Json> onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) => ref
      .watch(listingFieldsProvider)
      .when(
        loading: () => const LinearProgressIndicator(),
        error: (_, _) => TextButton(
          onPressed: () => ref.invalidate(listingFieldsProvider),
          child: const Text('Could not load product/service fields. Retry'),
        ),
        data: (config) {
          final categories = asJsonList(config['categories']);
          final category = categories
              .where((c) => c['key'] == value['category'])
              .firstOrNull;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Products & services',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                key: ValueKey('type-${value['category']}'),
                initialValue: category == null ? '' : str(category['key']),
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Product / service type',
                ),
                items: [
                  const DropdownMenuItem(
                    value: '',
                    child: Text('Choose type (optional)'),
                  ),
                  for (final c in categories)
                    DropdownMenuItem(
                      value: str(c['key']),
                      child: Text(
                        str(c['title']),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: (key) => onChanged({
                  'category': key ?? '',
                  'products': <Json>[],
                  'items': <Json>[],
                  'details': <String, dynamic>{},
                  'notes': '',
                }),
              ),
              if (category != null)
                _CategoryFields(
                  key: ValueKey('fields-${category['key']}'),
                  config: config,
                  category: category,
                  value: value,
                  onChanged: onChanged,
                ),
            ],
          );
        },
      );
}

class _CategoryFields extends StatelessWidget {
  const _CategoryFields({
    super.key,
    required this.config,
    required this.category,
    required this.value,
    required this.onChanged,
  });
  final Json config, category, value;
  final ValueChanged<Json> onChanged;
  List<Json> get items => asJsonList(value['items']);
  void put(String key, dynamic data) => onChanged({...value, key: data});
  Widget field(
    String label,
    dynamic initial,
    ValueChanged<dynamic> update, {
    bool number = false,
    int maxLength = 500,
  }) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: TextFormField(
      initialValue: initial?.toString() ?? '',
      decoration: InputDecoration(labelText: label),
      keyboardType: number
          ? const TextInputType.numberWithOptions(decimal: true)
          : TextInputType.text,
      maxLength: maxLength,
      validator: number
          ? (v) =>
                v == null ||
                    v.isEmpty ||
                    (double.tryParse(v) != null &&
                        double.parse(v) >= 0 &&
                        double.parse(v) <= 1e10)
                ? null
                : 'Enter a valid positive number'
          : null,
      onChanged: (v) =>
          update(number && v.isNotEmpty ? (num.tryParse(v) ?? v) : v),
    ),
  );
  Widget detail(List<dynamic> spec) {
    final details = asJson(value['details']);
    final key = str(spec[0]);
    final label = str(spec[1]);
    final type = spec.length > 2 ? spec[2] : null;
    void update(dynamic v) => put('details', {...details, key: v});
    if (type is List) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: DropdownButtonFormField<String>(
          initialValue: type.contains(details[key]) ? str(details[key]) : '',
          decoration: InputDecoration(labelText: label),
          isExpanded: true,
          items: [
            const DropdownMenuItem(value: '', child: Text('Select')),
            for (final option in type)
              DropdownMenuItem(value: str(option), child: Text(str(option))),
          ],
          onChanged: update,
        ),
      );
    }
    return field(
      label,
      details[key],
      update,
      number: type == 'number',
      maxLength: 500,
    );
  }

  void setItem(Json row, String key, dynamic data) => put('items', [
    for (final item in items)
      if (identical(item, row) ||
          (item['group'] == row['group'] &&
              item['name'] == row['name'] &&
              item['note'] == row['note']))
        {...item, key: data}
      else
        item,
  ]);

  Widget checklist() {
    final groups = asJson(category['services']);
    final prices = category['kind'] == 'parts';
    return Column(
      children: [
        for (final entry in groups.entries)
          ExpansionTile(
            title: Text(entry.key),
            children: [
              for (final name in (entry.value as List))
                Builder(
                  builder: (_) {
                    final selected = items
                        .where(
                          (i) => i['group'] == entry.key && i['name'] == name,
                        )
                        .firstOrNull;
                    return Column(
                      children: [
                        CheckboxListTile(
                          title: Text(str(name)),
                          value: selected != null,
                          onChanged: (checked) => put(
                            'items',
                            checked == true
                                ? [
                                    ...items,
                                    {'group': entry.key, 'name': name},
                                  ]
                                : items
                                      .where(
                                        (i) =>
                                            !(i['group'] == entry.key &&
                                                i['name'] == name),
                                      )
                                      .toList(),
                          ),
                        ),
                        if (selected != null && prices)
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            child: Column(
                              children: [
                                field(
                                  'MOQ',
                                  selected['moq'],
                                  (v) => setItem(selected, 'moq', v),
                                  number: true,
                                ),
                                field(
                                  'Price per piece (INR)',
                                  selected['price'],
                                  (v) => setItem(selected, 'price', v),
                                  number: true,
                                ),
                              ],
                            ),
                          ),
                      ],
                    );
                  },
                ),
            ],
          ),
      ],
    );
  }

  Widget rows(String group) {
    final rows = items.where((i) => i['group'] == group).toList();
    final others = items.where((i) => i['group'] != group).toList();
    void update(int index, String key, dynamic data) => put('items', [
      ...others,
      for (var i = 0; i < rows.length; i++)
        if (i == index) {...rows[i], key: data} else rows[i],
    ]);
    return ExpansionTile(
      title: Text(group),
      children: [
        for (var i = 0; i < rows.length; i++)
          Padding(
            key: ValueKey(rows[i]['_editorKey'] ?? '$group-$i'),
            padding: const EdgeInsets.all(8),
            child: Column(
              children: [
                field(
                  'Product name & key specification',
                  rows[i]['name'],
                  (v) => update(i, 'name', v),
                  maxLength: 120,
                ),
                field(
                  'MOQ',
                  rows[i]['moq'],
                  (v) => update(i, 'moq', v),
                  number: true,
                ),
                field(
                  'Price (INR)',
                  rows[i]['price'],
                  (v) => update(i, 'price', v),
                  number: true,
                ),
                TextButton(
                  onPressed: () => put('items', [
                    ...others,
                    for (var j = 0; j < rows.length; j++)
                      if (j != i) rows[j],
                  ]),
                  child: const Text('Remove product'),
                ),
              ],
            ),
          ),
        if (rows.length < 30)
          TextButton(
            onPressed: () => put('items', [
              ...items,
              {
                'group': group,
                'name': '',
                '_editorKey': UniqueKey().toString(),
              },
            ]),
            child: const Text('Add product'),
          ),
      ],
    );
  }

  Widget vehicles() {
    final saved = asJsonList(value['products']);
    final products = saved.isEmpty
        ? <Json>[
            {'specs': <String, dynamic>{}, 'pricing': <Json>[]},
          ]
        : saved;
    void update(int index, String key, dynamic data) => put('products', [
      for (var i = 0; i < products.length; i++)
        if (i == index) {...products[i], key: data} else products[i],
    ]);
    return Column(
      children: [
        for (var i = 0; i < products.length; i++)
          ExpansionTile(
            title: Text('Model ${i + 1}'),
            children: [
              for (final pair in const [
                ['brandName', 'Brand name'],
                ['modelName', 'Model name'],
                ['variant', 'Variant'],
                ['exFactoryPrice', 'Ex-factory price (INR)'],
                ['dealerPrice', 'Dealer price (INR)'],
                ['mrp', 'MRP (INR)'],
                ['colors', 'Available colours'],
                ['launchYear', 'Launch year'],
              ])
                field(
                  pair[1],
                  products[i][pair[0]],
                  (v) => update(i, pair[0], v),
                  number: [
                    'exFactoryPrice',
                    'dealerPrice',
                    'mrp',
                    'launchYear',
                  ].contains(pair[0]),
                  maxLength: 200,
                ),
              for (final spec in config['specFields'] as List)
                field(
                  str(spec[1]),
                  asJson(products[i]['specs'])[spec[0]],
                  (v) => update(i, 'specs', {
                    ...asJson(products[i]['specs']),
                    str(spec[0]): v,
                  }),
                  maxLength: 120,
                ),
              for (final label in (category['pricing'] as List? ?? []))
                Builder(
                  builder: (_) {
                    final pricing = asJsonList(products[i]['pricing']);
                    return field(
                      'Price: $label (INR)',
                      pricing
                          .where((r) => r['label'] == label)
                          .firstOrNull?['price'],
                      (v) => update(i, 'pricing', [
                        ...pricing.where((r) => r['label'] != label),
                        if (v != '') {'label': label, 'price': v},
                      ]),
                      number: true,
                    );
                  },
                ),
              if (products.length > 1)
                TextButton(
                  onPressed: () => put('products', [
                    for (var j = 0; j < products.length; j++)
                      if (j != i) products[j],
                  ]),
                  child: const Text('Remove model'),
                ),
            ],
          ),
        if (products.length < 5)
          TextButton(
            onPressed: () => put('products', [
              ...products,
              {'specs': <String, dynamic>{}, 'pricing': <Json>[]},
            ]),
            child: const Text('Add another model'),
          ),
      ],
    );
  }

  Widget rate(String group, String name, String unit, {String? note}) {
    final row = items
        .where(
          (i) => i['group'] == group && i['name'] == name && i['note'] == note,
        )
        .firstOrNull;
    return field(
      '$name ${note ?? unit} (INR)',
      row?['price'],
      (price) => put('items', [
        ...items.where(
          (i) =>
              !(i['group'] == group && i['name'] == name && i['note'] == note),
        ),
        if (price != '')
          {
            'group': group,
            'name': name,
            'unit': unit,
            'note': ?note,
            'price': price,
          },
      ]),
      number: true,
    );
  }

  @override
  Widget build(BuildContext context) {
    final kind = str(category['kind']);
    final details = asJson(value['details']);
    num n(String key) => num.tryParse('${details[key] ?? 0}') ?? 0;
    final mixed = details['modelType'] == 'Mix model';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (kind == 'vehicle') vehicles(),
        if (category['services'] != null) checklist(),
        for (final spec in category['fields'] as List)
          if (kind != 'ckd' || mixed || !str(spec[0]).startsWith('double'))
            detail(spec as List),
        if (kind == 'ckd')
          Text(
            'Total without warranty: INR ${n('singleQty') * n('singleNoWarranty') + (mixed ? n('doubleQty') * n('doubleNoWarranty') : 0)}\nTotal with warranty: INR ${n('singleQty') * n('singleWarranty') + (mixed ? n('doubleQty') * n('doubleWarranty') : 0)}',
          ),
        if (kind == 'battery') ...[
          ExpansionTile(
            title: const Text('Battery prices & warranty'),
            children: [
              for (final row in config['batteryRows'] as List)
                for (final year in [1, 2, 3])
                  rate(
                    'Battery prices',
                    str(row),
                    '',
                    note: '$year-year warranty',
                  ),
            ],
          ),
          rows('Other battery products'),
        ],
        if (kind == 'charger') rows('Chargers & solar'),
        if (kind == 'gifts') rows('Products'),
        if (kind == 'logistics')
          ExpansionTile(
            title: const Text('Fleet rates'),
            children: [
              for (final row in config['logisticsRates'] as List)
                rate('Rates', str(row[0]), str(row[1])),
            ],
          ),
        field(
          'Anything else we should know?',
          value['notes'],
          (v) => put('notes', v),
          maxLength: 2000,
        ),
      ],
    );
  }
}

Json cleanListingDetails(Json value) => {
  ...value,
  'items': [
    for (final item in asJsonList(value['items']))
      if (str(item['name']).trim().isNotEmpty)
        {
          ...item,
        }..removeWhere((k, v) => k == '_editorKey' || (v == '' && k != 'name')),
  ],
};
