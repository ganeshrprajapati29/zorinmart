import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/theme/tokens.dart';
import '../core/utils/constants.dart';
import '../core/utils/format.dart';
import '../data/models/catalog.dart';
import 'badges.dart';

class SupplierAvatar extends StatelessWidget {
  const SupplierAvatar({super.key, required this.name, this.size = 48});
  final String name;
  final double size;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: Container(
          width: size,
          height: size,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            gradient: const LinearGradient(colors: [AppColors.navy, AppColors.blue], begin: Alignment.topLeft, end: Alignment.bottomRight),
            borderRadius: BorderRadius.circular(size * 0.28),
          ),
          child: Text(initials(name), style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: size * 0.36)),
        ),
      );
}

class SupplierCard extends StatelessWidget {
  const SupplierCard({super.key, required this.supplier, this.width});
  final SupplierSummary supplier;
  final double? width;

  @override
  Widget build(BuildContext context) {
    final s = supplier;
    return SizedBox(
      width: width,
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: const BorderSide(color: AppColors.line)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push('/supplier/${s.slug}'),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                SupplierAvatar(name: s.name),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(s.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700, height: 1.3)),
                    const SizedBox(height: 4),
                    Wrap(spacing: 6, runSpacing: 4, children: [
                      if (s.verified) const VerifiedBadge(),
                      if (s.businessType.isNotEmpty) StatusChip(kBusinessTypes[s.businessType] ?? s.businessType, tone: Tone.info),
                    ]),
                  ]),
                ),
              ]),
              const SizedBox(height: 12),
              _Meta(icon: LucideIcons.mapPin, text: s.location),
              if (s.categories.isNotEmpty) _Meta(icon: LucideIcons.layers, text: s.categories.map((c) => c.name).join(', ')),
              const SizedBox(height: 10),
              Row(children: [
                _Stat(value: '${s.productCount}', label: 'Products'),
                if (s.responseRate != null) _Stat(value: '${s.responseRate}%', label: 'Response'),
                if (s.yearEstablished != null) _Stat(value: '${s.yearEstablished}', label: 'Since'),
              ]),
            ]),
          ),
        ),
      ),
    );
  }
}

class _Meta extends StatelessWidget {
  const _Meta({required this.icon, required this.text});
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 4),
        child: Row(children: [
          Icon(icon, size: 14, color: AppColors.subtle),
          const SizedBox(width: 6),
          Expanded(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AppColors.muted))),
        ]),
      );
}

class _Stat extends StatelessWidget {
  const _Stat({required this.value, required this.label});
  final String value;
  final String label;
  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          margin: const EdgeInsets.only(right: 6),
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(10)),
          child: Column(children: [
            Text(value, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: AppColors.navy)),
            Text(label, style: const TextStyle(fontSize: 11, color: AppColors.muted, fontWeight: FontWeight.w500)),
          ]),
        ),
      );
}
