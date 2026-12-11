import 'package:flutter/material.dart';

/// The ZorinMart app-icon tile (globe + shopping bag + "Z" + cart on brand blue, rounded corners baked in).
class BrandMark extends StatelessWidget {
  // ignore: avoid_unused_constructor_parameters
  const BrandMark({super.key, this.size = 40, this.onDark = false});
  final double size;
  final bool onDark;

  @override
  Widget build(BuildContext context) =>
      Image.asset('assets/brand/emblem.png', width: size, height: size, fit: BoxFit.contain, semanticLabel: 'ZorinMart');
}

/// "ZorinMart" wordmark ("Zorin" blue, "Mart" orange), optionally with the mark and the
/// "Shop Global • Live Better" tagline. [light] = placed on a blue/dark background (white "Zorin").
class BrandLogo extends StatelessWidget {
  const BrandLogo({super.key, this.size = 34, this.light = false, this.showTagline = false, this.showMark = true});
  final double size;
  final bool light;
  final bool showTagline;
  final bool showMark;

  @override
  Widget build(BuildContext context) {
    final file = 'assets/brand/wordmark${showTagline ? '-tagline' : ''}${light ? '-dark' : ''}.png';
    return Semantics(
      label: 'ZorinMart',
      excludeSemantics: true,
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (showMark) ...[BrandMark(size: size), SizedBox(width: size * 0.26)],
        Image.asset(file, height: size * (showTagline ? 0.95 : 0.62), fit: BoxFit.contain),
      ]),
    );
  }
}

/// Stacked logo used at the top of the auth screens: emblem art above the wordmark + tagline.
class BrandStack extends StatelessWidget {
  const BrandStack({super.key, this.width = 170, this.light = false});
  final double width;
  final bool light;

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'ZorinMart — Shop Global, Live Better',
        excludeSemantics: true,
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ClipRRect(borderRadius: BorderRadius.circular(width * 0.16), child: Image.asset('assets/brand/emblem.png', width: width * 0.5, height: width * 0.5)),
          SizedBox(height: width * 0.06),
          Image.asset(light ? 'assets/brand/wordmark-tagline-dark.png' : 'assets/brand/wordmark-tagline.png', width: width, fit: BoxFit.contain),
        ]),
      );
}

/// The client's complete logo tile (emblem, wordmark, tagline and trust row).
class BrandBadge extends StatelessWidget {
  const BrandBadge({super.key, this.size = 220});
  final double size;
  @override
  Widget build(BuildContext context) => Image.asset('assets/brand/badge.png', width: size, height: size, fit: BoxFit.contain, semanticLabel: 'ZorinMart — Shop Global, Live Better');
}
