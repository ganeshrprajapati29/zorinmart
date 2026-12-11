import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/theme/tokens.dart';
import '../core/utils/format.dart';

/// Shown only when the backend marks a business as verified — never decorative.
class VerifiedBadge extends StatelessWidget {
  const VerifiedBadge({super.key, this.compact = false});
  final bool compact;
  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Verified supplier',
        child: _Pill(
          icon: LucideIcons.badgeCheck,
          label: compact ? null : 'Verified',
          fg: AppColors.success,
          bg: AppColors.successSoft,
        ),
      );
}

class _Pill extends StatelessWidget {
  const _Pill({this.icon, this.label, required this.fg, required this.bg});
  final IconData? icon;
  final String? label;
  final Color fg;
  final Color bg;
  @override
  Widget build(BuildContext context) => Container(
        padding: EdgeInsets.symmetric(horizontal: label == null ? 4 : 7, vertical: 3),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(Radii.pill)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) Icon(icon, size: 13, color: fg),
          if (icon != null && label != null) const SizedBox(width: 3),
          if (label != null) Text(label!, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: fg, height: 1.1)),
        ]),
      );
}

enum Tone { neutral, info, success, warning, danger, brand }

class StatusChip extends StatelessWidget {
  const StatusChip(this.label, {super.key, this.tone = Tone.neutral});
  final String label;
  final Tone tone;

  /// Maps known backend statuses to a tone and a readable label.
  factory StatusChip.status(String status) {
    final tone = switch (status) {
      'open' || 'new' || 'pending' || 'unsubmitted' => Tone.info,
      'approved' || 'verified' || 'replied' || 'quoted' || 'published' => Tone.success,
      'read' => Tone.neutral,
      'rejected' || 'spam' => Tone.danger,
      'closed' || 'expired' => Tone.neutral,
      _ => Tone.warning,
    };
    final label = switch (status) {
      'unsubmitted' => 'Not submitted',
      'pending' => 'Under review',
      _ => status[0].toUpperCase() + status.substring(1),
    };
    return StatusChip(label, tone: tone);
  }

  @override
  Widget build(BuildContext context) {
    final (fg, bg) = switch (tone) {
      Tone.info => (AppColors.blue, AppColors.blueSoft),
      Tone.success => (AppColors.success, AppColors.successSoft),
      Tone.warning => (AppColors.warning, AppColors.warningSoft),
      Tone.danger => (AppColors.error, AppColors.errorSoft),
      Tone.brand => (AppColors.accentText, AppColors.accentSoft),
      Tone.neutral => (AppColors.muted, const Color(0xFFF0F2F6)),
    };
    return _Pill(label: label, fg: fg, bg: bg);
  }
}

class PriceWithUnit extends StatelessWidget {
  const PriceWithUnit({super.key, required this.priceMinor, required this.unit, this.large = false});
  final int? priceMinor;
  final String unit;
  final bool large;
  @override
  Widget build(BuildContext context) {
    if (priceMinor == null || priceMinor == 0) {
      return Text('Get latest price', style: TextStyle(fontSize: large ? 18 : 14, fontWeight: FontWeight.w800, color: AppColors.accentText));
    }
    return Text.rich(
      TextSpan(children: [
        TextSpan(text: formatInr(priceMinor), style: TextStyle(fontSize: large ? 26 : 16, fontWeight: FontWeight.w800, color: AppColors.slate, letterSpacing: -0.4)),
        TextSpan(text: ' / $unit', style: TextStyle(fontSize: large ? 14 : 12, fontWeight: FontWeight.w500, color: AppColors.muted)),
      ]),
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
    );
  }
}

/// Selling price, struck-through MRP and a red "% OFF" tag (design: Top Deals / Product Details).
class DealPrice extends StatelessWidget {
  const DealPrice({super.key, required this.priceMinor, this.mrpMinor, this.large = false, this.showTag = true});
  final int? priceMinor;
  final int? mrpMinor;
  final bool large;
  final bool showTag;

  @override
  Widget build(BuildContext context) {
    final p = priceMinor;
    if (p == null || p == 0) {
      return Text('Price on request', style: TextStyle(fontSize: large ? 18 : 13.5, fontWeight: FontWeight.w800, color: AppColors.accentText));
    }
    final m = mrpMinor;
    final off = m != null && m > p ? ((m - p) * 100 / m).round() : null;
    return Wrap(crossAxisAlignment: WrapCrossAlignment.center, spacing: 6, runSpacing: 2, children: [
      Text(formatInr(p), style: TextStyle(fontSize: large ? 26 : 16, fontWeight: FontWeight.w800, color: AppColors.slate, letterSpacing: -0.4)),
      if (off != null) Text(formatInr(m), style: TextStyle(fontSize: large ? 15 : 12, color: AppColors.subtle, decoration: TextDecoration.lineThrough, decorationColor: AppColors.subtle)),
      if (off != null && showTag)
        large
            ? Text('$off% OFF', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.success))
            : Container(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                decoration: BoxDecoration(color: AppColors.error, borderRadius: BorderRadius.circular(4)),
                child: Text('$off% OFF', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Colors.white)),
              ),
    ]);
  }
}

class MoqChip extends StatelessWidget {
  const MoqChip({super.key, required this.moq, required this.unit});
  final int moq;
  final String unit;
  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Minimum order quantity $moq $unit',
        excludeSemantics: true,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
          decoration: BoxDecoration(color: AppColors.blueSoft, borderRadius: BorderRadius.circular(6)),
          child: Text('MOQ: $moq $unit',
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.blue)),
        ),
      );
}
