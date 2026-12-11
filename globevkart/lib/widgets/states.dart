import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';

import '../core/network/api_exception.dart';
import '../core/theme/tokens.dart';

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.title, this.message, this.illustration = 'empty-box', this.action, this.actionLabel, this.compact = false});
  final String title;
  final String? message;
  final String illustration;
  final VoidCallback? action;
  final String? actionLabel;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Center(
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: Space.xl, vertical: compact ? Space.lg : Space.xxl),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ExcludeSemantics(child: SvgPicture.asset('assets/illustrations/$illustration.svg', height: compact ? 110 : 150)),
          const SizedBox(height: Space.md),
          Text(title, style: t.titleLarge, textAlign: TextAlign.center),
          if (message != null) ...[
            const SizedBox(height: Space.xs),
            Text(message!, style: t.bodyMedium?.copyWith(color: AppColors.muted), textAlign: TextAlign.center),
          ],
          if (action != null) ...[
            const SizedBox(height: Space.lg),
            FilledButton(onPressed: action, child: Text(actionLabel ?? 'Continue')),
          ],
        ]),
      ),
    );
  }
}

/// Error with retry; recognises offline and not-found failures.
class ErrorState extends StatelessWidget {
  const ErrorState({super.key, required this.error, this.onRetry, this.compact = false});
  final Object error;
  final VoidCallback? onRetry;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final e = error is ApiException ? error as ApiException : null;
    if (e?.code == 'ONBOARDING_REQUIRED') {
      return EmptyState(
        compact: compact,
        title: 'Set up your business profile',
        message: 'Add your company details to start receiving enquiries.',
        action: () => context.push('/seller/onboarding'),
        actionLabel: 'Complete profile',
      );
    }
    if (e?.isNotFound == true) {
      return EmptyState(compact: compact, illustration: 'no-results', title: 'Not available', message: 'This item was removed or is no longer listed.');
    }
    final offline = e?.isOffline == true;
    return EmptyState(
      compact: compact,
      illustration: offline ? 'offline' : 'error',
      title: offline ? "You're offline" : 'Something went wrong',
      message: e?.message ?? 'Please try again.',
      action: onRetry,
      actionLabel: 'Try again',
    );
  }
}

/// Pulsing placeholder; static when the user prefers reduced motion.
class Skeleton extends StatefulWidget {
  const Skeleton({super.key, this.width, this.height = 14, this.radius = 8});
  final double? width;
  final double height;
  final double radius;
  @override
  State<Skeleton> createState() => _SkeletonState();
}

class _SkeletonState extends State<Skeleton> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => FadeTransition(
        opacity: Tween(begin: 0.55, end: 1.0).animate(_c),
        child: Container(
          width: widget.width,
          height: widget.height,
          decoration: BoxDecoration(color: const Color(0xFFE9EDF4), borderRadius: BorderRadius.circular(widget.radius)),
        ),
      );
}

class ProductCardSkeleton extends StatelessWidget {
  const ProductCardSkeleton({super.key});
  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
        padding: const EdgeInsets.all(10),
        child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          AspectRatio(aspectRatio: 4 / 3, child: Skeleton(height: double.infinity, radius: 10)),
          SizedBox(height: 10),
          Skeleton(height: 12),
          SizedBox(height: 6),
          Skeleton(width: 90, height: 12),
          SizedBox(height: 10),
          Skeleton(width: 70, height: 16),
        ]),
      );
}

class ListSkeleton extends StatelessWidget {
  const ListSkeleton({super.key, this.count = 5});
  final int count;
  @override
  Widget build(BuildContext context) => ListView.separated(
        padding: const EdgeInsets.all(Space.gutter),
        physics: const NeverScrollableScrollPhysics(),
        itemCount: count,
        separatorBuilder: (_, _) => const SizedBox(height: Space.sm),
        itemBuilder: (_, _) => Container(
          padding: const EdgeInsets.all(Space.md),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
          child: const Row(children: [
            Skeleton(width: 56, height: 56, radius: 12),
            SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Skeleton(height: 13), SizedBox(height: 8), Skeleton(width: 120, height: 11)])),
          ]),
        ),
      );
}

class FullScreenLoader extends StatelessWidget {
  const FullScreenLoader({super.key});
  @override
  Widget build(BuildContext context) => const Center(child: SizedBox(width: 28, height: 28, child: CircularProgressIndicator(strokeWidth: 3)));
}
