import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/tokens.dart';
import '../../data/providers.dart';
import '../../widgets/product_card.dart';
import '../../widgets/states.dart';

class SavedScreen extends ConsumerWidget {
  const SavedScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final items = ref.watch(savedProductsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Saved products')),
      body: items.isEmpty
          ? EmptyState(
              illustration: 'empty-box',
              title: 'Nothing saved yet',
              message: 'Tap the heart on any product to shortlist it here.',
              action: () => context.go('/categories'),
              actionLabel: 'Browse products',
            )
          : ListView(padding: const EdgeInsets.all(Space.gutter), children: [
              const Text('Saved on this device.', style: TextStyle(color: AppColors.muted, fontSize: 12.5)),
              const SizedBox(height: Space.sm),
              for (final p in items)
                Padding(padding: const EdgeInsets.only(bottom: Space.sm), child: ProductCardHorizontal(product: p, trailing: SaveButton(product: p, compact: true))),
            ]),
    );
  }
}
