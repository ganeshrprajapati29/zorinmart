import 'package:flutter/material.dart';

import '../core/network/api_client.dart';
import '../core/theme/tokens.dart';
import 'common.dart';
import 'states.dart';

typedef PageFetcher<T> = Future<Paged<T>> Function(int page);

/// Infinite, pull-to-refreshable list or 2-column grid over a paginated endpoint.
/// Give it a new [Key] when its query changes to restart from page 1.
class PagedView<T> extends StatefulWidget {
  const PagedView({
    super.key,
    required this.fetch,
    required this.itemBuilder,
    this.grid = false,
    this.headerSlivers = const [],
    this.empty,
    this.padding = const EdgeInsets.fromLTRB(Space.gutter, Space.sm, Space.gutter, Space.xl),
    this.onTotal,
    this.gridExtent,
    this.separator = Space.sm,
  });

  final PageFetcher<T> fetch;
  final Widget Function(BuildContext, T item, int index) itemBuilder;
  final bool grid;
  final List<Widget> headerSlivers;
  final Widget? empty;
  final EdgeInsets padding;
  final ValueChanged<int>? onTotal;
  /// Item height for a given column width (grid mode).
  final double Function(BuildContext, double width)? gridExtent;
  final double separator;

  @override
  State<PagedView<T>> createState() => PagedViewState<T>();
}

class PagedViewState<T> extends State<PagedView<T>> {
  final List<T> _items = [];
  int _page = 0;
  bool _hasNext = true;
  bool _loading = false;
  Object? _error;

  List<T> get items => List.unmodifiable(_items);

  @override
  void initState() {
    super.initState();
    _loadMore();
  }

  Future<void> refresh() async {
    setState(() {
      _items.clear();
      _page = 0;
      _hasNext = true;
      _error = null;
    });
    await _loadMore();
  }

  /// Replace an item in place (e.g. after a status change) without refetching.
  void replaceWhere(bool Function(T) test, T next) {
    final i = _items.indexWhere(test);
    if (i >= 0) setState(() => _items[i] = next);
  }

  Future<void> _loadMore() async {
    if (_loading || !_hasNext) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await widget.fetch(_page + 1);
      if (!mounted) return;
      setState(() {
        _items.addAll(res.items);
        _page = res.page;
        _hasNext = res.hasNextPage && res.items.isNotEmpty;
      });
      widget.onTotal?.call(res.total);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Widget _grid(int count, IndexedWidgetBuilder builder) => SliverLayoutBuilder(builder: (context, c) {
        final w = (c.crossAxisExtent - Space.sm) / 2;
        return SliverGrid.builder(
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            mainAxisSpacing: Space.sm,
            crossAxisSpacing: Space.sm,
            mainAxisExtent: widget.gridExtent?.call(context, w) ?? w * 1.8,
          ),
          itemCount: count,
          itemBuilder: builder,
        );
      });

  bool _onScroll(ScrollNotification n) {
    if (n.metrics.axis == Axis.vertical && n.metrics.extentAfter < 600) _loadMore();
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final firstLoad = _items.isEmpty && _loading;
    final failedFirst = _items.isEmpty && _error != null;
    final isEmpty = _items.isEmpty && !_loading && _error == null && !_hasNext;

    Widget body;
    if (firstLoad) {
      body = widget.grid
          ? SliverPadding(padding: widget.padding, sliver: _grid(4, (_, _) => const ProductCardSkeleton()))
          : const SliverToBoxAdapter(child: ListSkeleton());
    } else if (failedFirst) {
      body = SliverFillRemaining(hasScrollBody: false, child: ErrorState(error: _error!, onRetry: refresh));
    } else if (isEmpty) {
      body = SliverFillRemaining(hasScrollBody: false, child: widget.empty ?? const EmptyState(title: 'Nothing here yet'));
    } else if (widget.grid) {
      body = SliverPadding(padding: widget.padding.copyWith(bottom: 0), sliver: _grid(_items.length, (c, i) => widget.itemBuilder(c, _items[i], i)));
    } else {
      body = SliverPadding(
        padding: widget.padding.copyWith(bottom: 0),
        sliver: SliverList.separated(
          itemCount: _items.length,
          separatorBuilder: (_, _) => SizedBox(height: widget.separator),
          itemBuilder: (c, i) => widget.itemBuilder(c, _items[i], i),
        ),
      );
    }

    final footer = _items.isEmpty
        ? const SliverToBoxAdapter(child: SizedBox.shrink())
        : SliverToBoxAdapter(
            child: Padding(
              padding: EdgeInsets.fromLTRB(Space.gutter, Space.md, Space.gutter, widget.padding.bottom + MediaQuery.paddingOf(context).bottom),
              child: Center(
                child: _error != null
                    ? TextButton(onPressed: _loadMore, child: Text('${errorMessage(_error!)}  Retry'))
                    : _loading
                        ? const SizedBox(width: 24, height: 24, child: CircularProgressIndicator(strokeWidth: 2.5))
                        : !_hasNext
                            ? const Text("You've reached the end", style: TextStyle(color: AppColors.subtle, fontSize: 12.5))
                            : const SizedBox.shrink(),
              ),
            ),
          );

    return NotificationListener<ScrollNotification>(
      onNotification: _onScroll,
      child: RefreshIndicator(
        onRefresh: refresh,
        color: AppColors.accent,
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [...widget.headerSlivers, body, footer],
        ),
      ),
    );
  }
}
