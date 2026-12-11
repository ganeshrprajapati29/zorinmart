import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/constants.dart';
import '../../core/utils/validators.dart';
import '../../data/models/catalog.dart';
import '../../data/providers.dart';
import '../../widgets/common.dart';
import '../../widgets/form_fields.dart';
import '../../widgets/location_fields.dart';
import '../../widgets/icon_map.dart';
import '../auth/auth_controller.dart';

/// "Post RFQ" tab: explains the flow and starts the wizard.
class RfqLandingScreen extends ConsumerWidget {
  const RfqLandingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    final home = ref.watch(homeProvider).value;
    final user = ref.watch(authProvider).user;
    final cats = ref.watch(categoriesProvider).value ?? const <Category>[];

    return Scaffold(
      appBar: AppBar(title: const Text('Post a Requirement')),
      body: ListView(padding: const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, Space.xl), children: [
        Container(
          padding: const EdgeInsets.all(Space.lg),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.xl),
            gradient: AppGradients.brand,
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Tell us what you need.', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800, height: 1.2)),
            const Text('Let suppliers come to you.', style: TextStyle(color: Color(0xFF8EF0A6), fontSize: 22, fontWeight: FontWeight.w800, height: 1.2)),
            const SizedBox(height: Space.md),
            for (final b in home?.rfqBenefits ?? const <IconText>[])
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Icon(lucideByName(b.icon), size: 17, color: const Color(0xFF8CE0B0)),
                  const SizedBox(width: 8),
                  Expanded(child: Text(b.title, style: const TextStyle(color: Color(0xFFE1E8FA), fontSize: 13, height: 1.4))),
                ]),
              ),
            const SizedBox(height: Space.sm),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(onPressed: () => context.push('/rfq/new'), icon: const Icon(LucideIcons.clipboardList, size: 18), label: const Text('Start — takes 1 minute')),
            ),
          ]),
        ),
        const SizedBox(height: Space.lg),
        Text('Quick start by category', style: t.titleMedium),
        const SizedBox(height: Space.sm),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final c in cats)
            ActionChip(
              avatar: Icon(categoryIcon(c.slug, c.icon), size: 16, color: AppColors.accentText),
              label: Text(c.name),
              onPressed: () => context.push(Uri(path: '/rfq/new', queryParameters: {'category': c.id}).toString()),
            ),
        ]),
        const SizedBox(height: Space.lg),
        if (user != null)
          ListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
            tileColor: Colors.white,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: const BorderSide(color: AppColors.line)),
            leading: const Icon(LucideIcons.listChecks, color: AppColors.navy),
            title: const Text('My requirements', style: TextStyle(fontWeight: FontWeight.w700)),
            subtitle: const Text('Track status and close fulfilled requests'),
            trailing: const Icon(LucideIcons.chevronRight),
            onTap: () => context.push('/buyer/requirements'),
          )
        else
          const NoticeCard(
            title: 'Tip',
            message: 'Sign in before posting to track responses and quotations from your dashboard. Guests can post too — verify your mobile later to link it.',
          ),
      ]),
    );
  }
}

/// Three-step RFQ wizard → review → `POST /requirements`.
class RfqWizardScreen extends ConsumerStatefulWidget {
  const RfqWizardScreen({super.key, this.initialTitle, this.initialCategoryId, this.source = 'wizard'});
  final String? initialTitle;
  final String? initialCategoryId;
  final String source;
  @override
  ConsumerState<RfqWizardScreen> createState() => _RfqWizardScreenState();
}

class _RfqWizardScreenState extends ConsumerState<RfqWizardScreen> {
  final _keys = [GlobalKey<FormState>(), GlobalKey<FormState>(), GlobalKey<FormState>()];
  int _step = 0;
  late final _title = TextEditingController(text: widget.initialTitle ?? '');
  final _qty = TextEditingController(text: '10');
  final _msg = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _email = TextEditingController();
  Category? _category;
  String _unit = 'Piece';
  String? _state;
  String? _city;
  String? _pincode;
  bool _busy = false;
  ApiException? _error;
  ({String id, bool duplicate})? _result;

  @override
  void initState() {
    super.initState();
    final u = ref.read(authProvider).user;
    _name.text = u?.name ?? '';
    _phone.text = u?.phone ?? '';
    _email.text = u?.email ?? '';
  }

  @override
  void dispose() {
    for (final c in [_title, _qty, _msg, _name, _phone, _email]) {
      c.dispose();
    }
    super.dispose();
  }

  static const _titles = ['What do you need?', 'Delivery location', 'Your contact details', 'Review & submit'];

  void _next() {
    if (_step < 3 && !_keys[_step].currentState!.validate()) return;
    HapticFeedback.selectionClick();
    setState(() => _step++);
  }

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await ref.read(formsRepoProvider).postRequirement(
            title: _title.text.trim(),
            categoryId: _category?.id,
            name: _name.text.trim(),
            phone: _phone.text.trim(),
            email: _email.text.trim(),
            quantity: int.parse(_qty.text),
            unit: _unit,
            state: _state!,
            city: _city!,
            pincode: _pincode,
            message: _msg.text.trim(),
            source: widget.source == 'product-page' ? 'product-page' : 'wizard',
          );
      HapticFeedback.mediumImpact();
      setState(() => _result = r);
    } on ApiException catch (e) {
      setState(() {
        _error = e;
        // Jump back to the step that holds the first invalid field.
        final path = e.details.isEmpty ? null : e.details.first.path;
        if (['title', 'quantity', 'unit', 'categoryId'].contains(path)) _step = 0;
        if (['state', 'city', 'message'].contains(path)) _step = 1;
        if (['name', 'phone', 'email'].contains(path)) _step = 2;
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_result != null) return _Success(duplicate: _result!.duplicate, signedIn: ref.watch(authProvider).isSignedIn);
    final cats = ref.watch(categoriesProvider).value ?? const <Category>[];
    _category ??= widget.initialCategoryId == null ? null : cats.where((c) => c.id == widget.initialCategoryId).firstOrNull;

    return PopScope(
      canPop: _step == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _step--);
      },
      child: Scaffold(
        appBar: AppBar(title: Text(_titles[_step])),
        body: Column(children: [
          _StepBar(step: _step),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, Space.lg),
              child: AnimatedSwitcher(duration: const Duration(milliseconds: 180), child: KeyedSubtree(key: ValueKey(_step), child: _body(cats))),
            ),
          ),
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(Space.gutter, 10, Space.gutter, 10),
              decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: AppColors.line))),
              child: Row(children: [
                if (_step > 0) ...[
                  Expanded(child: OutlinedButton(onPressed: _busy ? null : () => setState(() => _step--), child: const Text('Back'))),
                  const SizedBox(width: 10),
                ],
                Expanded(
                  flex: 2,
                  child: _step < 3
                      ? FilledButton(onPressed: _next, child: const Text('Continue'))
                      : BusyButton(label: 'Submit', icon: LucideIcons.send, busy: _busy, onPressed: _submit),
                ),
              ]),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _body(List<Category> cats) {
    final err = _error;
    switch (_step) {
      case 0:
        return Form(
          key: _keys[0],
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            AppTextField(
              label: 'Product or service',
              controller: _title,
              hint: 'e.g. 50 branded water bottles for an office',
              maxLength: 160,
              textCapitalization: TextCapitalization.sentences,
              errorText: err?.fieldError('title'),
              validator: (v) => Validators.minLength(v, 3, 'Tell us what product or service you need'),
            ),
            SelectField<Category>(
              label: 'Category',
              optional: true,
              hint: 'Choose a category',
              options: cats,
              display: (c) => c.name,
              initialValue: _category,
              searchable: false,
              onChanged: (c) => _category = c,
            ),
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(flex: 3, child: QuantityStepper(controller: _qty)),
              const SizedBox(width: 10),
              Expanded(
                flex: 2,
                child: SelectField<String>(label: 'Unit', options: kUnits, display: (u) => u, initialValue: _unit, searchable: false, onChanged: (u) => _unit = u ?? 'Piece'),
              ),
            ]),
          ]),
        );
      case 1:
        return Form(
          key: _keys[1],
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            LocationFields(
              labels: const ['Delivery state', 'Delivery city', 'Delivery PIN code'],
              initial: PlaceValue(state: _state, city: _city, pincode: _pincode),
              onChanged: (p) {
                _state = p.state;
                _city = p.city;
                _pincode = p.pincode;
              },
            ),
            AppTextField(
              label: 'Additional details',
              optional: true,
              controller: _msg,
              maxLines: 4,
              maxLength: 2000,
              hint: 'Specifications, budget, delivery timeline, brand preference…',
            ),
          ]),
        );
      case 2:
        return Form(
          key: _keys[2],
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            AppTextField(label: 'Full name', controller: _name, validator: Validators.name, errorText: err?.fieldError('name'), autofillHints: const [AutofillHints.name], textCapitalization: TextCapitalization.words),
            PhoneField(controller: _phone, validator: Validators.phone, errorText: err?.fieldError('phone')),
            AppTextField(label: 'Email', optional: true, controller: _email, validator: Validators.optionalEmail, keyboardType: TextInputType.emailAddress, autofillHints: const [AutofillHints.email]),
            const NoticeCard(
              icon: LucideIcons.shieldCheck,
              color: AppColors.success,
              background: AppColors.successSoft,
              message: 'Your number is shared only with matched suppliers after our team reviews the requirement.',
            ),
          ]),
        );
      default:
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (err != null && err.details.isEmpty) ...[
            NoticeCard(message: err.message, icon: LucideIcons.circleAlert, color: AppColors.error, background: AppColors.errorSoft),
            const SizedBox(height: Space.md),
          ],
          _ReviewCard(title: 'Requirement', onEdit: () => setState(() => _step = 0), rows: [
            ('Product', _title.text.trim()),
            ('Category', _category?.name ?? 'Not specified'),
            ('Quantity', '${_qty.text} $_unit'),
          ]),
          _ReviewCard(title: 'Delivery', onEdit: () => setState(() => _step = 1), rows: [
            ('Location', [_city, _state, _pincode].whereType<String>().join(', ')),
            if (_msg.text.trim().isNotEmpty) ('Details', _msg.text.trim()),
          ]),
          _ReviewCard(title: 'Contact', onEdit: () => setState(() => _step = 2), rows: [
            ('Name', _name.text.trim()),
            ('Mobile', '+91 ${_phone.text.trim()}'),
            if (_email.text.trim().isNotEmpty) ('Email', _email.text.trim()),
          ]),
          const Text('By submitting you agree to be contacted by matched suppliers about this requirement.', style: TextStyle(fontSize: 12, color: AppColors.muted)),
        ]);
    }
  }
}

class _StepBar extends StatelessWidget {
  const _StepBar({required this.step});
  final int step;
  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Step ${step + 1} of 4',
        child: Container(
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(Space.gutter, 4, Space.gutter, 12),
          child: Row(children: [
            for (var i = 0; i < 4; i++) ...[
              Expanded(
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 250),
                  height: 5,
                  decoration: BoxDecoration(color: i <= step ? AppColors.accent : AppColors.line, borderRadius: BorderRadius.circular(3)),
                ),
              ),
              if (i < 3) const SizedBox(width: 6),
            ],
          ]),
        ),
      );
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard({required this.title, required this.rows, required this.onEdit});
  final String title;
  final List<(String, String)> rows;
  final VoidCallback onEdit;
  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: Space.sm),
        padding: const EdgeInsets.fromLTRB(14, 6, 6, 12),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15))),
            TextButton(onPressed: onEdit, child: const Text('Edit')),
          ]),
          for (final (k, v) in rows)
            Padding(
              padding: const EdgeInsets.only(top: 6, right: 8),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                SizedBox(width: 92, child: Text(k, style: const TextStyle(color: AppColors.muted, fontSize: 13.5))),
                Expanded(child: Text(v, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5))),
              ]),
            ),
        ]),
      );
}

class _Success extends StatelessWidget {
  const _Success({required this.duplicate, required this.signedIn});
  final bool duplicate;
  final bool signedIn;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(Space.lg),
          child: Column(children: [
            const Spacer(),
            SvgPicture.asset('assets/illustrations/success.svg', height: 150),
            const SizedBox(height: Space.md),
            Text(duplicate ? 'Already received' : 'Requirement submitted', style: t.headlineMedium, textAlign: TextAlign.center),
            const SizedBox(height: Space.xs),
            Text(
              duplicate
                  ? 'We already have this requirement from a few minutes ago — no need to send it again.'
                  : 'Our team reviews new requirements and shares them with matching suppliers. Expect calls or quotes soon.',
              style: t.bodyLarge?.copyWith(color: AppColors.muted),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: Space.lg),
            const _Timeline(),
            const Spacer(),
            if (signedIn)
              SizedBox(width: double.infinity, child: FilledButton(onPressed: () => context.pushReplacement('/buyer/requirements'), child: const Text('Track my requirements')))
            else
              SizedBox(width: double.infinity, child: FilledButton(onPressed: () => context.pushReplacement('/register?role=buyer'), child: const Text('Create account to track'))),
            const SizedBox(height: Space.xs),
            SizedBox(width: double.infinity, child: OutlinedButton(onPressed: () => context.go('/home'), child: const Text('Back to home'))),
          ]),
        ),
      ),
    );
  }
}

class _Timeline extends StatelessWidget {
  const _Timeline();
  @override
  Widget build(BuildContext context) {
    const steps = [('Submitted', true), ('Reviewed by ZorinMart', false), ('Shared with matching suppliers', false), ('Quotes & calls', false)];
    return Column(children: [
      for (final (label, done) in steps)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 5),
          child: Row(children: [
            Icon(done ? LucideIcons.circleCheck : LucideIcons.circle, size: 18, color: done ? AppColors.success : AppColors.subtle),
            const SizedBox(width: 10),
            Text(label, style: TextStyle(fontWeight: done ? FontWeight.w700 : FontWeight.w500, color: done ? AppColors.slate : AppColors.muted)),
          ]),
        ),
    ]);
  }
}
