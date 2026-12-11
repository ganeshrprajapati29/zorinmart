import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/links.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/format.dart';
import '../../core/utils/validators.dart';
import '../../data/models/engagement.dart';
import '../../data/providers.dart';
import '../../widgets/badges.dart';
import '../../widgets/common.dart';
import '../../widgets/form_fields.dart';
import '../../widgets/location_fields.dart';
import '../../widgets/paged_view.dart';
import '../../widgets/states.dart';
import '../auth/auth_controller.dart';

class _Done extends StatelessWidget {
  const _Done({required this.title, required this.text, required this.signedIn});
  final String title;
  final String text;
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
            SvgPicture.asset('assets/illustrations/success.svg', height: 140),
            const SizedBox(height: Space.md),
            Text(title, style: t.headlineMedium, textAlign: TextAlign.center),
            const SizedBox(height: Space.xs),
            Text(text, style: t.bodyLarge?.copyWith(color: AppColors.muted), textAlign: TextAlign.center),
            const Spacer(),
            if (signedIn) SizedBox(width: double.infinity, child: FilledButton(onPressed: () => context.pushReplacement('/account/requests'), child: const Text('Track my requests'))),
            const SizedBox(height: Space.xs),
            SizedBox(width: double.infinity, child: OutlinedButton(onPressed: () => context.go('/home'), child: const Text('Back to home'))),
          ]),
        ),
      ),
    );
  }
}

Widget _errorNotice(ApiException? e) => e == null || e.details.isNotEmpty
    ? const SizedBox.shrink()
    : Padding(padding: const EdgeInsets.only(bottom: Space.md), child: NoticeCard(message: e.message, icon: LucideIcons.circleAlert, color: AppColors.error, background: AppColors.errorSoft));

// ---------------------------------------------------------------- EV loan

class LoanApplyScreen extends ConsumerStatefulWidget {
  const LoanApplyScreen({super.key});
  @override
  ConsumerState<LoanApplyScreen> createState() => _LoanApplyScreenState();
}

class _LoanApplyScreenState extends ConsumerState<LoanApplyScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _email = TextEditingController();
  final _amount = TextEditingController();
  final _business = TextEditingController();
  final _msg = TextEditingController();
  String? _purpose;
  PlaceValue _place = const PlaceValue();
  bool _consent = false;
  bool _busy = false;
  bool _done = false;
  ApiException? _error;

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
    for (final c in [_name, _phone, _email, _amount, _business, _msg]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    if (!_consent) {
      setState(() => _error = const ApiException(message: 'Please give consent to share your details with lending partners.'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(engagementRepoProvider).loanEnquiry(
            name: _name.text.trim(),
            phone: _phone.text.trim(),
            email: _email.text.trim(),
            purpose: _purpose!,
            amount: int.tryParse(_amount.text.trim()),
            businessName: _business.text.trim(),
            city: _place.city!,
            state: _place.state!,
            pincode: _place.pincode,
            message: _msg.text.trim(),
          );
      HapticFeedback.mediumImpact();
      setState(() => _done = true);
    } on ApiException catch (e) {
      setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final opts = ref.watch(formOptionsProvider).value ?? FormOptions.fallback;
    if (_done) return _Done(title: 'Loan enquiry received', text: 'Our finance desk will call you within one working day.', signedIn: ref.watch(authProvider).isSignedIn);
    final e = _error;
    return Scaffold(
      appBar: AppBar(title: const Text('EV loan assistance')),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, Space.xl), children: [
          const NoticeCard(icon: LucideIcons.landmark, message: 'Dealership finance, fleet purchase or customer loans — we connect you with partner banks and NBFCs. Approval and rates are decided by the lender.'),
          const SizedBox(height: Space.lg),
          _errorNotice(e),
          SelectField<String>(label: 'Loan purpose', options: [for (final o in opts.loanPurposes) o.key], display: opts.loanLabel, searchable: false, validator: (v) => v == null ? 'Choose a purpose' : null, onChanged: (v) => setState(() => _purpose = v)),
          _OptionLink(opts.loanPurposes.where((o) => o.key == _purpose).firstOrNull),
          AppTextField(
            label: 'Approximate amount (₹)',
            optional: true,
            controller: _amount,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
            hint: 'e.g. 1500000',
            errorText: e?.fieldError('amount'),
            validator: (v) => (v == null || v.isEmpty) ? null : ((int.tryParse(v) ?? 0) < 10000 ? 'Minimum ₹10,000' : null),
          ),
          AppTextField(label: 'Business name', optional: true, controller: _business, textCapitalization: TextCapitalization.words),
          LocationFields(onChanged: (p) => _place = p),
          AppTextField(label: 'Full name', controller: _name, validator: Validators.name, errorText: e?.fieldError('name'), textCapitalization: TextCapitalization.words),
          PhoneField(controller: _phone, validator: Validators.phone, errorText: e?.fieldError('phone')),
          AppTextField(label: 'Email', optional: true, controller: _email, keyboardType: TextInputType.emailAddress, validator: Validators.optionalEmail),
          AppTextField(label: 'Anything else?', optional: true, controller: _msg, maxLines: 4, maxLength: 2000, hint: 'Vehicle type, number of units, business details…'),
          CheckboxListTile(
            value: _consent,
            onChanged: (v) => setState(() => _consent = v ?? false),
            controlAffinity: ListTileControlAffinity.leading,
            contentPadding: EdgeInsets.zero,
            activeColor: AppColors.accent,
            title: const Text('I consent to ZorinMart sharing these details with its lending partners for loan assistance.', style: TextStyle(fontSize: 13)),
          ),
          const SizedBox(height: Space.sm),
          BusyButton(label: 'Submit loan enquiry', icon: LucideIcons.send, busy: _busy, onPressed: _submit),
        ]),
      ),
    );
  }
}

// ---------------------------------------------------------------- Truck booking

class TruckBookingScreen extends ConsumerStatefulWidget {
  const TruckBookingScreen({super.key});
  @override
  ConsumerState<TruckBookingScreen> createState() => _TruckBookingScreenState();
}

class _TruckBookingScreenState extends ConsumerState<TruckBookingScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _email = TextEditingController();
  final _qty = TextEditingController();
  final _msg = TextEditingController();
  PlaceValue _pickup = const PlaceValue(), _drop = const PlaceValue();
  String? _load;
  DateTime? _date;
  bool _busy = false;
  bool _done = false;
  ApiException? _error;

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
    for (final c in [_name, _phone, _email, _qty, _msg]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, firstDate: now, lastDate: now.add(const Duration(days: 180)), initialDate: _date ?? now);
    if (d != null) setState(() => _date = d);
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(engagementRepoProvider).transportRequest(
            name: _name.text.trim(),
            phone: _phone.text.trim(),
            email: _email.text.trim(),
            pickupCity: _pickup.city!,
            pickupState: _pickup.state!,
            dropCity: _drop.city!,
            dropState: _drop.state!,
            pickupPincode: _pickup.pincode,
            dropPincode: _drop.pincode,
            loadType: _load!,
            quantity: _qty.text.trim(),
            preferredDate: _date,
            message: _msg.text.trim(),
          );
      HapticFeedback.mediumImpact();
      setState(() => _done = true);
    } on ApiException catch (e) {
      setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final opts = ref.watch(formOptionsProvider).value ?? FormOptions.fallback;
    if (_done) return _Done(title: 'Truck booking request received', text: 'We will check truck availability and share a quote shortly.', signedIn: ref.watch(authProvider).isSignedIn);
    final e = _error;
    return Scaffold(
      appBar: AppBar(title: const Text('Book a truck')),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, Space.xl), children: [
          const NoticeCard(icon: LucideIcons.truck, message: 'Move scooters, e-rickshaws, batteries or CKD containers between cities. You will get a quote before anything is booked.'),
          const SizedBox(height: Space.lg),
          _errorNotice(e),
          const _Section('Pickup'),
          LocationFields(labels: const ['Pickup state', 'Pickup city', 'Pickup PIN code'], onChanged: (p) => _pickup = p),
          const _Section('Drop'),
          LocationFields(labels: const ['Drop state', 'Drop city', 'Drop PIN code'], onChanged: (p) => _drop = p),
          const _Section('Load'),
          SelectField<String>(label: 'What are you shipping?', options: [for (final o in opts.loadTypes) o.key], display: opts.loadLabel, searchable: false, validator: (v) => v == null ? 'Choose a load type' : null, onChanged: (v) => setState(() => _load = v)),
          _OptionLink(opts.loadTypes.where((o) => o.key == _load).firstOrNull),
          AppTextField(label: 'Quantity / weight', controller: _qty, hint: 'e.g. 40 scooters or 3 tonnes', validator: (v) => Validators.required(v, 'Quantity'), errorText: e?.fieldError('quantity')),
          const FieldLabel('Pickup date', optional: true),
          Padding(
            padding: const EdgeInsets.only(bottom: Space.md),
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(alignment: Alignment.centerLeft, foregroundColor: AppColors.slate),
              onPressed: _pickDate,
              icon: const Icon(LucideIcons.calendar, size: 18),
              label: Text(_date == null ? 'Choose a date' : formatDate(_date)),
            ),
          ),
          const _Section('Contact'),
          AppTextField(label: 'Full name', controller: _name, validator: Validators.name, errorText: e?.fieldError('name'), textCapitalization: TextCapitalization.words),
          PhoneField(controller: _phone, validator: Validators.phone, errorText: e?.fieldError('phone')),
          AppTextField(label: 'Email', optional: true, controller: _email, keyboardType: TextInputType.emailAddress, validator: Validators.optionalEmail),
          AppTextField(label: 'Notes', optional: true, controller: _msg, maxLines: 3, maxLength: 2000, hint: 'Packaging, loading help, delivery deadline…'),
          BusyButton(label: 'Request truck booking', icon: LucideIcons.send, busy: _busy, onPressed: _submit),
        ]),
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: Space.xs, bottom: Space.sm),
        child: Text(text.toUpperCase(), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.muted, letterSpacing: 0.8)),
      );
}

// ---------------------------------------------------------------- My requests

class MyRequestsScreen extends ConsumerWidget {
  const MyRequestsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final opts = ref.watch(formOptionsProvider).value ?? FormOptions.fallback;
    final repo = ref.watch(engagementRepoProvider);
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(title: const Text('My requests'), bottom: const TabBar(tabs: [Tab(text: 'Truck bookings'), Tab(text: 'EV loans')])),
        body: TabBarView(children: [
          PagedView<TransportRequest>(
            fetch: (page) => repo.myTransport(page: page),
            empty: EmptyState(title: 'No truck bookings yet', message: 'Book a truck for EVs, batteries or CKD containers.', action: () => context.push('/logistics/book'), actionLabel: 'Book a truck'),
            itemBuilder: (_, r, _) => _RequestCard(
              title: '${r.pickupCity} → ${r.dropCity}',
              subtitle: '${opts.loadLabel(r.loadType)} · ${r.quantity}${r.preferredDate != null ? ' · pickup ${formatDate(r.preferredDate)}' : ''}',
              status: kTransportStatus[r.status] ?? r.status,
              tone: r.status == 'delivered' || r.status == 'confirmed' ? Tone.success : r.status == 'cancelled' ? Tone.neutral : Tone.info,
              highlight: r.quoteMinor != null ? 'Quote: ${formatInr(r.quoteMinor)}' : null,
              note: r.adminNote,
              date: r.createdAt,
            ),
          ),
          PagedView<LoanEnquiry>(
            fetch: (page) => repo.myLoans(page: page),
            empty: EmptyState(title: 'No loan enquiries yet', message: 'Get connected with partner lenders for EV finance.', action: () => context.push('/loans/apply'), actionLabel: 'Apply now'),
            itemBuilder: (_, r, _) => _RequestCard(
              title: opts.loanLabel(r.purpose),
              subtitle: '${r.amountMinor != null ? '${formatInr(r.amountMinor)} · ' : ''}${r.city}, ${r.state}',
              status: kLoanStatus[r.status] ?? r.status,
              tone: r.status == 'referred' ? Tone.success : r.status == 'closed' ? Tone.neutral : Tone.info,
              note: r.adminNote,
              date: r.createdAt,
            ),
          ),
        ]),
      ),
    );
  }
}

class _RequestCard extends StatelessWidget {
  const _RequestCard({required this.title, required this.subtitle, required this.status, required this.tone, this.highlight, this.note, this.date});
  final String title;
  final String subtitle;
  final String status;
  final Tone tone;
  final String? highlight;
  final String? note;
  final DateTime? date;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: AppColors.line)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15))), StatusChip(status, tone: tone)]),
          const SizedBox(height: 4),
          Text(subtitle, style: const TextStyle(fontSize: 12.5, color: AppColors.muted)),
          if (highlight != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(highlight!, style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.accentText))),
          if (note != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(note!, style: const TextStyle(fontSize: 13))),
          const SizedBox(height: 6),
          Text('Requested ${timeAgo(date)}', style: const TextStyle(fontSize: 11.5, color: AppColors.subtle)),
        ]),
      );
}

/// Partner link the admin attached to the chosen option (Admin → Form options).
class _OptionLink extends StatelessWidget {
  const _OptionLink(this.option);
  final FormOption? option;
  @override
  Widget build(BuildContext context) {
    final o = option;
    if (o == null || o.link == null) return const SizedBox.shrink();
    return Align(
      alignment: Alignment.centerLeft,
      child: TextButton.icon(
        onPressed: () => openExternal(o.link!),
        icon: const Icon(LucideIcons.externalLink, size: 16),
        label: Text('Know more about ${o.label}'),
      ),
    );
  }
}
