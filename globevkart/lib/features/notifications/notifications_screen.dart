import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/tokens.dart';
import '../../core/utils/format.dart';
import '../../data/models/engagement.dart';
import '../../data/providers.dart';
import '../../widgets/paged_view.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';
import 'notification_providers.dart';

/// Bell icon with unread badge; opens the inbox (or login for guests).
class NotificationBell extends ConsumerWidget {
  const NotificationBell({super.key, this.color = Colors.white});
  final Color color;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread = ref.watch(unreadCountProvider).value ?? 0;
    final signedIn = ref.watch(authProvider.select((s) => s.isSignedIn));
    return IconButton(
      tooltip: unread > 0 ? '$unread unread notifications' : 'Notifications',
      onPressed: () => context.push(signedIn ? '/notifications' : '/login?from=/notifications'),
      icon: Badge(
        isLabelVisible: unread > 0,
        backgroundColor: AppColors.accentBright,
        label: Text(unread > 99 ? '99+' : '$unread', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800)),
        child: Icon(LucideIcons.bell, color: color),
      ),
    );
  }
}

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});
  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  final _key = GlobalKey<PagedViewState<AppNotification>>();

  IconData _icon(String type) => switch (type) {
        'enquiry' => LucideIcons.inbox,
        'lead' => LucideIcons.zap,
        'requirement' => LucideIcons.clipboardList,
        'product' => LucideIcons.package,
        'verification' => LucideIcons.badgeCheck,
        'loan' => LucideIcons.landmark,
        'logistics' => LucideIcons.truck,
        _ => LucideIcons.bell,
      };

  Future<void> _open(AppNotification n) async {
    if (!n.read) {
      ref.read(engagementRepoProvider).markRead(n.id).ignore();
      ref.invalidate(unreadCountProvider);
    }
    if (n.link != null && n.link!.startsWith('/')) context.push(appRouteFor(n.link!));
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(engagementRepoProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          TextButton(
            onPressed: () async {
              await repo.markAllRead();
              ref.invalidate(unreadCountProvider);
              _key.currentState?.refresh();
            },
            child: const Text('Mark all read'),
          ),
        ],
      ),
      body: PagedView<AppNotification>(
        key: _key,
        fetch: (page) => repo.notifications(page: page),
        separator: 0,
        padding: const EdgeInsets.only(bottom: Space.xl),
        empty: const EmptyState(title: "You're all caught up", message: 'Enquiries, leads, approvals and booking updates will appear here.'),
        itemBuilder: (_, n, _) => Material(
          color: n.read ? Colors.white : AppColors.accentSoft.withValues(alpha: 0.5),
          child: InkWell(
            onTap: () => _open(n),
            child: Container(
              padding: const EdgeInsets.fromLTRB(Space.gutter, 14, Space.gutter, 14),
              decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.line))),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(color: n.read ? AppColors.surface : Colors.white, borderRadius: BorderRadius.circular(12)),
                  child: Icon(_icon(n.type), size: 19, color: AppColors.navy),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(n.title, style: TextStyle(fontWeight: n.read ? FontWeight.w600 : FontWeight.w800, fontSize: 14.5)),
                    if (n.body.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text(n.body, style: const TextStyle(fontSize: 13, color: AppColors.muted, height: 1.4))),
                    const SizedBox(height: 4),
                    Text(timeAgo(n.createdAt), style: const TextStyle(fontSize: 11.5, color: AppColors.subtle)),
                  ]),
                ),
                if (!n.read) Container(margin: const EdgeInsets.only(top: 6, left: 6), width: 8, height: 8, decoration: const BoxDecoration(color: AppColors.accent, shape: BoxShape.circle)),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
