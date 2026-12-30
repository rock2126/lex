import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/theme/app_theme.dart';
import 'instrument_icon.dart';
import 'market_book.dart';
import 'quote_view.dart';

enum MarketGroup {
  all,
  favorites,
  forex('30'),
  commodities('20'),
  indices('40'),
  stocks('50'),
  crypto('10');

  const MarketGroup([this.code]);
  final String? code;
  String title(DisplayStrings strings) => switch (this) {
        all => strings.all,
        favorites => strings.favorites,
        forex => strings.forex,
        commodities => strings.commodities,
        indices => strings.indices,
        stocks => strings.stocks,
        crypto => strings.crypto
      };
}

String? _assetName(String code, DisplayStrings strings) => switch (code) {
      'XAUUSD' => strings.gold,
      'XAGUSD' => strings.silver,
      'UKOIL' => strings.brent,
      'USOIL' => strings.wti,
      'BTC' => strings.bitcoin,
      'ETH' => strings.ethereum,
      'AAPL' => strings.apple,
      'NVDA' => strings.nvidia,
      'MSFT' => strings.microsoft,
      'AMZN' => strings.amazon,
      'GOOG' => strings.google,
      'TSLA' => strings.tesla,
      'META' => strings.meta,
      'AMD' => strings.amd,
      'NAS100' => strings.nasdaq,
      'US30' => strings.dow,
      'US500' => strings.sp500,
      _ => null
    };
String? _currencyName(String code, DisplayStrings strings) => switch (code) {
      'USD' => strings.usd,
      'EUR' => strings.eur,
      'JPY' => strings.jpy,
      'CHF' => strings.chf,
      'GBP' => strings.gbp,
      'AUD' => strings.aud,
      'CAD' => strings.cad,
      'NZD' => strings.nzd,
      'HKD' => strings.hkd,
      'CNH' => strings.cnh,
      _ => null
    };
String symbolLabel(Instrument row, DisplayStrings strings) {
  final name = '${row['symbol']}';
  final asset = _assetName(name, strings);
  if (asset != null) return asset;
  if (name.length == 6) {
    final base = _currencyName(name.substring(0, 3), strings);
    final quote = _currencyName(name.substring(3), strings);
    if (base != null && quote != null) return '$base / $quote';
  }
  for (final value in [
    row['alias'],
    row['remark'],
    MarketGroup.values
        .where((group) => group.code == '${row['classify']}')
        .firstOrNull
        ?.title(strings)
  ]) {
    if (value is String && value.trim().isNotEmpty && value != name) {
      return value.trim();
    }
  }
  return name;
}

String searchKey(String input) =>
    input.toUpperCase().replaceAll(RegExp(r'[\s/／._-]+'), '');
List<Instrument> filterSymbols(
    List<Instrument> rows, Set<String> watch, MarketGroup group, String input,
    [DisplayStrings strings = defaultStrings]) {
  final query = searchKey(input);
  final matches = <Instrument>[];
  for (final row in rows) {
    final name = '${row['symbol']}';
    if (group == MarketGroup.favorites && !watch.contains(name)) continue;
    if (group != MarketGroup.favorites &&
        group != MarketGroup.all &&
        '${row['classify']}' != group.code) {
      continue;
    }
    if (query.isEmpty ||
        [
          name,
          symbolLabel(row, strings),
          row['alias'],
          row['remark'],
          row['subSymbol']
        ].whereType<String>().any((s) => searchKey(s).contains(query))) {
      matches.add(row);
    }
  }
  if (group == MarketGroup.favorites) {
    final order = {for (final item in watch.indexed) item.$2: item.$1};
    matches.sort((a, b) => order[a['symbol']]!.compareTo(order[b['symbol']]!));
  } else if (query.isNotEmpty) {
    int rank(Instrument row) {
      final name = searchKey('${row['symbol']}');
      return name == query
          ? 0
          : name.startsWith(query)
              ? 1
              : 2;
    }

    matches.sort((a, b) => rank(a).compareTo(rank(b)));
  }
  return matches;
}

class SymbolSearch extends StatelessWidget {
  const SymbolSearch(
      {required this.controller,
      required this.changed,
      this.autofocus = false,
      super.key});
  final TextEditingController controller;
  final ValueChanged<String> changed;
  final bool autofocus;
  @override
  Widget build(BuildContext context) => TextField(
      controller: controller,
      onChanged: changed,
      autofocus: autofocus,
      autocorrect: false,
      enableSuggestions: false,
      textInputAction: TextInputAction.search,
      decoration: InputDecoration(
          hintText: context.displayStrings.searchHint,
          hintStyle: TextStyle(fontSize: 14, color: context.muted),
          prefixIcon: const Icon(Icons.search, size: 21),
          suffixIcon: controller.text.isEmpty
              ? null
              : IconButton(
                  tooltip: context.displayStrings.clearSearch,
                  icon: const Icon(Icons.close, size: 18),
                  onPressed: () {
                    controller.clear();
                    changed('');
                  }),
          isDense: true,
          contentPadding: const EdgeInsets.symmetric(vertical: 10)));
}

class SymbolPicker extends StatefulWidget {
  const SymbolPicker(
      {required this.book,
      required this.selected,
      required this.watch,
      super.key});
  final MarketBook book;
  final Instrument selected;
  final Set<String> watch;
  @override
  State<SymbolPicker> createState() => _SymbolPickerState();
}

class _SymbolPickerState extends State<SymbolPicker> {
  final _query = TextEditingController();
  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final list = filterSymbols(widget.book.rows, widget.watch, MarketGroup.all,
        _query.text, context.displayStrings);
    if (_query.text.isEmpty) {
      final fav = filterSymbols(list, widget.watch, MarketGroup.favorites, '');
      list.removeWhere(fav.contains);
      list.insertAll(0, fav);
    }
    return SafeArea(
        child: Padding(
            padding: EdgeInsets.only(
                bottom: MediaQuery.viewInsetsOf(context).bottom),
            child: Column(children: [
              Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  child: SymbolSearch(
                      controller: _query, changed: (_) => setState(() {}))),
              const SizedBox(height: 8),
              Expanded(
                  child: list.isEmpty
                      ? Center(child: Text(context.displayStrings.noMatch))
                      : ListView.builder(
                          key: ValueKey(_query.text),
                          keyboardDismissBehavior:
                              ScrollViewKeyboardDismissBehavior.onDrag,
                          itemCount: list.length,
                          itemBuilder: (_, i) {
                            final row = list[i];
                            final selected = instrumentKey(row) ==
                                instrumentKey(widget.selected);
                            return ListTile(
                                title: Text('${row['symbol']}', style: prices),
                                subtitle: Text(
                                    symbolLabel(row, context.displayStrings),
                                    overflow: TextOverflow.ellipsis,
                                    maxLines: 1),
                                selected: selected,
                                leading: selected
                                    ? const Icon(Icons.check)
                                    : InstrumentIcon('${row['symbol']}'),
                                trailing: QuoteFrame(
                                    listenable: widget.book.frames,
                                    builder: (_, __) {
                                      final price = widget.book.price(row);
                                      return Column(
                                          mainAxisSize: MainAxisSize.min,
                                          crossAxisAlignment:
                                              CrossAxisAlignment.end,
                                          children: [
                                            if (price.bid != null)
                                              Text(
                                                  price.bid!.toStringAsFixed(
                                                      digitsOf(row)),
                                                  style: prices.copyWith(
                                                      color: price.executable
                                                          ? context.ink
                                                          : context.muted)),
                                            if (!price.executable)
                                              Text(
                                                  price.title(
                                                      context.displayStrings),
                                                  style: TextStyle(
                                                      fontSize: 12,
                                                      color: context.muted)),
                                          ]);
                                    }),
                                onTap: () => Navigator.pop(context, row));
                          }))
            ])));
  }
}

class WatchEditor extends StatefulWidget {
  const WatchEditor({required this.items, super.key});
  final List<Instrument> items;
  @override
  State<WatchEditor> createState() => _WatchEditorState();
}

class _WatchEditorState extends State<WatchEditor> {
  late final rows = [...widget.items];
  @override
  Widget build(BuildContext context) => SafeArea(
          child: Column(children: [
        Padding(
            padding: const EdgeInsets.fromLTRB(18, 0, 12, 5),
            child: Row(children: [
              Expanded(
                  child: Text(context.displayStrings.editFavorites,
                      style: const TextStyle(
                          fontSize: 19, fontWeight: FontWeight.w600))),
              TextButton(
                  onPressed: () => Navigator.pop(context,
                      <String>{for (final r in rows) '${r['symbol']}'}),
                  child: Text(context.displayStrings.done))
            ])),
        Expanded(
            child: rows.isEmpty
                ? Center(child: Text(context.displayStrings.emptyFavorites))
                : ReorderableListView.builder(
                    buildDefaultDragHandles: false,
                    itemCount: rows.length,
                    onReorderItem: (from, to) => setState(() {
                          rows.insert(to, rows.removeAt(from));
                        }),
                    itemBuilder: (_, i) {
                      final row = rows[i];
                      return ListTile(
                          key: ValueKey(instrumentKey(row)),
                          leading: IconButton(
                              tooltip: context.displayStrings
                                  .removeSymbol(row['symbol']),
                              icon: Icon(Icons.remove_circle_outline,
                                  color: context.loss),
                              onPressed: () =>
                                  setState(() => rows.removeAt(i))),
                          title: Text('${row['symbol']}', style: prices),
                          subtitle: Text(
                              symbolLabel(row, context.displayStrings),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis),
                          trailing: ReorderableDragStartListener(
                              index: i,
                              child: const SizedBox.square(
                                  dimension: 44,
                                  child: Icon(Icons.drag_handle))));
                    }))
      ]));
}
