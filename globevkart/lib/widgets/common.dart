import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/network/api_exception.dart';
import '../core/theme/tokens.dart';

final connectivityProvider = StreamProvider<bool>((ref) async* {
  final c = Connectivity();
  bool online(List<ConnectivityResult> r) => r.any((x) => x != ConnectivityResult.none);
  yield online(await c.checkConnectivity());
  yield* c.onConnectivityChanged.map(online);
});

/// Thin banner shown under the app bar while the device has no network.
class OfflineBanner extends ConsumerWidget {
  const OfflineBanner({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final online = ref.watch(connectivityProvider).value ?? true;
    return AnimatedSize(
      duration: const Duration(milliseconds: 200),
      child: online
          ? const SizedBox(width: double.infinity)
          : Semantics(
              liveRegion: true,
              child: Container(
                width: double.infinity,
                color: AppColors.slate,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                child: const Row(children: [
                  Icon(LucideIcons.wifiOff, size: 16, color: Colors.white),
                  SizedBox(width: 8),
                  Expanded(child: Text("You're offline. Showing saved data where available.", style: TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w500))),
                ]),
              ),
            ),
    );
  }
}

class MetricCard extends StatelessWidget {
  const MetricCard({super.key, required this.label, required this.value, required this.icon, this.color = AppColors.navy, this.onTap, this.caption});
  final String label;
  final String value;
  final IconData icon;
  final Color color;
  final VoidCallback? onTap;
  final String? caption;

  @override
  Widget build(BuildContext context) => Semantics(
        button: onTap != null,
        label: '$label: $value',
        excludeSemantics: true,
        child: Material(
          color: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: const BorderSide(color: AppColors.line)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(color: color.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(10)),
                  child: Icon(icon, size: 19, color: color),
                ),
                const SizedBox(height: 12),
                Text(value, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: AppColors.slate, letterSpacing: -0.5)),
                Text(label, style: const TextStyle(fontSize: 12.5, color: AppColors.muted, fontWeight: FontWeight.w500)),
                if (caption != null) Text(caption!, style: const TextStyle(fontSize: 11, color: AppColors.subtle)),
              ]),
            ),
          ),
        ),
      );
}

/// Inline notice box (info / warning / success).
class NoticeCard extends StatelessWidget {
  const NoticeCard({super.key, required this.message, this.title, this.icon = LucideIcons.info, this.color = AppColors.blue, this.background = AppColors.blueSoft, this.action});
  final String? title;
  final String message;
  final IconData icon;
  final Color color;
  final Color background;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(Radii.md)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 20, color: color),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (title != null) Text(title!, style: TextStyle(fontWeight: FontWeight.w700, color: color, fontSize: 14)),
              if (title != null) const SizedBox(height: 2),
              Text(message, style: const TextStyle(fontSize: 13, color: AppColors.slate, height: 1.45)),
              if (action != null) Padding(padding: const EdgeInsets.only(top: 6), child: action),
            ]),
          ),
        ]),
      );
}

void showToast(BuildContext context, String message, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Row(children: [
        Icon(error ? LucideIcons.circleAlert : LucideIcons.circleCheck, color: error ? const Color(0xFFFFB4AB) : const Color(0xFF8CE0B0), size: 18),
        const SizedBox(width: 10),
        Expanded(child: Text(message)),
      ]),
    ));
}

String errorMessage(Object e) => e is ApiException ? e.message : 'Something went wrong. Please try again.';

Future<bool> confirmDialog(BuildContext context, {required String title, required String message, String confirm = 'Confirm', bool destructive = false}) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg)),
      title: Text(title, style: Theme.of(ctx).textTheme.titleLarge),
      content: Text(message, style: const TextStyle(color: AppColors.muted, height: 1.5)),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel', style: TextStyle(color: AppColors.muted))),
        FilledButton(
          style: FilledButton.styleFrom(minimumSize: const Size(96, 44), backgroundColor: destructive ? AppColors.error : AppColors.navy),
          onPressed: () => Navigator.pop(ctx, true),
          child: Text(confirm),
        ),
      ],
    ),
  );
  return ok ?? false;
}

/// Primary button with built-in busy state; prevents double submission.
class BusyButton extends StatelessWidget {
  const BusyButton({super.key, required this.label, required this.onPressed, this.busy = false, this.icon, this.color});
  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  final IconData? icon;
  final Color? color;

  @override
  Widget build(BuildContext context) => SizedBox(
        width: double.infinity,
        child: FilledButton(
          style: color == null ? null : FilledButton.styleFrom(backgroundColor: color),
          onPressed: busy ? null : onPressed,
          child: busy
              ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.6, color: AppColors.navy))
              : Row(mainAxisSize: MainAxisSize.min, children: [
                  if (icon != null) ...[Icon(icon, size: 19), const SizedBox(width: 8)],
                  Flexible(child: Text(label, overflow: TextOverflow.ellipsis)),
                ]),
        ),
      );
}

/// Debounces rapid calls (search-as-you-type).
class Debouncer {
  Debouncer([this.delay = const Duration(milliseconds: 350)]);
  final Duration delay;
  Timer? _t;
  void call(VoidCallback fn) {
    _t?.cancel();
    _t = Timer(delay, fn);
  }

  void dispose() => _t?.cancel();
}
