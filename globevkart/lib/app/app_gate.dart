import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/config/remote_config.dart';
import '../core/theme/tokens.dart';
import '../widgets/logo.dart';
import 'links.dart';

/// Wraps the whole app: shows the maintenance screen or the blocking update screen
/// when the admin has switched them on; otherwise renders the app.
class AppGate extends ConsumerWidget {
  const AppGate({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final config = ref.watch(remoteConfigProvider);
    final version = ref.watch(appVersionProvider);
    if (config.maintenance) {
      return _GateScreen(
        icon: LucideIcons.wrench,
        title: 'We’ll be right back',
        message: config.maintenanceMessage.isNotEmpty ? config.maintenanceMessage : 'ZorinMart is being upgraded. Please check back in a few minutes.',
        actionLabel: 'Try again',
        onAction: () => ref.read(remoteConfigProvider.notifier).refresh(),
      );
    }
    if (compareVersions(version, config.release.minVersion) < 0) {
      final notes = config.release.releaseNotes;
      return _GateScreen(
        icon: LucideIcons.download,
        title: 'Update required',
        message: 'This version of ZorinMart ($version) is no longer supported. Please update to ${config.release.latestVersion} to continue.${notes.isNotEmpty ? '\n\nWhat’s new: $notes' : ''}',
        actionLabel: 'Update now',
        onAction: config.release.storeUrl.isEmpty ? null : () => openExternal(config.release.storeUrl),
      );
    }
    return child;
  }
}

class _GateScreen extends StatelessWidget {
  const _GateScreen({required this.icon, required this.title, required this.message, required this.actionLabel, this.onAction});
  final IconData icon;
  final String title;
  final String message;
  final String actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(Space.lg),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              const BrandLogo(size: 40),
              const SizedBox(height: Space.xl),
              Container(
                width: 72,
                height: 72,
                decoration: const BoxDecoration(color: AppColors.blueSoft, shape: BoxShape.circle),
                child: Icon(icon, color: AppColors.blue, size: 32),
              ),
              const SizedBox(height: Space.md),
              Text(title, style: Theme.of(context).textTheme.headlineSmall, textAlign: TextAlign.center),
              const SizedBox(height: Space.xs),
              Text(message, style: const TextStyle(color: AppColors.muted, height: 1.5), textAlign: TextAlign.center),
              const SizedBox(height: Space.lg),
              if (onAction != null) FilledButton(onPressed: onAction, child: Text(actionLabel)),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Announcement strip and optional-update prompt shown above the tab content.
class ConfigBanners extends ConsumerStatefulWidget {
  const ConfigBanners({super.key});
  @override
  ConsumerState<ConfigBanners> createState() => _ConfigBannersState();
}

class _ConfigBannersState extends ConsumerState<ConfigBanners> {
  String? _dismissedAnnouncement;
  bool _updateDismissed = false;

  @override
  Widget build(BuildContext context) {
    final config = ref.watch(remoteConfigProvider);
    final version = ref.watch(appVersionProvider);
    final showUpdate = !_updateDismissed && config.release.storeUrl.isNotEmpty && compareVersions(version, config.release.latestVersion) < 0;
    final announcement = config.announcement;
    final showAnnouncement = announcement.isNotEmpty && announcement != _dismissedAnnouncement;
    if (!showUpdate && !showAnnouncement) return const SizedBox.shrink();
    return Column(mainAxisSize: MainAxisSize.min, children: [
        if (showAnnouncement)
          _Strip(
            color: AppColors.navy,
            icon: LucideIcons.megaphone,
            text: announcement,
            onTap: config.announcementLink.isEmpty ? null : () => openSitePath(context, config.announcementLink),
            onClose: () => setState(() => _dismissedAnnouncement = announcement),
          ),
        if (showUpdate)
          _Strip(
            color: AppColors.accent,
            icon: LucideIcons.download,
            text: 'A new version (${config.release.latestVersion}) is available. Tap to update.',
            onTap: () => openExternal(config.release.storeUrl),
            onClose: () => setState(() => _updateDismissed = true),
          ),
    ]);
  }
}

class _Strip extends StatelessWidget {
  const _Strip({required this.color, required this.icon, required this.text, this.onTap, required this.onClose});
  final Color color;
  final IconData icon;
  final String text;
  final VoidCallback? onTap;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: color,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Space.md, 6, 4, 6),
          child: Row(children: [
            Icon(icon, size: 16, color: Colors.white),
            const SizedBox(width: 8),
            Expanded(child: Text(text, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w600))),
            IconButton(
              onPressed: onClose,
              tooltip: 'Dismiss',
              visualDensity: VisualDensity.compact,
              icon: const Icon(LucideIcons.x, size: 16, color: Colors.white),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Shown when a deep link or old button opens a feature the admin has switched off.
class FeatureUnavailableScreen extends StatelessWidget {
  const FeatureUnavailableScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(Space.lg),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              const Icon(LucideIcons.circlePause, size: 48, color: AppColors.subtle),
              const SizedBox(height: Space.md),
              Text('Temporarily unavailable', style: Theme.of(context).textTheme.headlineSmall),
              const SizedBox(height: Space.xs),
              const Text('This feature is paused right now. Please try again later or contact support.', style: TextStyle(color: AppColors.muted), textAlign: TextAlign.center),
            ]),
          ),
        ),
      );
}
