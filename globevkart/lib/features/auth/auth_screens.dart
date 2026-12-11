import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/format.dart';
import '../../core/utils/validators.dart';
import '../../data/providers.dart';
import '../../widgets/common.dart';
import '../../widgets/form_fields.dart';
import '../../widgets/logo.dart';
import 'auth_controller.dart';

class _AuthScaffold extends StatelessWidget {
  const _AuthScaffold({required this.title, required this.subtitle, required this.child});
  final String title;
  final String subtitle;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(),
      body: SafeArea(
        top: false,
        child: AutofillGroup(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(Space.lg, 0, Space.lg, Space.xl),
            children: [
              const Center(child: BrandStack(width: 168)),
              const SizedBox(height: Space.lg),
              Text(title, style: t.headlineSmall, textAlign: TextAlign.center),
              if (subtitle.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(subtitle, style: t.bodyMedium?.copyWith(color: AppColors.muted), textAlign: TextAlign.center),
              ],
              const SizedBox(height: Space.lg),
              child,
            ],
          ),
        ),
      ),
    );
  }
}

Widget _errorBox(ApiException? e) => e == null || e.details.isNotEmpty
    ? const SizedBox.shrink()
    : Padding(
        padding: const EdgeInsets.only(bottom: Space.md),
        child: NoticeCard(message: e.message, icon: LucideIcons.circleAlert, color: AppColors.error, background: AppColors.errorSoft),
      );

// ---------------------------------------------------------------- Login

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, this.from});
  final String? from;
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _id = TextEditingController();
  final _pw = TextEditingController();
  final _phone = TextEditingController();
  bool _otpMode = false;
  bool _busy = false;
  ApiException? _error;

  @override
  void dispose() {
    _id.dispose();
    _pw.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_otpMode) {
        final phone = _phone.text.trim();
        final devCode = await ref.read(authRepoProvider).sendOtp(phone);
        if (!mounted) return;
        context.push('/verify-otp', extra: {'phone': phone, 'purpose': 'login', 'devCode': devCode, 'from': widget.from});
      } else {
        await ref.read(authProvider.notifier).login(_id.text.trim(), _pw.text);
        TextInput.finishAutofillContext();
        if (!mounted) return;
        showToast(context, 'Signed in');
        // Navigate explicitly: /login is usually pushed on top of another screen, and a router
        // refresh only re-checks the base location, so the redirect alone would leave us here.
        context.go(widget.from ?? '/home');
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return _AuthScaffold(
      title: 'Login to Your Account',
      subtitle: '',
      child: Form(
        key: _form,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          _errorBox(_error),
          if (_otpMode)
            PhoneField(controller: _phone, validator: Validators.phone, errorText: _error?.fieldError('phone'), textInputAction: TextInputAction.done, onSubmitted: (_) => _submit())
          else ...[
            AppTextField(
              label: 'Enter Email or Mobile Number',
              controller: _id,
              keyboardType: TextInputType.emailAddress,
              validator: Validators.identifier,
              autofillHints: const [AutofillHints.username, AutofillHints.email],
              prefix: const Icon(LucideIcons.mail, size: 18, color: AppColors.muted),
            ),
            PasswordField(controller: _pw, validator: (v) => (v ?? '').isEmpty ? 'Enter your password' : null, onSubmitted: (_) => _submit()),
            Align(alignment: Alignment.centerRight, child: TextButton(onPressed: () => context.push('/forgot-password'), child: const Text('Forgot Password?'))),
          ],
          const SizedBox(height: Space.sm),
          BusyButton(label: _otpMode ? 'Send OTP' : 'Login', busy: _busy, onPressed: _submit),
          const SizedBox(height: Space.md),
          const _OrDivider(),
          const SizedBox(height: Space.md),
          OutlinedButton.icon(
            onPressed: () => setState(() {
              _otpMode = !_otpMode;
              _error = null;
            }),
            icon: Icon(_otpMode ? LucideIcons.lock : LucideIcons.smartphone, size: 18),
            label: Text(_otpMode ? 'Login with Password' : 'Login with Mobile OTP'),
            style: OutlinedButton.styleFrom(foregroundColor: AppColors.slate),
          ),
          const SizedBox(height: Space.lg),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            const Text("Don't have an account?", style: TextStyle(color: AppColors.muted)),
            TextButton(
              onPressed: () => context.pushReplacement(Uri(path: '/register', queryParameters: {if (widget.from != null) 'from': widget.from}).toString()),
              child: const Text('Sign Up'),
            ),
          ]),
        ]),
      ),
    );
  }
}

// ---------------------------------------------------------------- Register

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key, this.role = 'buyer', this.from});
  final String role;
  final String? from;
  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _pw = TextEditingController();
  late String _role = widget.role == 'seller' ? 'seller' : 'buyer';
  bool _agree = false;
  bool _busy = false;
  ApiException? _error;

  @override
  void dispose() {
    for (final c in [_name, _email, _phone, _pw]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    final valid = _form.currentState!.validate();
    if (!_agree) {
      setState(() => _error = const ApiException(message: 'Please accept the Terms and Privacy Policy to continue.'));
      return;
    }
    if (!valid) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final s = await ref.read(authProvider.notifier).register(name: _name.text.trim(), email: _email.text.trim(), phone: _phone.text.trim(), password: _pw.text, role: _role);
      TextInput.finishAutofillContext();
      if (!mounted) return;
      context.pushReplacement('/verify-otp', extra: {
        'phone': s.user.phone ?? _phone.text.trim(),
        'purpose': 'verify_phone',
        'devCode': s.devOtp,
        'from': _role == 'seller' ? '/seller/onboarding' : (widget.from ?? '/home'),
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final e = _error;
    return _AuthScaffold(
      title: _role == 'seller' ? 'Start Selling on ZorinMart' : 'Create Account',
      subtitle: _role == 'seller' ? 'Open your store — our team verifies every seller before products go live.' : '',
      child: Form(
        key: _form,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          _errorBox(e),
          AppTextField(label: 'Full Name', controller: _name, validator: Validators.name, errorText: e?.fieldError('name'), autofillHints: const [AutofillHints.name], textCapitalization: TextCapitalization.words, prefix: const Icon(LucideIcons.user, size: 18, color: AppColors.muted)),
          PhoneField(controller: _phone, validator: Validators.phone, errorText: e?.fieldError('phone')),
          AppTextField(label: 'Email Address', controller: _email, keyboardType: TextInputType.emailAddress, validator: Validators.email, errorText: e?.fieldError('email'), autofillHints: const [AutofillHints.email], prefix: const Icon(LucideIcons.mail, size: 18, color: AppColors.muted)),
          PasswordField(controller: _pw, newPassword: true, validator: Validators.password, errorText: e?.fieldError('password')),
          CheckboxListTile(
            value: _agree,
            onChanged: (v) => setState(() => _agree = v ?? false),
            controlAffinity: ListTileControlAffinity.leading,
            contentPadding: EdgeInsets.zero,
            activeColor: AppColors.primary,
            title: Text.rich(
              TextSpan(children: [
                const TextSpan(text: 'By signing up, I agree to the '),
                WidgetSpan(alignment: PlaceholderAlignment.baseline, baseline: TextBaseline.alphabetic, child: _InlineLink('Terms & Conditions', () => context.push('/page/terms'))),
                const TextSpan(text: ' and '),
                WidgetSpan(alignment: PlaceholderAlignment.baseline, baseline: TextBaseline.alphabetic, child: _InlineLink('Privacy Policy', () => context.push('/page/privacy'))),
              ]),
              style: const TextStyle(fontSize: 13.5),
            ),
          ),
          const SizedBox(height: Space.sm),
          BusyButton(label: 'Sign Up', busy: _busy, onPressed: _submit),
          const SizedBox(height: Space.md),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            const Text('Already have an account?', style: TextStyle(color: AppColors.muted)),
            TextButton(onPressed: () => context.pushReplacement(Uri(path: '/login', queryParameters: {if (widget.from != null) 'from': widget.from}).toString()), child: const Text('Login')),
          ]),
          Center(
            child: TextButton(
              onPressed: () => setState(() => _role = _role == 'seller' ? 'buyer' : 'seller'),
              child: Text(_role == 'seller' ? 'Shopping instead? Create a customer account' : 'Want to sell? Register as a seller', style: const TextStyle(color: AppColors.accentText)),
            ),
          ),
        ]),
      ),
    );
  }
}

class _InlineLink extends StatelessWidget {
  const _InlineLink(this.text, this.onTap);
  final String text;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => GestureDetector(
        onTap: onTap,
        child: Text(text, style: const TextStyle(fontSize: 13.5, color: AppColors.blue, fontWeight: FontWeight.w700)),
      );
}

class _OrDivider extends StatelessWidget {
  const _OrDivider();
  @override
  Widget build(BuildContext context) => const Row(children: [
        Expanded(child: Divider()),
        Padding(padding: EdgeInsets.symmetric(horizontal: 12), child: Text('OR', style: TextStyle(color: AppColors.muted, fontWeight: FontWeight.w600, fontSize: 12))),
        Expanded(child: Divider()),
      ]);
}

// ---------------------------------------------------------------- OTP

class OtpScreen extends ConsumerStatefulWidget {
  const OtpScreen({super.key, required this.phone, this.purpose = 'login', this.devCode, this.from});
  final String phone;
  final String purpose;
  final String? devCode;
  final String? from;
  @override
  ConsumerState<OtpScreen> createState() => _OtpScreenState();
}

class _OtpScreenState extends ConsumerState<OtpScreen> {
  final _code = TextEditingController();
  late String? _devCode = widget.devCode;
  bool _busy = false;
  ApiException? _error;
  int _cooldown = 45;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _startTimer();
  }

  void _startTimer() {
    _timer?.cancel();
    setState(() => _cooldown = 45);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (_cooldown <= 1) t.cancel();
      if (mounted) setState(() => _cooldown--);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _code.dispose();
    super.dispose();
  }

  Future<void> _verify() async {
    if (Validators.otp(_code.text) != null || _busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(authProvider.notifier).verifyOtp(widget.phone, _code.text.trim(), purpose: widget.purpose);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      showToast(context, widget.purpose == 'verify_phone' ? 'Mobile number verified' : 'Signed in');
      context.go(widget.from ?? '/home');
    } on ApiException catch (e) {
      if (mounted) {
        setState(() => _error = e);
        _code.clear();
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resend() async {
    try {
      final code = await ref.read(authRepoProvider).sendOtp(widget.phone, purpose: widget.purpose);
      setState(() {
        _devCode = code;
        _error = null;
      });
      _startTimer();
      if (mounted) showToast(context, 'A new code has been sent');
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final verifyingPhone = widget.purpose == 'verify_phone';
    return _AuthScaffold(
      title: verifyingPhone ? 'Verify your mobile' : 'Enter the code',
      subtitle: 'We sent a 6-digit code to +91 ${maskPhone(widget.phone)}. It expires in 10 minutes.',
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        // Local development servers without an SMS key return the code; release builds never show it.
        if (kDebugMode && _devCode != null) ...[
          TextButton(onPressed: () => _code.text = _devCode!, child: Text('Debug: fill $_devCode')),
          const SizedBox(height: Space.sm),
        ],
        OtpInput(controller: _code, hasError: _error != null, onCompleted: (_) => _verify()),
        const SizedBox(height: Space.sm),
        if (_error != null) Text(_error!.message, style: const TextStyle(color: AppColors.error, fontWeight: FontWeight.w500)),
        const SizedBox(height: Space.lg),
        BusyButton(label: 'Verify', busy: _busy, onPressed: _verify),
        const SizedBox(height: Space.sm),
        Center(
          child: _cooldown > 0
              ? Text('Resend code in ${_cooldown}s', style: const TextStyle(color: AppColors.muted))
              : TextButton(onPressed: _resend, child: const Text('Resend code')),
        ),
        if (verifyingPhone)
          Center(
            child: TextButton(
              onPressed: () => context.go(widget.from ?? '/home'),
              child: const Text('Verify later', style: TextStyle(color: AppColors.muted)),
            ),
          ),
      ]),
    );
  }
}

// ---------------------------------------------------------------- Forgot password

class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});
  @override
  ConsumerState<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

String? _emailOrMobile(String? v) {
  final s = (v ?? '').trim();
  final digits = s.replaceAll(RegExp(r'[\s-]'), '');
  if (RegExp(r'^\S+@\S+\.\S+$').hasMatch(s) || RegExp(r'^(\+?91)?[6-9]\d{9}$').hasMatch(digits)) return null;
  return 'Enter your email or 10-digit mobile number';
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  bool _busy = false;
  bool _sent = false;
  ApiException? _error;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(authRepoProvider).forgotPassword(_email.text.trim());
      if (mounted) setState(() => _sent = true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => _AuthScaffold(
        title: 'Reset your password',
        subtitle: "Enter your email or mobile number. We'll email a secure reset link valid for 30 minutes.",
        child: _sent
            ? Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const NoticeCard(
                  icon: LucideIcons.mailCheck,
                  color: AppColors.success,
                  background: AppColors.successSoft,
                  title: 'Check your inbox',
                  message: 'If an account exists for these details, a reset link has been sent to its email. Not in your inbox? Check the spam / promotions folder. Open the link on any device to set a new password.',
                ),
                const SizedBox(height: Space.lg),
                OutlinedButton(onPressed: () => context.pop(), child: const Text('Back to sign in')),
                const SizedBox(height: Space.xs),
                TextButton(onPressed: () => context.pushReplacement('/login'), child: const Text('Sign in with mobile OTP instead')),
              ])
            : Form(
                key: _form,
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  _errorBox(_error),
                  AppTextField(label: 'Email or mobile number', controller: _email, keyboardType: TextInputType.emailAddress, validator: _emailOrMobile, textInputAction: TextInputAction.done, onSubmitted: (_) => _submit(), autofillHints: const [AutofillHints.email]),
                  BusyButton(label: 'Send reset link', busy: _busy, onPressed: _submit),
                ]),
              ),
      );
}
