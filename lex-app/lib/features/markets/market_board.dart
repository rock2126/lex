import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../core/l10n/app_messages.dart';
import 'instrument_icon.dart';
import 'market_book.dart';
import 'market_session.dart';
import 'quote_view.dart';
import 'symbol_list.dart';

class MarketBoard extends StatefulWidget {
  const MarketBoard(
      {required this.book,
      required this.watch,
      required this.toggle,
      required this.save,
      required this.open,
      required this.order,
      required this.details,
      required this.refresh,
      super.key});
  final MarketBook book;
  final Set<String> watch;
  final ValueChanged<String> toggle;
  final ValueChanged<Set<String>> save;
  final ValueChanged<Instrument> open, details;
  final void Function(Instrument, String) order;
  final Future<void> Function() refresh;
  @override
  State<MarketBoard> createState() => _MarketBoardState();
}

class _MarketBoardState extends State<MarketBoard> {
  final _search = TextEditingController();
  bool _searching = false;
  bool _detailed = true;
  MarketGroup _filter = MarketGroup.all;
  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _edit() async {
    final rows = filterSymbols(
        widget.book.rows, widget.watch, MarketGroup.favorites, '');
    final chosen = await showModalBottomSheet<Set<String>>(
        context: context,
        showDragHandle: true,
        useSafeArea: true,
        isScrollControlled: true,
        builder: (_) => FractionallySizedBox(
            heightFactor: .76, child: WatchEditor(items: rows)));
    if (mounted && chosen != null) {
      // A temporarily unavailable instrument should keep its saved preference.
      widget.save({
        ...chosen,
        ...widget.watch.where((s) => !rows.any((r) => r['symbol'] == s))
      });
    }
  }

  double _drag = 0;
  Future<void> _commands(Instrument row) async {
    final book = widget.book;
    FocusManager.instance.primaryFocus?.unfocus();
    final name = '${row['symbol']}';
    final starred = widget.watch.contains(name);
    final picked = await showModalBottomSheet<String>(
        context: context,
        useSafeArea: true,
        showDragHandle: true,
        isScrollControlled: true,
        builder: (ctx) => SafeArea(
            child: SingleChildScrollView(
                padding: const EdgeInsets.only(bottom: 14),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  ListTile(
                      leading: InstrumentIcon(name, size: 32),
                      title: Text(name, style: prices),
                      subtitle: Text(symbolLabel(row, context.displayStrings),
                          maxLines: 1, overflow: TextOverflow.ellipsis),
                      trailing: IconButton(
                          tooltip: starred
                              ? context.displayStrings.unstar
                              : context.displayStrings.star,
                          icon: Icon(
                              starred
                                  ? Icons.star_rounded
                                  : Icons.star_outline_rounded,
                              color: starred
                                  ? const Color(0xffdc9b18)
                                  : ctx.muted),
                          onPressed: () => Navigator.pop(ctx, 'watch'))),
                  Padding(
                      padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
                      child: QuoteFrame(
                          listenable: book.frames,
                          builder: (context, _) {
                            final price = book.price(row);
                            final rules = price.rules;
                            final note = price.session.closed
                                ? price.session
                                    .description(context.displayStrings)
                                : !price.executable
                                    ? price.title(context.displayStrings)
                                    : !rules.allows(true) ||
                                            !rules.allows(false)
                                        ? rules.restriction(
                                                true, context.displayStrings) ??
                                            rules.restriction(
                                                false, context.displayStrings)
                                        : null;
                            return Column(children: [
                              TwoWayPrice(
                                  quote: price.live,
                                  last: price.last,
                                  digits: digitsOf(price.row),
                                  canBuy: price.canOrder('BUY'),
                                  canSell: price.canOrder('SELL'),
                                  disabledLabel: price.executable
                                      ? null
                                      : price.last == null
                                          ? price.title(context.displayStrings)
                                          : context.displayStrings.last,
                                  select: (s) => Navigator.pop(ctx, s)),
                              if (note != null)
                                Padding(
                                    padding: const EdgeInsets.only(top: 10),
                                    child: Text(note,
                                        style: TextStyle(
                                            fontSize: 13,
                                            color: context.muted))),
                            ]);
                          })),
                  const Divider(),
                  ListTile(
                      leading: const Icon(Icons.candlestick_chart_outlined),
                      title: Text(context.displayStrings.viewChart),
                      onTap: () => Navigator.pop(ctx, 'chart')),
                  ListTile(
                      leading: const Icon(Icons.description_outlined),
                      title: Text(context.displayStrings.contractDetails),
                      onTap: () => Navigator.pop(ctx, 'details'))
                ]))));
    if (!mounted || picked == null) return;
    final current = widget.book.current(row);
    if (current == null) return;
    switch (picked) {
      case 'watch':
        widget.toggle(name);
      case 'chart':
        widget.open(current);
      case 'details':
        widget.details(current);
      case 'BUY' || 'SELL':
        widget.order(current, picked);
    }
  }

  void _endSearch() {
    FocusScope.of(context).unfocus();
    setState(() {
      _searching = false;
      _search.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    final preferences = DisplayScope.of(context);
    final detailed = preferences?.detailed ?? _detailed;
    final rows = widget.book.rows;
    final labels = MarketGroup.values.where((group) =>
        group.code == null ||
        rows.any((row) => '${row['classify']}' == group.code));
    final group =
        _searching || !labels.contains(_filter) ? MarketGroup.all : _filter;
    final visible = filterSymbols(
        rows, widget.watch, group, _search.text, context.displayStrings);
    void open(Instrument row) {
      FocusScope.of(context).unfocus();
      widget.open(row);
    }

    return LayoutBuilder(builder: (context, space) {
      if (space.maxHeight < 72) return const SizedBox.shrink();
      return Column(children: [
        if (_searching)
          Padding(
              padding: const EdgeInsets.fromLTRB(6, 4, 12, 4),
              child: Row(children: [
                IconButton(
                    tooltip: context.displayStrings.exitSearch,
                    onPressed: _endSearch,
                    icon: const Icon(Icons.arrow_back)),
                Expanded(
                    child: SymbolSearch(
                        autofocus: true,
                        controller: _search,
                        changed: (_) => setState(() {})))
              ]))
        else
          Row(children: [
            const SizedBox(width: 14),
            Text(context.displayStrings.quotes,
                style:
                    const TextStyle(fontSize: 19, fontWeight: FontWeight.w600)),
            const SizedBox(width: 10),
            Expanded(child: _MarketCount(book: widget.book, visible: visible)),
            if (group == MarketGroup.favorites && visible.isNotEmpty)
              IconButton(
                  tooltip: context.displayStrings.editFavorites,
                  onPressed: _edit,
                  icon: const Icon(Icons.edit_outlined, size: 21)),
            IconButton(
                tooltip: detailed
                    ? context.displayStrings.compactQuotes
                    : context.displayStrings.detailedQuotes,
                onPressed: () {
                  if (preferences == null) {
                    setState(() => _detailed = !detailed);
                  } else {
                    DisplayScope.update(context, detailed: !detailed);
                  }
                },
                icon: Icon(
                    detailed ? Icons.view_headline : Icons.view_agenda_outlined,
                    size: 22)),
            IconButton(
                tooltip: context.displayStrings.searchInstruments,
                onPressed: () => setState(() => _searching = true),
                icon: const Icon(Icons.search))
          ]),
        if (!_searching && space.maxHeight > 145)
          SizedBox(
              height: 43,
              child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  children: [
                    for (final name in labels)
                      Semantics(
                          selected: name == group,
                          button: true,
                          child: InkWell(
                              onTap: () => setState(() => _filter = name),
                              child: Container(
                                  alignment: Alignment.center,
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 12),
                                  decoration: BoxDecoration(
                                      border: Border(
                                          bottom: BorderSide(
                                              width: 2.5,
                                              color: name == group
                                                  ? context.palette.primary
                                                  : Colors.transparent))),
                                  child: Text(
                                      name.title(context.displayStrings),
                                      style: TextStyle(
                                          fontSize: 15,
                                          fontWeight: name == group
                                              ? FontWeight.w600
                                              : FontWeight.w400,
                                          color: name == group
                                              ? context.palette.primary
                                              : context.muted)))))
                  ])),
        if (space.maxHeight > 185) const QuoteColumns(),
        Expanded(
            child: RefreshIndicator(
                onRefresh: widget.refresh,
                child: ListView.separated(
                    key: PageStorageKey(_searching
                        ? 'search.${_search.text}'
                        : 'quotes.$group'),
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    physics: const AlwaysScrollableScrollPhysics(),
                    itemCount: visible.isEmpty ? 1 : visible.length,
                    separatorBuilder: (_, __) => const Divider(indent: 42),
                    itemBuilder: (_, i) {
                      if (visible.isEmpty) {
                        return Padding(
                            padding: const EdgeInsets.all(25),
                            child: Column(children: [
                              Icon(
                                  _searching
                                      ? Icons.search_off
                                      : Icons.star_outline_rounded,
                                  size: 34,
                                  color: context.muted),
                              const SizedBox(height: 12),
                              Text(
                                  _searching
                                      ? context.displayStrings.noMatch
                                      : group == MarketGroup.favorites
                                          ? context.displayStrings.favoritesHint
                                          : context
                                              .displayStrings.noInstruments,
                                  textAlign: TextAlign.center),
                              if (_searching || group == MarketGroup.favorites)
                                TextButton(
                                    onPressed: _searching
                                        ? _endSearch
                                        : () => setState(
                                            () => _filter = MarketGroup.all),
                                    child: Text(_searching
                                        ? context.displayStrings.backToQuotes
                                        : context
                                            .displayStrings.allInstruments))
                            ]));
                      }
                      final row = visible[i];
                      final name = '${row['symbol']}';
                      return GestureDetector(
                          key: ValueKey(instrumentKey(row)),
                          onHorizontalDragStart: (_) => _drag = 0,
                          onHorizontalDragUpdate: (e) => _drag += e.delta.dx,
                          onHorizontalDragEnd: (_) {
                            if (_drag < -48) _commands(row);
                          },
                          child: QuoteFrame(
                              listenable: widget.book.frames,
                              builder: (_, __) => MarketRow(
                                  price: widget.book.price(row),
                                  starred: widget.watch.contains(name),
                                  detailed: detailed,
                                  toggle: () => widget.toggle(name),
                                  open: () => open(row),
                                  details: () => _commands(row),
                                  order: (side) => widget.order(row, side))));
                    })))
      ]);
    });
  }
}

class _MarketCount extends StatelessWidget {
  const _MarketCount({required this.book, required this.visible});
  final MarketBook book;
  final List<Instrument> visible;
  @override
  Widget build(BuildContext context) => QuoteFrame(
      listenable: book.frames,
      builder: (_, __) {
        final now = DateTime.now();
        int active = 0, closed = 0, expired = 0;
        final sessions = <DateTime?>{};
        for (final row in visible) {
          final price = book.price(row, at: now);
          if (price.session.closed) {
            closed++;
            sessions.add(price.session.nextOpen);
          } else if (price.live != null) {
            active++;
          } else if (price.expired) {
            expired++;
          }
        }
        final open = sessions.length == 1 ? sessions.first : null;
        final count = visible.length;
        final label = count == 0
            ? context.displayStrings.zeroInstruments
            : closed == count
                ? open != null
                    ? context.displayStrings.opensAt(
                        localStamp(open, strings: context.displayStrings))
                    : context.displayStrings.closedCount(closed)
                : book.reconnecting
                    ? context.displayStrings.reconnecting
                    : [
                        if (active > 0)
                          context.displayStrings.liveCount(active),
                        if (closed > 0)
                          context.displayStrings.closedTotal(closed),
                        if (expired > 0)
                          context.displayStrings.expiredCount(expired),
                        if (count > closed + active + expired)
                          context.displayStrings
                              .waitingCount(count - closed - active - expired)
                      ].join(' · ');
        return Align(
            alignment: Alignment.centerLeft,
            child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(label,
                    style: TextStyle(
                        fontSize: 12,
                        color: active == count && count > 0
                            ? context.gain
                            : context.muted))));
      });
}
