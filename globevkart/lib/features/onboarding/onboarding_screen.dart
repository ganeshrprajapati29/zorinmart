import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:smooth_page_indicator/smooth_page_indicator.dart';

import '../../core/push/push_service.dart';
import '../../core/theme/tokens.dart';
import '../../data/providers.dart';

class _Slide {
  const _Slide(this.art, this.title, this.body);
  final String art;
  final String title;
  final String body;
}

const _slides = [
  _Slide('shop', 'Shop Smarter\nLive Better', 'Discover millions of products at unbeatable prices.'),
  _Slide('delivery', 'Fast Delivery\nAcross India', 'Track every order from checkout to your doorstep.'),
  _Slide('secure', 'Secure Payments\nEasy Returns', 'Pay by UPI, cards, net banking or Cash on Delivery — with clear return policies.'),
];

/// First-launch onboarding (design: "Onboarding" screen). Get Started opens the store as a guest; Login signs in.
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});
  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  final _pc = PageController();

  @override
  void dispose() {
    _pc.dispose();
    super.dispose();
  }

  Future<void> _finish({bool login = false}) async {
    await ref.read(prefsProvider).setOnboardingDone();
    unawaited(PushService.instance.requestPermissionAndToken());
    if (!mounted) return;
    context.go('/home');
    if (login) context.push('/login?from=/home');
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Column(children: [
          Align(
            alignment: Alignment.centerRight,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(0, Space.xs, Space.xs, 0),
              child: TextButton(onPressed: _finish, child: const Text('Skip', style: TextStyle(color: AppColors.slate))),
            ),
          ),
          Expanded(
            child: PageView.builder(
              controller: _pc,
              itemCount: _slides.length,
              itemBuilder: (_, i) {
                final s = _slides[i];
                return LayoutBuilder(
                  builder: (context, c) => SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(horizontal: Space.lg),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(minHeight: c.maxHeight),
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                        ExcludeSemantics(child: SvgPicture.asset('assets/onboarding/${s.art}.svg', height: (c.maxHeight * 0.52).clamp(180, 320))),
                        const SizedBox(height: Space.lg),
                        Text(s.title, style: t.headlineMedium?.copyWith(height: 1.2), textAlign: TextAlign.center),
                        const SizedBox(height: Space.sm),
                        Text(s.body, style: t.bodyLarge?.copyWith(color: AppColors.muted), textAlign: TextAlign.center),
                      ]),
                    ),
                  ),
                );
              },
            ),
          ),
          SmoothPageIndicator(
            controller: _pc,
            count: _slides.length,
            effect: const WormEffect(dotHeight: 8, dotWidth: 8, spacing: 8, activeDotColor: AppColors.primary, dotColor: AppColors.blueSoft),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(Space.lg, Space.lg, Space.lg, Space.lg),
            child: Column(children: [
              SizedBox(width: double.infinity, child: FilledButton(onPressed: _finish, child: const Text('Get Started'))),
              const SizedBox(height: Space.sm),
              SizedBox(width: double.infinity, child: OutlinedButton(onPressed: () => _finish(login: true), child: const Text('Login'))),
            ]),
          ),
        ]),
      ),
    );
  }
}
