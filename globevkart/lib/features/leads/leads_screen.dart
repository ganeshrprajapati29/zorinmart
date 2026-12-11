import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../data/models/json.dart';
import '../../data/providers.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';

class MemberLeadPage {
  const MemberLeadPage(this.leads, this.membership);
  final Paged<Json> leads;
  final Json membership;
}

/// (page, view) — view is 'all' or 'unlocked'.
final memberLeadsProvider = FutureProvider.autoDispose.family<MemberLeadPage, (int, String)>((ref, args) async {
  ref.watch(authProvider.select((state) => state.user?.id));
  final api = ref.watch(apiClientProvider);
  final leads = await api.getPage<Json>('/leads', query: {'page': args.$1, 'limit': 20, 'view': args.$2}, item: asJson);
  final membership = await api.get<Json>('/membership', parse: asJson);
  return MemberLeadPage(leads, membership);
});

class MemberLeadsScreen extends ConsumerStatefulWidget {
  const MemberLeadsScreen({super.key});
  @override
  ConsumerState<MemberLeadsScreen> createState() => _MemberLeadsScreenState();
}

class _MemberLeadsScreenState extends ConsumerState<MemberLeadsScreen> {
  int page = 1;
  String view = 'all';
  String? busy;

  (int, String) get _key => (page, view);

  Future<void> _buy(Json lead, int remaining) async {
    if (remaining <= 0) {
      context.push('/plans');
      return;
    }
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Buy this lead?'),
        content: Text('1 of your $remaining remaining leads will be used. You will see the customer\'s name and number.'),
        actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Buy lead'))],
      ),
    );
    if (ok != true) return;
    setState(() => busy = idOf(lead));
    try {
      await ref.read(apiClientProvider).post<Json>('/leads/${idOf(lead)}/unlock', parse: asJson);
      ref.invalidate(memberLeadsProvider);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Lead bought — name and number are visible now')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e is ApiException ? e.message : 'Could not buy the lead. Please retry.')));
    } finally {
      if (mounted) setState(() => busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final result = ref.watch(memberLeadsProvider(_key));
    return Scaffold(
      appBar: AppBar(title: const Text('Leads & plan'), actions: [IconButton(onPressed: () => ref.invalidate(memberLeadsProvider(_key)), icon: const Icon(Icons.refresh), tooltip: 'Refresh')]),
      body: result.when(
        loading: () => const ListSkeleton(),
        error: (error, _) => ErrorState(error: error, onRetry: () => ref.invalidate(memberLeadsProvider(_key))),
        data: (data) {
          final m = data.membership;
          final plan = asJson(m['plan']);
          final quota = asJson(plan['leadQuota']);
          final remaining = intOf(m['remaining']);
          return RefreshIndicator(
            onRefresh: () => ref.refresh(memberLeadsProvider(_key).future),
            child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.all(Space.gutter), children: [
              Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(str(plan['name'], 'No active plan'), style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 8),
                Text('${intOf(m['quota'])} leads / ${str(quota['period'], 'term')}'),
                Text('${intOf(m['allocated'])} bought · $remaining left to buy', style: const TextStyle(fontWeight: FontWeight.w700)),
                if (m['resetsAt'] != null) Text('Allowance resets: ${str(m['resetsAt']).split('T').first}', style: const TextStyle(color: AppColors.muted, fontSize: 12)),
                TextButton(onPressed: () => context.push('/plans'), child: const Text('Upgrade plan')),
              ]))),
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Text('Read every requirement for free. Name and number stay hidden until you buy the lead.', style: TextStyle(color: AppColors.muted, fontSize: 12.5)),
              ),
              Wrap(spacing: 8, children: [
                for (final (k, l) in [('all', 'All leads'), ('unlocked', 'My bought leads')])
                  ChoiceChip(label: Text(l), selected: view == k, onSelected: (_) => setState(() {
                        view = k;
                        page = 1;
                      })),
              ]),
              const SizedBox(height: 8),
              if (data.leads.items.isEmpty)
                EmptyState(compact: true, title: view == 'unlocked' ? 'No bought leads yet' : 'No leads right now', message: view == 'unlocked' ? 'Open "All leads" and tap Buy lead.' : 'New requirements in your categories appear here once approved.'),
              for (final lead in data.leads.items) _LeadCard(lead: lead, busy: busy == idOf(lead), remaining: remaining, onBuy: () => _buy(lead, remaining)),
              Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                TextButton(onPressed: page > 1 ? () => setState(() => page -= 1) : null, child: const Text('Previous')),
                Text('Page $page / ${data.leads.totalPages}'),
                TextButton(onPressed: data.leads.hasNextPage ? () => setState(() => page += 1) : null, child: const Text('Next')),
              ]),
            ]),
          );
        },
      ),
    );
  }
}

class _LeadCard extends StatelessWidget {
  const _LeadCard({required this.lead, required this.busy, required this.remaining, required this.onBuy});
  final Json lead;
  final bool busy;
  final int remaining;
  final VoidCallback onBuy;
  @override
  Widget build(BuildContext context) {
    final contact = asJson(lead['contact']);
    final unlocked = lead['unlocked'] == true;
    final phone = str(contact['phone']);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(str(lead['title']), style: Theme.of(context).textTheme.titleMedium)),
            if (unlocked) const Chip(label: Text('Bought'), visualDensity: VisualDensity.compact),
          ]),
          Text('${str(asJson(lead['categoryId'])['name'], 'General')} · ${[str(lead['city']), str(lead['state'])].where((x) => x.isNotEmpty).join(', ')} · ${intOf(lead['quantity'])} ${str(lead['unit'])}', style: const TextStyle(color: AppColors.muted)),
          if (str(lead['message']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(str(lead['message']))),
          const SizedBox(height: 8),
          Text(str(contact['name'], '—'), style: const TextStyle(fontWeight: FontWeight.w700)),
          if (unlocked && phone.isNotEmpty)
            Wrap(spacing: 8, children: [
              FilledButton.icon(onPressed: () => launchUrl(Uri(scheme: 'tel', path: '+91$phone')), icon: const Icon(LucideIcons.phone, size: 16), label: Text('+91 $phone')),
              OutlinedButton.icon(onPressed: () => launchUrl(Uri.parse('https://wa.me/91$phone'), mode: LaunchMode.externalApplication), icon: const Icon(LucideIcons.messageCircle, size: 16), label: const Text('WhatsApp')),
            ])
          else ...[
            Row(children: [const Icon(LucideIcons.lock, size: 15, color: AppColors.muted), const SizedBox(width: 4), Text('+91 $phone', style: const TextStyle(color: AppColors.muted))]),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: busy ? null : onBuy,
                icon: const Icon(LucideIcons.shoppingCart, size: 18),
                label: Text(remaining > 0 ? 'Buy lead — see name & number' : 'Upgrade plan to buy'),
              ),
            ),
          ],
          if (unlocked && str(contact['email']).isNotEmpty) TextButton(onPressed: () => launchUrl(Uri(scheme: 'mailto', path: str(contact['email']))), child: Text(str(contact['email']))),
        ]),
      ),
    );
  }
}
