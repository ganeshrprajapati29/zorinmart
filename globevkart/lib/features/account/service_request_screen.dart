import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/validators.dart';
import '../../data/providers.dart';
import '../../widgets/common.dart';
import '../../widgets/form_fields.dart';
import '../auth/auth_controller.dart';

class _Field {
  const _Field(this.label, {this.options, this.hint, this.required = true, this.number = false});
  final String label;
  final List<String>? options;
  final String? hint;
  final bool required;
  final bool number;
}

class _Topic {
  const _Topic({required this.apiTopic, required this.title, required this.intro, required this.icon, this.subject, this.fields = const [], this.disclaimer, this.messageHint = 'Anything else we should know?', this.messageRequired = false});
  final String apiTopic;
  final String title;
  final String intro;
  final IconData icon;
  final String? subject;
  final List<_Field> fields;
  final String? disclaimer;
  final String messageHint;
  final bool messageRequired;
}

const _vehicleLoads = ['Electric scooters', 'E-rickshaws', 'L5 cargo vehicles', 'CKD container', 'Batteries / parts', 'Other'];

/// Business-service requests stored server-side as contact requests with a topic (see API_GAP_REPORT.md —
/// dedicated logistics/loan/service modules replace this without changing the screens' purpose).
final _topics = <String, _Topic>{
  'logistics': _Topic(
    apiTopic: 'logistics',
    title: 'Book a truck',
    subject: 'Truck booking request',
    icon: LucideIcons.truck,
    intro: 'Move EVs, batteries or CKD containers between cities. Our logistics desk confirms truck availability and price.',
    fields: [
      _Field('Pickup city', hint: 'e.g. Ludhiana'),
      _Field('Drop city', hint: 'e.g. Patna'),
      const _Field('Load type', options: _vehicleLoads),
      const _Field('Quantity / weight', hint: 'e.g. 40 scooters or 2 tonnes'),
      const _Field('Preferred pickup date', hint: 'e.g. 25 Oct', required: false),
    ],
    disclaimer: 'This is a booking request, not a confirmed booking. Live GPS tracking is not offered.',
  ),
  'loans': const _Topic(
    apiTopic: 'loans',
    title: 'EV loan assistance',
    subject: 'EV loan enquiry',
    icon: LucideIcons.landmark,
    intro: 'Get connected with partner lenders for dealership working capital, fleet or vehicle loans.',
    fields: [
      _Field('Loan purpose', options: ['Dealership working capital', 'Fleet purchase', 'Vehicle loan for customers', 'Manufacturing expansion', 'Other']),
      _Field('Approximate amount (₹)', number: true, hint: 'e.g. 1500000'),
      _Field('City', hint: 'Your business city'),
    ],
    disclaimer: 'ZorinMart only refers your enquiry. Loan approval, rates and terms are decided by the lender.',
  ),
  'dealership': const _Topic(
    apiTopic: 'general',
    title: 'Apply for dealership',
    subject: 'Dealership application',
    icon: LucideIcons.handshake,
    intro: 'Tell us the EV brands or categories you want to represent and where. We connect you with OEMs appointing dealers.',
    fields: [
      _Field('Interested category', options: ['Electric scooters', 'E-rickshaws', 'L5 cargo vehicles', 'Batteries', 'Chargers', 'Spare parts', 'Multiple']),
      _Field('City & state', hint: 'e.g. Indore, Madhya Pradesh'),
      _Field('Investment capacity', options: ['Under ₹5 lakh', '₹5–15 lakh', '₹15–50 lakh', 'Above ₹50 lakh']),
      _Field('Existing showroom?', options: ['Yes', 'No', 'Planning one']),
    ],
  ),
  'services': const _Topic(
    apiTopic: 'services',
    title: 'Business services',
    subject: 'Service enquiry',
    icon: LucideIcons.briefcase,
    intro: 'Digital marketing, legal & compliance, homologation support and more for EV businesses.',
    fields: [
      _Field('Service needed', options: ['Digital marketing', 'Legal & compliance', 'Homologation / certification', 'Dealer network development', 'Branding & design', 'Other']),
    ],
    messageRequired: true,
    messageHint: 'Describe what you need',
  ),
  'advertise': const _Topic(apiTopic: 'advertise', title: 'Advertise with us', subject: 'Advertising enquiry', icon: LucideIcons.megaphone, intro: 'Banners, featured listings and promotions for EV brands.', messageRequired: true, messageHint: 'Which products or campaign?'),
  'plans': const _Topic(apiTopic: 'advertise', title: 'Talk to sales', subject: 'Seller plan enquiry', icon: LucideIcons.gem, intro: 'Questions about seller plans, lead quotas or pricing? Our team will call you.', messageRequired: true, messageHint: 'Which plan are you interested in?'),
  'listing': const _Topic(apiTopic: 'support', title: 'Product listing request', subject: 'Product listing request', icon: LucideIcons.packagePlus, intro: 'Share your catalogue details and our team will list your products.', messageRequired: true, messageHint: 'Products, prices, MOQ and a link to your catalogue'),
  'support': const _Topic(apiTopic: 'support', title: 'Contact support', icon: LucideIcons.headphones, intro: 'We usually reply within one working day (Mon–Sat, 10:00–19:00 IST).', messageRequired: true, messageHint: 'How can we help?'),
  'report': const _Topic(apiTopic: 'support', title: 'Report a problem', icon: LucideIcons.flag, intro: 'Report a misleading listing, spam or abuse. Reports are reviewed by our moderation team.', messageRequired: true, messageHint: 'What is wrong?'),
  'logistics-partner': const _Topic(
    apiTopic: 'logistics',
    title: 'Become a logistics partner',
    subject: 'Logistics partner application',
    icon: LucideIcons.truck,
    intro: 'Fleet owners and transporters can apply to carry EV and CKD shipments for marketplace businesses.',
    fields: [_Field('Fleet size', options: ['1–5 trucks', '6–20 trucks', '21–100 trucks', '100+ trucks']), _Field('Operating states', hint: 'e.g. Punjab, Haryana, Delhi')],
  ),
  'services-partner': const _Topic(
    apiTopic: 'services',
    title: 'Become a service provider',
    subject: 'Service provider application',
    icon: LucideIcons.briefcase,
    intro: 'Lenders, marketers, legal and compliance experts can apply to serve EV businesses on ZorinMart.',
    fields: [_Field('Service offered', options: ['EV finance / loans', 'Digital marketing', 'Legal & compliance', 'Certification', 'Other'])],
  ),
  'delete-account': const _Topic(
    apiTopic: 'support',
    title: 'Delete my account',
    subject: 'Account deletion request',
    icon: LucideIcons.userX,
    intro: 'We will verify the request and permanently delete your account and personal data within 30 days, except records we must keep by law (e.g. tax invoices).',
    messageHint: 'Reason (optional)',
  ),
};

class ServiceRequestScreen extends ConsumerStatefulWidget {
  const ServiceRequestScreen({super.key, required this.topic, this.subject});
  final String topic;
  final String? subject;
  @override
  ConsumerState<ServiceRequestScreen> createState() => _ServiceRequestScreenState();
}

class _ServiceRequestScreenState extends ConsumerState<ServiceRequestScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _msg = TextEditingController();
  final Map<String, TextEditingController> _text = {};
  final Map<String, String?> _choice = {};
  bool _busy = false;
  bool _done = false;
  ApiException? _error;

  _Topic get _t => _topics[widget.topic] ?? _topics['support']!;

  @override
  void initState() {
    super.initState();
    final u = ref.read(authProvider).user;
    _name.text = u?.name ?? '';
    _email.text = u?.email ?? '';
    _phone.text = u?.phone ?? '';
    for (final f in _t.fields) {
      if (f.options == null) _text[f.label] = TextEditingController();
    }
  }

  @override
  void dispose() {
    for (final c in [_name, _email, _phone, _msg, ..._text.values]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final details = [
      for (final f in _t.fields)
        if ((f.options == null ? _text[f.label]!.text.trim() : _choice[f.label] ?? '').isNotEmpty) '${f.label}: ${f.options == null ? _text[f.label]!.text.trim() : _choice[f.label]}',
    ];
    final message = [...details, if (_msg.text.trim().isNotEmpty) _msg.text.trim()].join('\n');
    try {
      await ref.read(formsRepoProvider).contact(
            topic: _t.apiTopic,
            name: _name.text.trim(),
            email: _email.text.trim(),
            phone: _phone.text.trim(),
            subject: widget.subject ?? _t.subject,
            message: message.length < 10 ? '$message (${_t.title})' : message,
          );
      if (mounted) setState(() => _done = true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final topic = _t;
    if (_done) {
      return Scaffold(
        appBar: AppBar(),
        body: Padding(
          padding: const EdgeInsets.all(Space.lg),
          child: Column(children: [
            const Spacer(),
            SvgPicture.asset('assets/illustrations/success.svg', height: 140),
            const SizedBox(height: Space.md),
            Text('Request received', style: t.headlineMedium),
            const SizedBox(height: Space.xs),
            Text('Our team will contact you at ${_email.text.trim()}${_phone.text.isNotEmpty ? ' or +91 ${_phone.text.trim()}' : ''}.', style: t.bodyLarge?.copyWith(color: AppColors.muted), textAlign: TextAlign.center),
            const Spacer(),
            SizedBox(width: double.infinity, child: FilledButton(onPressed: () => context.go('/home'), child: const Text('Back to home'))),
          ]),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(title: Text(topic.title)),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, Space.xl), children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(width: 48, height: 48, decoration: BoxDecoration(color: AppColors.accentSoft, borderRadius: BorderRadius.circular(14)), child: Icon(topic.icon, color: AppColors.accentText)),
            const SizedBox(width: 12),
            Expanded(child: Text(topic.intro, style: t.bodyMedium?.copyWith(color: AppColors.muted, height: 1.5))),
          ]),
          const SizedBox(height: Space.lg),
          if (_error != null && _error!.details.isEmpty) ...[
            NoticeCard(message: _error!.message, icon: LucideIcons.circleAlert, color: AppColors.error, background: AppColors.errorSoft),
            const SizedBox(height: Space.md),
          ],
          for (final f in topic.fields)
            if (f.options != null)
              SelectField<String>(
                label: f.label,
                options: f.options!,
                display: (s) => s,
                searchable: false,
                optional: !f.required,
                validator: f.required ? (v) => v == null ? 'Select an option' : null : null,
                onChanged: (v) => _choice[f.label] = v,
              )
            else
              AppTextField(
                label: f.label,
                controller: _text[f.label],
                hint: f.hint,
                optional: !f.required,
                keyboardType: f.number ? TextInputType.number : TextInputType.text,
                textCapitalization: TextCapitalization.words,
                validator: f.required ? (v) => Validators.required(v, f.label) : null,
              ),
          AppTextField(label: 'Your name', controller: _name, validator: Validators.name, errorText: _error?.fieldError('name'), textCapitalization: TextCapitalization.words, autofillHints: const [AutofillHints.name]),
          AppTextField(label: 'Email', controller: _email, keyboardType: TextInputType.emailAddress, validator: Validators.email, errorText: _error?.fieldError('email'), autofillHints: const [AutofillHints.email]),
          PhoneField(controller: _phone, validator: (v) => (v == null || v.isEmpty) ? null : Validators.phone(v), label: 'Mobile number (optional)'),
          AppTextField(
            label: topic.messageRequired ? 'Message' : 'Message',
            optional: !topic.messageRequired,
            controller: _msg,
            maxLines: 4,
            maxLength: 4000,
            hint: topic.messageHint,
            errorText: _error?.fieldError('message'),
            validator: topic.messageRequired ? (v) => Validators.minLength(v, 10, 'Please add a few more details (min 10 characters)') : null,
          ),
          if (topic.disclaimer != null) ...[
            NoticeCard(message: topic.disclaimer!, icon: LucideIcons.info, color: AppColors.warning, background: AppColors.warningSoft),
            const SizedBox(height: Space.md),
          ],
          BusyButton(
            label: widget.topic == 'delete-account' ? 'Submit deletion request' : 'Submit request',
            color: widget.topic == 'delete-account' ? AppColors.error : null,
            busy: _busy,
            onPressed: _submit,
          ),
        ]),
      ),
    );
  }
}

