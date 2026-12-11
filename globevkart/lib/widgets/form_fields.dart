import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/theme/tokens.dart';

/// Label-above text field (more legible than floating labels on small phones).
class AppTextField extends StatelessWidget {
  const AppTextField({
    super.key,
    required this.label,
    this.controller,
    this.hint,
    this.validator,
    this.keyboardType,
    this.textInputAction = TextInputAction.next,
    this.obscure = false,
    this.maxLines = 1,
    this.maxLength,
    this.inputFormatters,
    this.autofillHints,
    this.prefix,
    this.suffix,
    this.onSubmitted,
    this.onChanged,
    this.errorText,
    this.helper,
    this.textCapitalization = TextCapitalization.none,
    this.optional = false,
    this.enabled = true,
  });

  final String label;
  final TextEditingController? controller;
  final String? hint;
  final String? Function(String?)? validator;
  final TextInputType? keyboardType;
  final TextInputAction textInputAction;
  final bool obscure;
  final int maxLines;
  final int? maxLength;
  final List<TextInputFormatter>? inputFormatters;
  final Iterable<String>? autofillHints;
  final Widget? prefix;
  final Widget? suffix;
  final ValueChanged<String>? onSubmitted;
  final ValueChanged<String>? onChanged;
  final String? errorText;
  final String? helper;
  final TextCapitalization textCapitalization;
  final bool optional;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: Space.md),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        FieldLabel(label, optional: optional),
        TextFormField(
          controller: controller,
          validator: validator,
          keyboardType: keyboardType,
          textInputAction: maxLines > 1 ? TextInputAction.newline : textInputAction,
          obscureText: obscure,
          maxLines: obscure ? 1 : maxLines,
          minLines: maxLines > 1 ? 3 : 1,
          maxLength: maxLength,
          inputFormatters: inputFormatters,
          autofillHints: autofillHints,
          onFieldSubmitted: onSubmitted,
          onChanged: onChanged,
          enabled: enabled,
          textCapitalization: textCapitalization,
          autovalidateMode: AutovalidateMode.onUserInteraction,
          decoration: InputDecoration(hintText: hint, prefixIcon: prefix, suffixIcon: suffix, errorText: errorText, helperText: helper, helperMaxLines: 2, counterText: ''),
        ),
      ]),
    );
  }
}

class FieldLabel extends StatelessWidget {
  const FieldLabel(this.text, {super.key, this.optional = false});
  final String text;
  final bool optional;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Text.rich(TextSpan(children: [
          TextSpan(text: text),
          if (optional) const TextSpan(text: '  (optional)', style: TextStyle(color: AppColors.subtle, fontWeight: FontWeight.w500)),
        ]), style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: AppColors.slate)),
      );
}

/// +91 mobile input restricted to 10 digits.
class PhoneField extends StatelessWidget {
  const PhoneField({super.key, required this.controller, this.validator, this.label = 'Mobile number', this.errorText, this.textInputAction = TextInputAction.next, this.onSubmitted});
  final TextEditingController controller;
  final String? Function(String?)? validator;
  final String label;
  final String? errorText;
  final TextInputAction textInputAction;
  final ValueChanged<String>? onSubmitted;

  @override
  Widget build(BuildContext context) => AppTextField(
        label: label,
        controller: controller,
        validator: validator,
        errorText: errorText,
        hint: '98765 43210',
        keyboardType: TextInputType.phone,
        textInputAction: textInputAction,
        onSubmitted: onSubmitted,
        autofillHints: const [AutofillHints.telephoneNumberNational],
        inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
        prefix: const Padding(
          padding: EdgeInsets.only(left: 14, right: 8),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Text('+91', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: AppColors.slate)),
            SizedBox(width: 8),
            SizedBox(height: 22, child: VerticalDivider(width: 1, color: AppColors.line)),
          ]),
        ),
      );
}

class PasswordField extends StatefulWidget {
  const PasswordField({super.key, required this.controller, this.validator, this.label = 'Password', this.newPassword = false, this.onSubmitted, this.errorText});
  final TextEditingController controller;
  final String? Function(String?)? validator;
  final String label;
  final bool newPassword;
  final ValueChanged<String>? onSubmitted;
  final String? errorText;
  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _hidden = true;
  @override
  Widget build(BuildContext context) => AppTextField(
        label: widget.label,
        controller: widget.controller,
        validator: widget.validator,
        obscure: _hidden,
        errorText: widget.errorText,
        textInputAction: TextInputAction.done,
        onSubmitted: widget.onSubmitted,
        helper: widget.newPassword ? 'At least 8 characters with a letter and a number' : null,
        autofillHints: [widget.newPassword ? AutofillHints.newPassword : AutofillHints.password],
        prefix: const Icon(LucideIcons.lock, size: 18, color: AppColors.subtle),
        suffix: IconButton(
          tooltip: _hidden ? 'Show password' : 'Hide password',
          icon: Icon(_hidden ? LucideIcons.eye : LucideIcons.eyeOff, size: 18, color: AppColors.muted),
          onPressed: () => setState(() => _hidden = !_hidden),
        ),
      );
}

/// Tappable field that opens a searchable bottom-sheet picker (states, cities, categories, units).
class SelectField<T> extends FormField<T> {
  SelectField({
    super.key,
    required String label,
    required List<T> options,
    required String Function(T) display,
    super.initialValue,
    ValueChanged<T?>? onChanged,
    super.validator,
    String hint = 'Select',
    bool searchable = true,
    bool optional = false,
    bool enabled = true,
  }) : super(
          autovalidateMode: AutovalidateMode.onUserInteraction,
          builder: (state) {
            final context = state.context;
            final value = state.value;
            return Padding(
              padding: const EdgeInsets.only(bottom: Space.md),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                FieldLabel(label, optional: optional),
                Semantics(
                  button: true,
                  label: '$label: ${value == null ? 'not selected' : display(value)}',
                  child: InkWell(
                    borderRadius: BorderRadius.circular(Radii.md),
                    onTap: !enabled
                        ? null
                        : () async {
                            final picked = await showPicker<T>(context, title: label, options: options, display: display, selected: value, searchable: searchable);
                            if (picked != null) {
                              state.didChange(picked);
                              onChanged?.call(picked);
                            }
                          },
                    child: InputDecorator(
                      isEmpty: value == null,
                      decoration: InputDecoration(
                        hintText: hint,
                        errorText: state.errorText,
                        enabled: enabled,
                        suffixIcon: const Icon(LucideIcons.chevronDown, size: 18, color: AppColors.muted),
                      ),
                      child: value == null ? null : Text(display(value), style: const TextStyle(fontSize: 15, color: AppColors.slate)),
                    ),
                  ),
                ),
              ]),
            );
          },
        );
}

Future<T?> showPicker<T>(BuildContext context, {required String title, required List<T> options, required String Function(T) display, T? selected, bool searchable = true}) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _PickerSheet<T>(title: title, options: options, display: display, selected: selected, searchable: searchable && options.length > 8),
  );
}

class _PickerSheet<T> extends StatefulWidget {
  const _PickerSheet({required this.title, required this.options, required this.display, this.selected, required this.searchable});
  final String title;
  final List<T> options;
  final String Function(T) display;
  final T? selected;
  final bool searchable;
  @override
  State<_PickerSheet<T>> createState() => _PickerSheetState<T>();
}

class _PickerSheetState<T> extends State<_PickerSheet<T>> {
  String _q = '';
  @override
  Widget build(BuildContext context) {
    final items = widget.options.where((o) => widget.display(o).toLowerCase().contains(_q.toLowerCase())).toList();
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: widget.options.length > 8 ? 0.85 : 0.5,
      maxChildSize: 0.95,
      builder: (ctx, scroll) => Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.gutter, Space.sm),
          child: Row(children: [Expanded(child: Text(widget.title, style: Theme.of(context).textTheme.titleLarge))]),
        ),
        if (widget.searchable)
          Padding(
            padding: const EdgeInsets.fromLTRB(Space.gutter, 0, Space.gutter, Space.sm),
            child: TextField(
              autofocus: false,
              onChanged: (v) => setState(() => _q = v),
              decoration: const InputDecoration(hintText: 'Search', prefixIcon: Icon(LucideIcons.search, size: 18)),
            ),
          ),
        Expanded(
          child: items.isEmpty
              ? const Center(child: Text('No matches', style: TextStyle(color: AppColors.muted)))
              : ListView.builder(
                  controller: scroll,
                  itemCount: items.length,
                  itemBuilder: (_, i) {
                    final o = items[i];
                    final sel = o == widget.selected;
                    return ListTile(
                      title: Text(widget.display(o), style: TextStyle(fontWeight: sel ? FontWeight.w700 : FontWeight.w500)),
                      trailing: sel ? const Icon(LucideIcons.check, color: AppColors.accent, size: 20) : null,
                      onTap: () => Navigator.pop(context, o),
                    );
                  },
                ),
        ),
      ]),
    );
  }
}

/// Six-box OTP entry backed by a single hidden field (supports paste and SMS autofill).
class OtpInput extends StatefulWidget {
  const OtpInput({super.key, required this.controller, this.onCompleted, this.hasError = false});
  final TextEditingController controller;
  final ValueChanged<String>? onCompleted;
  final bool hasError;
  @override
  State<OtpInput> createState() => _OtpInputState();
}

class _OtpInputState extends State<OtpInput> {
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_changed);
  }

  void _changed() {
    setState(() {});
    if (widget.controller.text.length == 6) widget.onCompleted?.call(widget.controller.text);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_changed);
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final text = widget.controller.text;
    return Semantics(
      label: 'Six digit verification code',
      textField: true,
      child: GestureDetector(
        onTap: () => _focus.requestFocus(),
        child: Stack(children: [
          Opacity(
            opacity: 0,
            child: SizedBox(
              height: 56,
              child: TextField(
                controller: widget.controller,
                focusNode: _focus,
                autofocus: true,
                keyboardType: TextInputType.number,
                autofillHints: const [AutofillHints.oneTimeCode],
                inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
                showCursor: false,
                enableInteractiveSelection: false,
              ),
            ),
          ),
          IgnorePointer(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: List.generate(6, (i) {
                final filled = i < text.length;
                final active = i == text.length && _focus.hasFocus;
                return AnimatedContainer(
                  duration: const Duration(milliseconds: 120),
                  width: 48,
                  height: 56,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(Radii.md),
                    border: Border.all(
                      color: widget.hasError ? AppColors.error : (active ? AppColors.navy : (filled ? AppColors.navy.withValues(alpha: 0.35) : AppColors.line)),
                      width: active ? 1.8 : 1.3,
                    ),
                  ),
                  child: Text(filled ? text[i] : '', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.slate)),
                );
              }),
            ),
          ),
        ]),
      ),
    );
  }
}

/// −/+ stepper for quantities.
class QuantityStepper extends StatelessWidget {
  const QuantityStepper({super.key, required this.controller, this.label = 'Quantity'});
  final TextEditingController controller;
  final String label;

  void _bump(int d) {
    final n = (int.tryParse(controller.text) ?? 0) + d;
    controller.text = '${n < 1 ? 1 : n}';
  }

  @override
  Widget build(BuildContext context) => AppTextField(
        label: label,
        controller: controller,
        keyboardType: TextInputType.number,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(7)],
        validator: (v) {
          final n = int.tryParse(v ?? '');
          if (n == null || n < 1) return 'Enter at least 1';
          return null;
        },
        prefix: IconButton(tooltip: 'Decrease', icon: const Icon(LucideIcons.minus, size: 18), onPressed: () => _bump(-1)),
        suffix: IconButton(tooltip: 'Increase', icon: const Icon(LucideIcons.plus, size: 18), onPressed: () => _bump(1)),
      );
}
