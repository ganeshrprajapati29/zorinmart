import 'package:flutter/material.dart';

/// ZorinMart design tokens — client brief: Royal Blue #073A98 + Vibrant Orange #FF7A00 + White
/// (doc/ZorinMart_Premium_Logo_Developer_Brief.pdf), styled after the approved app screens (assets/desisgn-portfolio.jpeg).
/// Kept in sync with the website (`frontend/src/styles/index.css`) and `tool/brand/generate.mjs`.
abstract final class AppColors {
  /// Brand royal blue — headings, app bars, prices, selected states.
  static const navy = Color(0xFF073A98);
  static const navyDeep = Color(0xFF04256B);
  static const navyFooter = Color(0xFF031A4D);
  /// Primary action blue (Login, Sign Up, Buy Now, Track Order buttons).
  static const primary = Color(0xFF0B47D0);
  /// Brand orange — commerce actions (Add to Cart, Checkout, Pay Now) and highlights.
  static const accent = Color(0xFFFF7A00);
  /// Lighter orange for use on dark/blue backgrounds.
  static const accentBright = Color(0xFFFF9A2E);
  /// Orange dark enough for text/icons on white (≥ 4.5:1 contrast).
  static const accentText = Color(0xFFC2510A);
  static const accentSoft = Color(0xFFFFF1E3);
  /// Bright blue used in gradients and links.
  static const blue = Color(0xFF0B47D0);
  static const blueSoft = Color(0xFFE8EEFC);
  static const white = Color(0xFFFFFFFF);
  /// Soft blue field used for promo/showcase panels.
  static const cream = Color(0xFFF5F8FF);
  static const creamDeep = Color(0xFFE8EEFC);
  static const surface = Color(0xFFF6F8FC);
  static const line = Color(0xFFE4E9F2);
  static const slate = Color(0xFF14213D);
  static const muted = Color(0xFF667085);
  static const subtle = Color(0xFF98A2B3);
  static const success = Color(0xFF16A34A);
  static const successSoft = Color(0xFFE3F6EC);
  static const warning = Color(0xFFB54708);
  static const warningSoft = Color(0xFFFFF3E0);
  static const error = Color(0xFFD92D20);
  static const errorSoft = Color(0xFFFEECEB);
}

abstract final class AppGradients {
  /// The logo's deep-blue field (splash, hero banners, promo cards).
  static const brand = LinearGradient(
    colors: [Color(0xFF0B4BD2), AppColors.navy, AppColors.navyDeep],
    stops: [0, 0.55, 1],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  /// Orange call-to-action sweep.
  static const orange = LinearGradient(colors: [Color(0xFFFF9A2E), AppColors.accent, Color(0xFFF06400)], begin: Alignment.topLeft, end: Alignment.bottomRight);
}

/// 8pt spacing grid.
abstract final class Space {
  static const xxs = 4.0;
  static const xs = 8.0;
  static const sm = 12.0;
  static const md = 16.0;
  static const lg = 24.0;
  static const xl = 32.0;
  static const xxl = 48.0;
  /// Horizontal page gutter.
  static const gutter = 16.0;
}

abstract final class Radii {
  static const sm = 8.0;
  static const md = 12.0;
  static const lg = 16.0;
  static const xl = 20.0;
  static const pill = 999.0;
}

abstract final class Shadows {
  static const card = [BoxShadow(color: Color(0x0F073A98), blurRadius: 16, offset: Offset(0, 6))];
  static const raised = [BoxShadow(color: Color(0x1A073A98), blurRadius: 24, offset: Offset(0, 10))];
}

/// Minimum touch target (44pt iOS HIG / 48dp Material).
const kMinTouch = 48.0;
