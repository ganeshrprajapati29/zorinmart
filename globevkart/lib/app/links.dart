import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/config/env.dart';

/// CMS content (banners, footer links) stores website paths. Map them to native screens,
/// falling back to the website for pages the app does not have.
void openSitePath(BuildContext context, String href) {
  final uri = Uri.tryParse(href);
  if (uri == null || href.isEmpty) return;
  if (uri.hasScheme) {
    launchUrl(uri, mode: LaunchMode.externalApplication);
    return;
  }
  final seg = uri.pathSegments;
  final route = switch (seg) {
    ['sell'] => '/register?role=seller',
    ['packages'] => '/plans',
    ['post-requirement'] => '/rfq/new',
    ['suppliers'] || ['brands'] => '/suppliers',
    ['categories'] => '/categories',
    ['category', final slug] => '/category/$slug',
    ['category', final slug, final sub] => '/products?category=$slug&sub=$sub',
    ['product', final slug] => '/product/$slug',
    ['supplier', final slug] => '/supplier/$slug',
    ['regions', final slug] => '/region/$slug',
    ['search'] => '/search?q=${uri.queryParameters['q'] ?? ''}',
    ['faq'] => '/faq',
    ['logistics'] => '/logistics/book',
    ['loans'] => '/loans/apply',
    ['services'] || ['services', _] => '/request/services',
    ['advertise'] => '/request/advertise',
    ['contact'] => '/request/support',
    ['about'] || ['privacy'] || ['terms'] || ['refund-policy'] || ['shipping-policy'] => '/page/${seg.first}',
    _ => null,
  };
  if (route != null) {
    context.push(route);
  } else {
    launchUrl(Uri.parse('${Env.siteUrl}$href'), mode: LaunchMode.externalApplication);
  }
}

Future<void> openExternal(String url) => launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
