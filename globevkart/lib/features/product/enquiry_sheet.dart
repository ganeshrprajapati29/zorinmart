import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/validators.dart';
import '../../data/models/catalog.dart';
import '../../data/providers.dart';
import '../../widgets/common.dart';
import '../../widgets/form_fields.dart';
import '../../widgets/net_image.dart';
import '../auth/auth_controller.dart';

/// Opens the "Send Enquiry" sheet for a product or a supplier.
Future<void> showEnquirySheet(BuildContext context, {ProductSummary? product, String? sellerSlug, String? sellerName}) {
  return showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => EnquirySheet(product: product, sellerSlug: sellerSlug, sellerName: sellerName),
  );
}

class EnquirySheet extends ConsumerStatefulWidget {
  const EnquirySheet({super.key, this.product, this.sellerSlug, this.sellerName});
  final ProductSummary? product;
  final String? sellerSlug;
  final String? sellerName;
  @override
  ConsumerState<EnquirySheet> createState() => _EnquirySheetState();
}

class _EnquirySheetState extends ConsumerState<EnquirySheet> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController();
  late final _phone = TextEditingController();
  late final _email = TextEditingController();
  late final _qty = TextEditingController();
  late final _msg = TextEditingController();
  bool _busy = false;
  bool _sent = false;
  ApiException? _error;

  @override
  void initState() {
    super.initState();
    final user = ref.read(authProvider).user;
    _name.text = user?.name ?? '';
    _phone.text = user?.phone ?? '';
    _email.text = user?.email ?? '';
    final p = widget.product;
    _qty.text = '${p?.moq ?? 1}';
    _msg.text = p != null
        ? 'Hi, I am interested in ${p.title}. Please share your best price, delivery time and dealer terms.'
        : 'Hi, I have a question about this product.';
  }

  @override
  void dispose() {
    for (final c in [_name, _phone, _email, _qty, _msg]) {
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
    try {
      await ref.read(formsRepoProvider).sendEnquiry(
            productId: widget.product?.id,
            sellerSlug: widget.product == null ? widget.sellerSlug : null,
            name: _name.text.trim(),
            phone: _phone.text.trim(),
            email: _email.text.trim(),
            quantity: int.tryParse(_qty.text),
            message: _msg.text.trim(),
          );
      HapticFeedback.mediumImpact();
      if (mounted) setState(() => _sent = true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final p = widget.product;
    final supplier = p?.seller?.name ?? widget.sellerName ?? 'the supplier';

    if (_sent) {
      return Padding(
        padding: EdgeInsets.fromLTRB(Space.lg, 0, Space.lg, Space.lg + MediaQuery.paddingOf(context).bottom),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          SvgPicture.asset('assets/illustrations/success.svg', height: 120),
          const SizedBox(height: Space.sm),
          Text('Enquiry sent', style: t.headlineSmall),
          const SizedBox(height: Space.xs),
          Text('$supplier will contact you on +91 ${_phone.text}. Want quotes from more suppliers?',
              style: t.bodyMedium?.copyWith(color: AppColors.muted), textAlign: TextAlign.center),
          const SizedBox(height: Space.lg),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: () {
                Navigator.pop(context);
                context.push(Uri(path: '/rfq/new', queryParameters: {if (p != null) 'title': p.title, 'source': 'product-page'}).toString());
              },
              child: const Text('Post a requirement'),
            ),
          ),
          const SizedBox(height: Space.xs),
          SizedBox(width: double.infinity, child: OutlinedButton(onPressed: () => Navigator.pop(context), child: const Text('Done'))),
        ]),
      );
    }

    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.gutter, Space.lg),
        child: Form(
          key: _form,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Send Enquiry', style: t.headlineSmall),
            const SizedBox(height: Space.sm),
            if (p != null)
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(Radii.md)),
                child: Row(children: [
                  SizedBox(width: 52, height: 44, child: ClipRRect(borderRadius: BorderRadius.circular(8), child: NetImage(p.image.url, fit: BoxFit.cover))),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                      Text(supplier, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                    ]),
                  ),
                ]),
              )
            else
              Text('To $supplier', style: t.bodyMedium?.copyWith(color: AppColors.muted)),
            const SizedBox(height: Space.md),
            if (_error != null && _error!.details.isEmpty) ...[
              NoticeCard(message: _error!.message, icon: LucideIcons.circleAlert, color: AppColors.error, background: AppColors.errorSoft),
              const SizedBox(height: Space.md),
            ],
            AppTextField(label: 'Your name', controller: _name, validator: Validators.name, errorText: _error?.fieldError('name'), autofillHints: const [AutofillHints.name], textCapitalization: TextCapitalization.words),
            PhoneField(controller: _phone, validator: Validators.phone, errorText: _error?.fieldError('phone')),
            AppTextField(label: 'Email', optional: true, controller: _email, validator: Validators.optionalEmail, keyboardType: TextInputType.emailAddress, autofillHints: const [AutofillHints.email]),
            QuantityStepper(controller: _qty, label: 'Quantity (${p?.moqUnit ?? 'Piece'})'),
            AppTextField(
              label: 'Requirement details',
              controller: _msg,
              maxLines: 4,
              maxLength: 2000,
              validator: (v) => Validators.minLength(v, 10, 'Please describe your requirement (min 10 characters)'),
              errorText: _error?.fieldError('message'),
            ),
            const Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(LucideIcons.shieldCheck, size: 16, color: AppColors.success),
              SizedBox(width: 6),
              Expanded(child: Text('Your contact details are shared only with this supplier so they can respond.', style: TextStyle(fontSize: 12, color: AppColors.muted))),
            ]),
            const SizedBox(height: Space.md),
            BusyButton(label: 'Send Enquiry', icon: LucideIcons.send, busy: _busy, onPressed: _submit),
          ]),
        ),
      ),
    );
  }
}
