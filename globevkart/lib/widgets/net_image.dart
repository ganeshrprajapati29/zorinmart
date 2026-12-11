import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../core/config/env.dart';
import '../core/theme/tokens.dart';

/// Server media (SVG artwork or uploaded raster photos) with a calm placeholder and an offline-safe fallback.
class NetImage extends StatelessWidget {
  const NetImage(this.path, {super.key, this.fit = BoxFit.contain, this.semanticLabel, this.background = const Color(0xFFF4F6FA), this.padding = EdgeInsets.zero});

  final String? path;
  final BoxFit fit;
  final String? semanticLabel;
  final Color background;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final url = Env.mediaUrl(path);
    Widget child;
    if (url.isEmpty) {
      child = const _Fallback();
    } else if (url.toLowerCase().split('?').first.endsWith('.svg')) {
      child = SvgPicture.network(
        url,
        fit: fit,
        semanticsLabel: semanticLabel,
        placeholderBuilder: (_) => const _Placeholder(),
        errorBuilder: (_, _, _) => const _Fallback(),
      );
    } else {
      child = Image.network(
        url,
        fit: fit,
        semanticLabel: semanticLabel,
        cacheWidth: 900,
        loadingBuilder: (c, w, p) => p == null ? w : const _Placeholder(),
        errorBuilder: (_, _, _) => const _Fallback(),
      );
    }
    return ColoredBox(color: background, child: Padding(padding: padding, child: SizedBox.expand(child: child)));
  }
}

class _Placeholder extends StatelessWidget {
  const _Placeholder();
  @override
  Widget build(BuildContext context) => const ColoredBox(color: Color(0xFFF1F4F9));
}

class _Fallback extends StatelessWidget {
  const _Fallback();
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: ColoredBox(
          color: const Color(0xFFF2F4F8),
          child: Center(child: SvgPicture.asset('assets/illustrations/product-placeholder.svg', fit: BoxFit.cover, colorFilter: null, width: double.infinity, height: double.infinity)),
        ),
      );
}

/// Rounded clip helper used by cards.
class RoundedImage extends StatelessWidget {
  const RoundedImage(this.path, {super.key, this.radius = Radii.md, this.aspectRatio = 4 / 3, this.fit = BoxFit.contain, this.semanticLabel, this.padding = const EdgeInsets.all(8)});
  final String? path;
  final double radius;
  final double aspectRatio;
  final BoxFit fit;
  final String? semanticLabel;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: AspectRatio(aspectRatio: aspectRatio, child: NetImage(path, fit: fit, semanticLabel: semanticLabel, padding: padding)),
      );
}
