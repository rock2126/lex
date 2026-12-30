import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/theme/app_theme.dart';
import 'instrument_icon.dart';
import 'market_book.dart';
import 'market_session.dart';
import 'quote_view.dart';
import 'symbol_list.dart';

class InstrumentPage extends StatelessWidget {
  const InstrumentPage(
      {required this.book,
      required this.symbol,
      required this.order,
      this.chart,
      super.key});
  final MarketBook book;
  final Instrument symbol;
  final VoidCallback? chart;
  final ValueChanged<String> order;
  String _hm(int m) =>
      '${(m ~/ 60).toString().padLeft(2, '0')}:${(m % 60).toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    final name = '${symbol['symbol']}';
    final config = symbol['symbolConf'];
    final hours = book.hours(symbol);
    Widget line(String label, Object? value) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Flexible(
              flex: 2,
              child: Text(label, style: TextStyle(color: context.muted))),
          const SizedBox(width: 12),
          Expanded(
              child: Text('${value ?? '—'}',
                  textAlign: TextAlign.end, style: prices))
        ]));
    return Scaffold(
        appBar: AppBar(title: Text(context.displayStrings.symbolDetails(name))),
        body: SafeArea(
            child: ListView(padding: const EdgeInsets.all(14), children: [
          Card(
              child: Column(children: [
            ListTile(
                leading: InstrumentIcon(name),
                title: Text(symbolLabel(symbol, context.displayStrings),
                    style: prices),
                trailing: chart == null
                    ? null
                    : IconButton(
                        tooltip: context.displayStrings.viewChart,
                        onPressed: chart,
                        icon: const Icon(Icons.candlestick_chart_outlined))),
            QuoteFrame(
                listenable: book.frames,
                builder: (context, _) {
                  final p = book.price(symbol);
                  return Column(children: [
                    line(
                        context.displayStrings.marketStatus,
                        p.session.closed
                            ? p.session.description(context.displayStrings)
                            : p.title(context.displayStrings)),
                    if (p.session.closed)
                      line(context.displayStrings.closingPrice,
                          p.close?.toStringAsFixed(digitsOf(symbol))),
                    if (p.last != null) ...[
                      line(
                          context.displayStrings.lastQuoteTime,
                          localStamp(
                              DateTime.fromMillisecondsSinceEpoch(p.last!.time),
                              seconds: true,
                              strings: context.displayStrings)),
                      line(context.displayStrings.sellBuy,
                          '${p.last!.bid.toStringAsFixed(digitsOf(symbol))} / ${p.last!.ask.toStringAsFixed(digitsOf(symbol))}'),
                    ],
                    line(context.displayStrings.spread, p.spread),
                    if (!p.session.closed)
                      Padding(
                          padding: const EdgeInsets.all(12),
                          child: TwoWayPrice(
                              digits: digitsOf(symbol),
                              quote: p.live,
                              canBuy: p.canOrder("BUY"),
                              canSell: p.canOrder("SELL"),
                              disabledLabel: p.executable
                                  ? null
                                  : p.title(context.displayStrings),
                              select: (side) {
                                // Use the same origin as chart/list tickets, so a
                                // direct receipt link can return to the Trade tab.
                                Navigator.pop(context);
                                order(side);
                              })),
                  ]);
                })
          ])),
          MenuGroup(context.displayStrings.contractSpecs, [
            line(context.displayStrings.permission,
                book.rules(symbol).title(context.displayStrings)),
            line(
                context.displayStrings.minDistance,
                book.rules(symbol).level == null
                    ? null
                    : context.displayStrings.points(book.rules(symbol).level)),
            line(context.displayStrings.contractSize,
                config?['contractSize'] ?? symbol['contractSize']),
            line(context.displayStrings.precision, symbol['symbolDecimal']),
            line(context.displayStrings.minLots, config?['minTrade']),
            line(context.displayStrings.lotStep, config?['tradeStep']),
            line(context.displayStrings.maxLots, config?['maxTrade']),
            line(context.displayStrings.marginCurrency,
                config?['prepaymentCurrency']),
            line(context.displayStrings.profitCurrency,
                config?['profitCurrency']),
          ]),
          if (hours != null)
            MenuGroup(context.displayStrings.tradingHours(hours.zone.name), [
              for (final (index, day) in [
                context.displayStrings.monday,
                context.displayStrings.tuesday,
                context.displayStrings.wednesday,
                context.displayStrings.thursday,
                context.displayStrings.friday,
                context.displayStrings.saturday,
                context.displayStrings.sunday
              ].indexed)
                line(
                    context.displayStrings.weekday(day),
                    hours.days[index + 1]?.isNotEmpty == true
                        ? hours.days[index + 1]!
                            .map((r) => '${_hm(r.$1)} – ${_hm(r.$2)}')
                            .join('\n')
                        : context.displayStrings.marketClosed)
            ]),
          if (hours != null)
            Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Text(context.displayStrings.hoursNote,
                    style: TextStyle(fontSize: 12, color: context.muted))),
        ])));
  }
}
