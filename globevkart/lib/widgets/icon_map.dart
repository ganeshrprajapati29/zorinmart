import 'package:flutter/widgets.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

/// The CMS stores Lucide icon names (shared with the website). Unknown names fall back to a neutral icon.
IconData lucideByName(String? name) => switch (name) {
      'BadgeCheck' => LucideIcons.badgeCheck,
      'MapPinned' => LucideIcons.mapPinned,
      'Gift' => LucideIcons.gift,
      'Handshake' => LucideIcons.handshake,
      'ClipboardList' => LucideIcons.clipboardList,
      'MessagesSquare' => LucideIcons.messagesSquare,
      'Scale' => LucideIcons.scale,
      'Zap' => LucideIcons.zap,
      'ShieldCheck' => LucideIcons.shieldCheck,
      'IndianRupee' => LucideIcons.indianRupee,
      'Bike' => LucideIcons.bike,
      'BatteryCharging' => LucideIcons.batteryCharging,
      'PlugZap' => LucideIcons.plugZap,
      'Wrench' => LucideIcons.wrench,
      'Truck' => LucideIcons.truck,
      'Package' => LucideIcons.package,
      'Factory' => LucideIcons.factory,
      'Car' => LucideIcons.car,
      'Cable' => LucideIcons.cable,
      'Container' => LucideIcons.container,
      'Cog' => LucideIcons.cog,
      'Layers' => LucideIcons.layers,
      'Store' => LucideIcons.store,
      _ => LucideIcons.zap,
    };

/// Category slug → pictogram for chips and tiles.
IconData categoryIcon(String slug, [String? serverIcon]) => switch (slug) {
      'electric-scooters' => LucideIcons.bike,
      'e-rickshaws' => LucideIcons.caravan,
      'l5-cargo-vehicles' => LucideIcons.truck,
      'ev-batteries' => LucideIcons.batteryCharging,
      'ev-chargers' => LucideIcons.plugZap,
      'ev-spare-parts' => LucideIcons.cog,
      'ev-accessories' => LucideIcons.package,
      'oem-ckd-kits' => LucideIcons.container,
      _ => lucideByName(serverIcon),
    };
