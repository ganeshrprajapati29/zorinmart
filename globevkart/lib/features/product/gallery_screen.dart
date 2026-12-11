import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../data/providers.dart';
import '../../widgets/net_image.dart';

/// Full-screen, pinch-to-zoom product gallery.
class GalleryScreen extends ConsumerStatefulWidget {
  const GalleryScreen({super.key, required this.slug, this.initialIndex = 0});
  final String slug;
  final int initialIndex;
  @override
  ConsumerState<GalleryScreen> createState() => _GalleryScreenState();
}

class _GalleryScreenState extends ConsumerState<GalleryScreen> {
  late final _pc = PageController(initialPage: widget.initialIndex);
  late int _index = widget.initialIndex;

  @override
  void dispose() {
    _pc.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final detail = ref.watch(productProvider(widget.slug)).value;
    final images = detail == null ? const [] : (detail.images.isEmpty ? [detail.summary.image] : detail.images);
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        leading: IconButton(tooltip: 'Close', icon: const Icon(LucideIcons.x), onPressed: () => Navigator.of(context).maybePop()),
        title: Text(images.isEmpty ? '' : '${_index + 1} / ${images.length}'),
      ),
      body: PageView.builder(
        controller: _pc,
        itemCount: images.length,
        onPageChanged: (i) => setState(() => _index = i),
        itemBuilder: (_, i) => InteractiveViewer(
          minScale: 1,
          maxScale: 4,
          child: Hero(tag: 'img-${widget.slug}-$i', child: NetImage(images[i].url, semanticLabel: images[i].alt, background: Colors.white, padding: const EdgeInsets.all(16))),
        ),
      ),
    );
  }
}
