import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/config/remote_config.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/tokens.dart';
import '../../core/utils/constants.dart';
import '../../core/utils/format.dart';
import '../../data/models/catalog.dart';
import '../../data/models/engagement.dart';
import '../../data/providers.dart';
import '../../widgets/badges.dart';
import '../../widgets/common.dart';
import '../../widgets/form_fields.dart';
import '../../widgets/net_image.dart';
import '../../widgets/paged_view.dart';
import '../../widgets/states.dart';
import '../../data/models/json.dart';
import 'listing_details_editor.dart';

String _statusLabel(String s) => switch (s) { 'published' => 'Live', 'submitted' => 'In review', 'rejected' => 'Needs changes', 'draft' => 'Draft', _ => s };
Tone _statusTone(String s) => switch (s) { 'published' => Tone.success, 'rejected' => Tone.danger, 'submitted' => Tone.warning, _ => Tone.neutral };

class SellerProductsScreen extends ConsumerStatefulWidget {
  const SellerProductsScreen({super.key});
  @override
  ConsumerState<SellerProductsScreen> createState() => _SellerProductsScreenState();
}

class _SellerProductsScreenState extends ConsumerState<SellerProductsScreen> {
  final _key = GlobalKey<PagedViewState<SellerProduct>>();
  String? _status;

  Future<void> _delete(SellerProduct p) async {
    if (!await confirmDialog(context, title: 'Remove product?', message: '“${p.title}” will be taken off ZorinMart.', confirm: 'Remove', destructive: true)) return;
    try {
      await ref.read(engagementRepoProvider).deleteSellerProduct(p.id);
      _key.currentState?.refresh();
      if (mounted) showToast(context, 'Product removed');
    } on ApiException catch (e) {
      if (mounted) showToast(context, e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    const filters = {null: 'All', 'published': 'Live', 'submitted': 'In review', 'rejected': 'Needs changes'};
    return Scaffold(
      appBar: AppBar(title: const Text('My products')),
      floatingActionButton: !ref.watch(remoteConfigProvider).feature('sellerProductUpload') ? null : FloatingActionButton.extended(
        backgroundColor: AppColors.accent,
        foregroundColor: Colors.white,
        onPressed: () async {
          final saved = await context.push<bool>('/seller/products/new');
          if (saved == true) _key.currentState?.refresh();
        },
        icon: const Icon(LucideIcons.plus),
        label: const Text('Add product', style: TextStyle(fontWeight: FontWeight.w700)),
      ),
      body: PagedView<SellerProduct>(
        key: _key,
        fetch: (page) => ref.read(engagementRepoProvider).sellerProducts(page: page, status: _status),
        empty: EmptyState(title: 'No products yet', message: 'Add real photos, price and MOQ. Products go live after a quick review.', action: () => context.push('/seller/products/new'), actionLabel: 'Add product'),
        headerSlivers: [
          SliverToBoxAdapter(
            child: SizedBox(
              height: 56,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, 0),
                scrollDirection: Axis.horizontal,
                children: [
                  for (final f in filters.entries)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(f.value),
                        selected: _status == f.key,
                        showCheckmark: false,
                        onSelected: (_) {
                          setState(() => _status = f.key);
                          Future.microtask(() => _key.currentState?.refresh());
                        },
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
        itemBuilder: (_, p, _) => Material(
          color: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: const BorderSide(color: AppColors.line)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: () async {
              final saved = await context.push<bool>('/seller/products/${p.id}');
              if (saved == true) _key.currentState?.refresh();
            },
            child: Padding(
              padding: const EdgeInsets.all(10),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                SizedBox(width: 76, height: 76, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: NetImage(p.images.isEmpty ? null : p.images.first, fit: BoxFit.cover))),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(p.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
                    const SizedBox(height: 4),
                    Text('${p.priceMinor != null ? '${formatInr(p.priceMinor)} / ${p.priceUnit}' : 'Price on request'} · MOQ ${p.moq}', style: const TextStyle(fontSize: 12.5, color: AppColors.muted)),
                    const SizedBox(height: 6),
                    StatusChip(_statusLabel(p.status), tone: _statusTone(p.status)),
                    if (p.status == 'rejected' && p.moderationNote != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(p.moderationNote!, style: const TextStyle(fontSize: 12, color: AppColors.error))),
                  ]),
                ),
                IconButton(tooltip: 'Remove', onPressed: () => _delete(p), icon: const Icon(LucideIcons.trash2, size: 18, color: AppColors.subtle)),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// Add / edit a product with photos from camera or gallery.
class SellerProductEditorScreen extends ConsumerStatefulWidget {
  const SellerProductEditorScreen({super.key, this.productId});
  final String? productId;
  @override
  ConsumerState<SellerProductEditorScreen> createState() => _SellerProductEditorScreenState();
}

final _brandsProvider = FutureProvider.autoDispose<List<Json>>((ref) => ref.watch(apiClientProvider).get<List<Json>>('/brands', parse: asJsonList));

class _SellerProductEditorScreenState extends ConsumerState<SellerProductEditorScreen> {
  Json _listingDetails = {};
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _short = TextEditingController();
  final _desc = TextEditingController();
  final _price = TextEditingController();
  final _moq = TextEditingController(text: '1');
  final _tags = TextEditingController();
  final List<(TextEditingController, TextEditingController)> _specs = [];
  final List<String> _images = [];
  Category? _category;
  Category? _sub;
  Category? _child;
  String? _brandId;
  final _type = TextEditingController();
  final List<(TextEditingController, TextEditingController, TextEditingController)> _variants = [];
  String _priceUnit = 'Piece';
  String _moqUnit = 'Piece';
  bool _loading = false;
  bool _uploading = false;
  bool _busy = false;
  ApiException? _error;
  String? _status;

  bool get _isNew => widget.productId == null;

  @override
  void initState() {
    super.initState();
    if (_isNew) {
      _addSpec();
    } else {
      _load();
    }
  }

  void _addSpec([String label = '', String value = '']) => _specs.add((TextEditingController(text: label), TextEditingController(text: value)));

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final p = await ref.read(engagementRepoProvider).sellerProduct(widget.productId!);
      final cats = await ref.read(categoriesProvider.future);
      _title.text = p.title;
      _short.text = p.shortDescription;
      _desc.text = p.description;
      _price.text = p.priceMinor == null ? '' : (p.priceMinor! / 100).toStringAsFixed(p.priceMinor! % 100 == 0 ? 0 : 2);
      _moq.text = '${p.moq}';
      _tags.text = p.tags.join(', ');
      _priceUnit = p.priceUnit;
      _moqUnit = p.moqUnit;
      _images.addAll(p.images);
      for (final s in p.specifications) {
        _addSpec(s.label, s.value);
      }
      if (_specs.isEmpty) _addSpec();
      _category = cats.where((c) => c.id == p.categoryId).firstOrNull;
      _sub = _category?.children.where((c) => c.id == p.subcategoryId).firstOrNull;
      _child = _sub?.children.where((c) => c.id == p.childCategoryId).firstOrNull;
      _brandId = p.brandId;
      _type.text = p.productType;
      for (final v in p.variants) {
        _variants.add((TextEditingController(text: str(v['name'])), TextEditingController(text: v['price'] == null ? '' : '${v['price']}'), TextEditingController(text: v['moq'] == null ? '' : '${v['moq']}')));
      }
      _status = p.status;
      _listingDetails = {...p.listingDetails, 'items': [for (final item in asJsonList(p.listingDetails['items'])) {...item, '_editorKey': UniqueKey().toString()}]};
    } on ApiException catch (e) {
      _error = e;
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    for (final (a, b, c) in _variants) {
      a.dispose();
      b.dispose();
      c.dispose();
    }
    _type.dispose();
    for (final c in [_title, _short, _desc, _price, _moq, _tags]) {
      c.dispose();
    }
    for (final (a, b) in _specs) {
      a.dispose();
      b.dispose();
    }
    super.dispose();
  }

  Future<void> _addPhotos(ImageSource source) async {
    final picker = ImagePicker();
    List<XFile> files;
    try {
      files = source == ImageSource.camera
          ? [?await picker.pickImage(source: source, maxWidth: 2000, imageQuality: 88)]
          : await picker.pickMultiImage(maxWidth: 2000, imageQuality: 88, limit: 8 - _images.length);
    } catch (_) {
      if (mounted) showToast(context, 'Could not open ${source == ImageSource.camera ? 'camera' : 'gallery'}. Check app permissions.', error: true);
      return;
    }
    if (files.isEmpty) return;
    setState(() => _uploading = true);
    try {
      final urls = await ref.read(engagementRepoProvider).uploadImages(files.take(8 - _images.length).map((f) => f.path).toList());
      setState(() => _images.addAll(urls));
    } on ApiException catch (e) {
      if (mounted) showToast(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  void _photoSheet() => showModalBottomSheet(
        context: context,
        builder: (ctx) => SafeArea(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            ListTile(leading: const Icon(LucideIcons.camera), title: const Text('Take photo'), onTap: () { Navigator.pop(ctx); _addPhotos(ImageSource.camera); }),
            ListTile(leading: const Icon(LucideIcons.images), title: const Text('Choose from gallery'), onTap: () { Navigator.pop(ctx); _addPhotos(ImageSource.gallery); }),
            const SizedBox(height: Space.sm),
          ]),
        ),
      );

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    if (_images.isEmpty) {
      setState(() => _error = const ApiException(message: 'Add at least one product photo.'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final body = {
      'listingDetails': cleanListingDetails(_listingDetails),
      'title': _title.text.trim(),
      'categoryId': _category!.id,
      'subcategoryId': _sub?.id ?? '',
      'childCategoryId': _child?.id ?? '',
      'brandId': _brandId ?? '',
      'productType': _type.text.trim(),
      'variants': [
        for (final (n, pr, m) in _variants)
          if (n.text.trim().isNotEmpty && (double.tryParse(pr.text.trim()) ?? 0) > 0) {'name': n.text.trim(), 'price': double.parse(pr.text.trim()), if (int.tryParse(m.text.trim()) != null) 'moq': int.parse(m.text.trim())},
      ],
      'shortDescription': _short.text.trim(),
      'description': _desc.text.trim(),
      'price': _price.text.trim().isEmpty ? '' : double.parse(_price.text.trim()),
      'priceUnit': _priceUnit,
      'moq': int.parse(_moq.text.trim()),
      'moqUnit': _moqUnit,
      'tags': _tags.text.split(',').map((t) => t.trim()).where((t) => t.isNotEmpty).take(15).toList(),
      'specifications': [for (final (a, b) in _specs) if (a.text.trim().isNotEmpty && b.text.trim().isNotEmpty) {'label': a.text.trim(), 'value': b.text.trim()}],
      'images': [for (final u in _images) {'url': u, 'alt': _title.text.trim()}],
    };
    try {
      await ref.read(engagementRepoProvider).saveSellerProduct(widget.productId, body);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      showToast(context, _isNew ? 'Submitted for review' : 'Changes submitted for review');
      context.pop(true);
    } on ApiException catch (e) {
      setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cats = ref.watch(categoriesProvider).value ?? const <Category>[];
    final e = _error;
    return Scaffold(
      appBar: AppBar(title: Text(_isNew ? 'Add product' : 'Edit product')),
      body: _loading
          ? const FullScreenLoader()
          : Form(
              key: _form,
              child: ListView(padding: const EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, 100), children: [
                if (_status == 'published') ...[
                  const NoticeCard(message: 'Saving changes sends this product for a quick review before the update goes live.'),
                  const SizedBox(height: Space.md),
                ],
                if (e != null && e.details.isEmpty) ...[
                  NoticeCard(message: e.message, icon: LucideIcons.circleAlert, color: AppColors.error, background: AppColors.errorSoft),
                  const SizedBox(height: Space.md),
                ],
                const FieldLabel('Photos'),
                const Text('Real product photos on a plain background. First photo is the cover.', style: TextStyle(fontSize: 12, color: AppColors.muted)),
                const SizedBox(height: Space.sm),
                SizedBox(
                  height: 96,
                  child: ListView(scrollDirection: Axis.horizontal, children: [
                    for (var i = 0; i < _images.length; i++)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: Stack(children: [
                          ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 96, height: 96, child: NetImage(_images[i], fit: BoxFit.cover))),
                          if (i == 0) Positioned(left: 4, top: 4, child: Container(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2), decoration: BoxDecoration(color: AppColors.navy, borderRadius: BorderRadius.circular(4)), child: const Text('Cover', style: TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700)))),
                          Positioned(
                            right: 2,
                            top: 2,
                            child: InkWell(
                              onTap: () => setState(() => _images.removeAt(i)),
                              child: Container(padding: const EdgeInsets.all(4), decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle), child: const Icon(LucideIcons.x, size: 14, color: AppColors.error)),
                            ),
                          ),
                          if (i > 0)
                            Positioned(
                              right: 2,
                              bottom: 2,
                              child: InkWell(
                                onTap: () => setState(() => _images.insert(0, _images.removeAt(i))),
                                child: Container(padding: const EdgeInsets.all(4), decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle), child: const Icon(LucideIcons.star, size: 14, color: AppColors.navy)),
                              ),
                            ),
                        ]),
                      ),
                    if (_images.length < 8)
                      InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: _uploading ? null : _photoSheet,
                        child: Container(
                          width: 96,
                          decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.accent, width: 1.4)),
                          child: Center(
                            child: _uploading
                                ? const SizedBox(width: 24, height: 24, child: CircularProgressIndicator(strokeWidth: 2.5))
                                : const Column(mainAxisSize: MainAxisSize.min, children: [Icon(LucideIcons.imagePlus, color: AppColors.accentText), SizedBox(height: 4), Text('Add', style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.accentText))]),
                          ),
                        ),
                      ),
                  ]),
                ),
                const SizedBox(height: Space.lg),
                AppTextField(label: 'Product title', controller: _title, maxLength: 160, hint: 'Brand + model + key spec', errorText: e?.fieldError('title'), textCapitalization: TextCapitalization.sentences, validator: (v) => (v?.trim().length ?? 0) < 5 ? 'Use at least 5 characters' : null),
                SelectField<Category>(
                  label: 'Category',
                  options: cats,
                  display: (c) => c.name,
                  initialValue: _category,
                  searchable: false,
                  validator: (v) => v == null ? 'Choose a category' : null,
                  onChanged: (c) => setState(() {
                    _category = c;
                    _sub = null;
                    _child = null;
                  }),
                ),
                if (_category != null && _category!.children.isNotEmpty)
                  SelectField<Category>(key: ValueKey('sub-${_category!.id}'), label: 'Sub-category', optional: true, options: _category!.children, display: (c) => c.name, initialValue: _sub, searchable: false, onChanged: (c) => setState(() {
                    _sub = c;
                    _child = null;
                  })),
                if (_sub != null && _sub!.children.isNotEmpty)
                  SelectField<Category>(key: ValueKey('child-${_sub!.id}'), label: 'Child category', optional: true, options: _sub!.children, display: (c) => c.name, initialValue: _child, searchable: false, onChanged: (c) => _child = c),
                ref.watch(_brandsProvider).maybeWhen(
                  data: (brands) => brands.isEmpty
                      ? const SizedBox.shrink()
                      : SelectField<Json>(
                          label: 'Brand',
                          optional: true,
                          options: brands,
                          display: (b) => str(b['name']),
                          initialValue: brands.where((b) => idOf(b) == _brandId).firstOrNull,
                          onChanged: (b) => _brandId = b == null ? null : idOf(b),
                        ),
                  orElse: () => const SizedBox.shrink(),
                ),
                AppTextField(label: 'Product type', optional: true, controller: _type, maxLength: 80, hint: 'Low speed, High speed, Passenger, Loader…'),
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(
                    flex: 3,
                    child: AppTextField(
                      label: 'Price (₹)',
                      optional: true,
                      controller: _price,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d.]')), LengthLimitingTextInputFormatter(11)],
                      helper: 'Empty = price on request',
                      validator: (v) => (v == null || v.isEmpty) ? null : ((double.tryParse(v) ?? 0) <= 0 ? 'Invalid price' : null),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(flex: 2, child: SelectField<String>(label: 'Per', options: kUnits, display: (u) => u, initialValue: _priceUnit, searchable: false, onChanged: (u) => _priceUnit = u ?? 'Piece')),
                ]),
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(flex: 3, child: AppTextField(label: 'Minimum order', controller: _moq, keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly], validator: (v) => (int.tryParse(v ?? '') ?? 0) < 1 ? 'Minimum 1' : null)),
                  const SizedBox(width: 10),
                  Expanded(flex: 2, child: SelectField<String>(label: 'Unit', options: kUnits, display: (u) => u, initialValue: _moqUnit, searchable: false, onChanged: (u) => _moqUnit = u ?? 'Piece')),
                ]),
                AppTextField(label: 'Short description', optional: true, controller: _short, maxLength: 300),
                AppTextField(label: 'Full description', optional: true, controller: _desc, maxLines: 5, maxLength: 8000),
                AppTextField(label: 'Search keywords', optional: true, controller: _tags, hint: 'wireless earbuds, bluetooth'),
                Row(children: [
                  const Expanded(child: FieldLabel('Product variants (optional)')),
                  TextButton.icon(
                    onPressed: _variants.length >= 30 ? null : () => setState(() => _variants.add((TextEditingController(), TextEditingController(), TextEditingController()))),
                    icon: const Icon(LucideIcons.plus, size: 16),
                    label: const Text('Add variant'),
                  ),
                ]),
                const Text('Colour, size or model with its own price — buyers pick one in the cart.', style: TextStyle(fontSize: 12, color: AppColors.muted)),
                const SizedBox(height: 6),
                for (final (i, (n, pr, m)) in _variants.indexed)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Row(children: [
                      Expanded(flex: 4, child: TextField(controller: n, decoration: const InputDecoration(hintText: 'Variant name'))),
                      const SizedBox(width: 6),
                      Expanded(flex: 3, child: TextField(controller: pr, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(hintText: '₹ price'))),
                      const SizedBox(width: 6),
                      Expanded(flex: 2, child: TextField(controller: m, keyboardType: TextInputType.number, decoration: const InputDecoration(hintText: 'MOQ'))),
                      IconButton(tooltip: 'Remove variant', onPressed: () => setState(() => _variants.removeAt(i)), icon: const Icon(LucideIcons.trash2, size: 18)),
                    ]),
                  ),
                ListingDetailsEditor(value: _listingDetails, onChanged: (v) => setState(() => _listingDetails = v)),
                const SizedBox(height: Space.md),
                Row(children: [
                  const Expanded(child: FieldLabel('Specifications')),
                  TextButton.icon(onPressed: _specs.length >= 30 ? null : () => setState(() => _addSpec()), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add row')),
                ]),
                for (var i = 0; i < _specs.length; i++)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Row(children: [
                      Expanded(child: TextField(controller: _specs[i].$1, decoration: const InputDecoration(hintText: 'e.g. Range'))),
                      const SizedBox(width: 8),
                      Expanded(child: TextField(controller: _specs[i].$2, decoration: const InputDecoration(hintText: 'e.g. 120 km'))),
                      IconButton(tooltip: 'Remove row', onPressed: () => setState(() => _specs.removeAt(i)), icon: const Icon(LucideIcons.x, size: 18)),
                    ]),
                  ),
              ]),
            ),
      bottomNavigationBar: _loading
          ? null
          : SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(Space.gutter, 8, Space.gutter, 10),
                child: BusyButton(label: _isNew ? 'Submit for review' : 'Save & resubmit', busy: _busy || _uploading, onPressed: _save),
              ),
            ),
    );
  }
}
