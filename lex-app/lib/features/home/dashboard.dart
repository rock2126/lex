import 'strategies.dart';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';
import '../../core/theme/app_theme.dart';
import '../insights/insights_page.dart';
import '../insights/insights_repository.dart';
import '../markets/chart_history.dart';
import '../markets/instrument_icon.dart';
import '../markets/market_book.dart';
import '../markets/market_session.dart';
import '../markets/symbol_list.dart';
import '../markets/quote_view.dart';
import '../profile/risk_disclosure_page.dart';
import '../social/social_page.dart';
import '../social/social_repository.dart';

class Dashboard extends StatelessWidget {
  const Dashboard(
      {required this.api,
      required this.accountSummary,
      required this.loading,
      required this.failed,
      required this.insights,
      required this.rows,
      required this.accountId,
      required this.book,
      required this.open,
      required this.trade,
      required this.switchAccount,
      required this.refresh,
      super.key});
  final LexApiClient api;
  final String accountId;
  final Widget accountSummary;
  final bool loading, failed;
  final InsightsRepository insights;
  final List<Instrument> rows;
  final MarketBook book;
  final void Function(Instrument, {String? interval}) open;
  final VoidCallback trade, switchAccount;
  final Future<void> Function() refresh;
  double? _change(Instrument row) => book.price(row).change;

  String _quoteCaption(BuildContext context, MarketPrice price) {
    final previous = price.reference;
    if (previous != null) {
      final stamp = DateTime.fromMillisecondsSinceEpoch(previous.time);
      return context.displayStrings
          .lastWithValue(localStamp(stamp, strings: context.displayStrings));
    }
    if (price.session.closed && price.change != null) {
      return context.displayStrings.closeWithValue(percentText(price.change));
    }
    return price.executable
        ? percentText(price.change)
        : price.title(context.displayStrings);
  }

  void _rank(BuildContext context) {
    final changes = [
      for (final r in rows)
        if (_change(r) case final change?) (r, change)
    ];
    changes.sort((a, b) => b.$2.compareTo(a.$2));
    showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        isScrollControlled: true,
        builder: (ctx) => FractionallySizedBox(
            heightFactor: .74,
            child: SafeArea(
                child: DefaultTabController(
                    length: 2,
                    child: Column(children: [
                      Text(context.displayStrings.moversTitle,
                          style: const TextStyle(
                              fontWeight: FontWeight.bold, fontSize: 18)),
                      TabBar(tabs: [
                        Tab(text: context.displayStrings.gainers),
                        Tab(text: context.displayStrings.losers)
                      ]),
                      Expanded(
                          child: TabBarView(children: [
                        for (final rise in [true, false])
                          Builder(builder: (_) {
                            final list = (rise ? changes : changes.reversed)
                                .where((p) => rise ? p.$2 > 0 : p.$2 < 0)
                                .toList();
                            if (list.isEmpty) {
                              return Center(
                                  child: Text(
                                      context.displayStrings.noMatchingQuotes));
                            }
                            return ListView.builder(
                                itemCount: list.length,
                                itemBuilder: (_, i) {
                                  final (row, move) = list[i];
                                  return ListTile(
                                      leading: Text('${i + 1}'),
                                      title: Text('${row['symbol']}'),
                                      subtitle: book.status(row).closed
                                          ? Text(
                                              context.displayStrings.closePrice)
                                          : null,
                                      trailing: Text(
                                          '${move.toStringAsFixed(2)}%',
                                          style: AppTheme.figures.copyWith(
                                              color: rise
                                                  ? context.gain
                                                  : context.loss)),
                                      onTap: () {
                                        Navigator.pop(ctx);
                                        open(row);
                                      });
                                });
                          })
                      ]))
                    ])))));
  }

  @override
  Widget build(BuildContext context) {
    final byName = {for (final r in rows) '${r['symbol']}': r};
    final picks = <Instrument>{
      for (final name in ['XAUUSD', 'EURUSD', 'UKOIL', 'USOIL', 'BTC'])
        if (byName.containsKey(name)) byName[name]!,
      ...rows
    }.take(3);
    void push(Widget w) =>
        Navigator.push(context, MaterialPageRoute<void>(builder: (_) => w));
    Widget quick(IconData icon, String name, VoidCallback tap) => Expanded(
        child: InkWell(
            onTap: tap,
            child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Column(children: [
                  Icon(icon, color: context.palette.primary, size: 24),
                  const SizedBox(height: 7),
                  Text(name,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 12))
                ]))));
    return DefaultTabController(
        length: 3,
        child: NestedScrollView(
            headerSliverBuilder: (ctx, scrolled) => [
                  SliverToBoxAdapter(
                      child: Padding(
                          padding: const EdgeInsets.fromLTRB(14, 12, 14, 0),
                          child: Column(children: [
                            accountSummary,
                            const SizedBox(height: 4),
                            Card(
                                child: Row(children: [
                              quick(
                                  Icons.leaderboard_outlined,
                                  context.displayStrings.movers,
                                  () => _rank(context)),
                              quick(
                                  Icons.account_balance_wallet_outlined,
                                  context.displayStrings.switchAccount,
                                  switchAccount),
                              quick(
                                  Icons.groups_outlined,
                                  context.displayStrings.copyTrading,
                                  () => push(SocialPage(
                                      repository: SocialRepository(api),
                                      accountId: accountId))),
                              quick(
                                  Icons.menu_book_outlined,
                                  context.displayStrings.riskDisclosure,
                                  () => push(const RiskDisclosurePage()))
                            ])),
                            Row(children: [
                              Expanded(
                                  child: Text(
                                      context.displayStrings.featuredQuotes,
                                      style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                          fontSize: 17))),
                              IconButton(
                                  tooltip: context.displayStrings.refreshQuotes,
                                  onPressed: refresh,
                                  icon: const Icon(Icons.refresh, size: 19)),
                              TextButton(
                                  onPressed: trade,
                                  child: Text(context.displayStrings.viewAll))
                            ]),
                            Card(
                                clipBehavior: Clip.antiAlias,
                                child: Column(children: [
                                  if (loading)
                                    SizedBox(
                                        height: 156,
                                        child: Center(
                                            child: Column(
                                                mainAxisSize: MainAxisSize.min,
                                                children: [
                                              const SizedBox(
                                                  width: 112,
                                                  child:
                                                      LinearProgressIndicator(
                                                          minHeight: 2)),
                                              const SizedBox(height: 12),
                                              Text(
                                                  failed
                                                      ? context.displayStrings
                                                          .reconnectingQuotes
                                                      : context.displayStrings
                                                          .syncingQuotes,
                                                  style: const TextStyle(
                                                      fontSize: 13))
                                            ])))
                                  else if (failed)
                                    TextButton.icon(
                                        onPressed: refresh,
                                        icon: const Icon(Icons.refresh),
                                        label: Text(context
                                            .displayStrings.quotesUnavailable))
                                  else if (picks.isEmpty)
                                    Padding(
                                        padding: const EdgeInsets.all(20),
                                        child: Text(context.displayStrings
                                            .noTradableInstruments)),
                                  for (final r in picks)
                                    QuoteFrame(
                                        key: ValueKey(instrumentKey(r)),
                                        listenable: book.frames,
                                        builder: (context, _) {
                                          final symbol = '${r['symbol']}';
                                          final p = book.price(r);
                                          final color =
                                              changeColor(context, p.change);
                                          final reference = p.reference;
                                          final last = p.close ??
                                              p.bid ??
                                              reference?.bid;
                                          return InkWell(
                                              onTap: () => open(r),
                                              child: Padding(
                                                  padding: const EdgeInsets
                                                      .symmetric(
                                                      horizontal: 14,
                                                      vertical: 11),
                                                  child: Row(children: [
                                                    InstrumentIcon(symbol,
                                                        size: 30),
                                                    const SizedBox(width: 10),
                                                    Expanded(
                                                        child: Column(
                                                            crossAxisAlignment:
                                                                CrossAxisAlignment
                                                                    .start,
                                                            children: [
                                                          Text(
                                                              symbolLabel(
                                                                  r,
                                                                  context
                                                                      .displayStrings),
                                                              style: const TextStyle(
                                                                  fontWeight:
                                                                      FontWeight
                                                                          .w600),
                                                              maxLines: 1,
                                                              overflow:
                                                                  TextOverflow
                                                                      .ellipsis),
                                                          Text(symbol,
                                                              style: TextStyle(
                                                                  color: context
                                                                      .muted,
                                                                  fontSize: 12))
                                                        ])),
                                                    _Trend(
                                                        api: api,
                                                        symbol: symbol,
                                                        color: color),
                                                    SizedBox(
                                                        width: 91,
                                                        child: Column(
                                                            crossAxisAlignment:
                                                                CrossAxisAlignment
                                                                    .end,
                                                            children: [
                                                              FittedBox(
                                                                  fit: BoxFit
                                                                      .scaleDown,
                                                                  child: Text(
                                                                      last?.toStringAsFixed(digitsOf(
                                                                              r)) ??
                                                                          '—',
                                                                      style:
                                                                          prices)),
                                                              FittedBox(
                                                                  fit: BoxFit
                                                                      .scaleDown,
                                                                  child: Text(
                                                                      _quoteCaption(
                                                                          context,
                                                                          p),
                                                                      style: prices.copyWith(
                                                                          fontSize:
                                                                              12,
                                                                          color: p.live == null
                                                                              ? context.muted
                                                                              : color)))
                                                            ]))
                                                  ])));
                                        })
                                ])),
                            TabBar(
                                isScrollable: true,
                                tabAlignment: TabAlignment.start,
                                labelPadding:
                                    const EdgeInsets.symmetric(horizontal: 14),
                                labelStyle: const TextStyle(
                                    fontSize: 16, fontWeight: FontWeight.bold),
                                tabs: [
                                  Tab(text: context.displayStrings.strategies),
                                  Tab(text: context.displayStrings.news),
                                  Tab(text: context.displayStrings.calendar)
                                ])
                          ])))
                ],
            body: TabBarView(children: [
              Strategies(
                  key: ValueKey('signals.${api.locale}'),
                  insights: insights,
                  instruments: rows,
                  open: open),
              KeyedSubtree(
                  key: ValueKey('news.${api.locale}'),
                  child: NewsTab(repository: insights)),
              KeyedSubtree(
                  key: ValueKey('calendar.${api.locale}'),
                  child: CalendarTab(repository: insights))
            ])));
  }
}

class _Trend extends StatefulWidget {
  const _Trend({required this.symbol, required this.api, required this.color});
  final String symbol;
  final LexApiClient api;
  final Color color;
  @override
  State<_Trend> createState() => _TrendState();
}

class _TrendState extends State<_Trend> {
  late final history = _load();
  Future<List<double>> _load() async {
    final data = await ChartHistory(widget.api, widget.symbol).load({
      'klineTime': DateTime.now().millisecondsSinceEpoch,
      'klineType': '5min',
      'first': true
    });
    final sorted = <int, double>{};
    for (final row in (data['bars'] as List).whereType<String>()) {
      final fields = row.split(',');
      if (fields.length != 6) continue;
      final time = int.tryParse(fields.first);
      final price = double.tryParse(fields[4]);
      if (time != null && price != null && price.isFinite) sorted[time] = price;
    }
    final keys = sorted.keys.toList()..sort();
    return keys.reversed
        .take(48)
        .toList()
        .reversed
        .map((k) => sorted[k]!)
        .toList();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
      width: 64,
      height: 28,
      child: FutureBuilder<List<double>>(
          future: history,
          builder: (_, s) => s.hasData && s.data!.length > 1
              ? CustomPaint(painter: _Line(s.data!, widget.color))
              : const SizedBox.shrink()));
}

class _Line extends CustomPainter {
  _Line(this.points, this.color);
  final List<double> points;
  final Color color;
  @override
  void paint(Canvas canvas, Size size) {
    final low = points.reduce(math.min), high = points.reduce(math.max);
    final path = Path();
    for (final (i, p) in points.indexed) {
      final x = i * size.width / (points.length - 1),
          y = high == low
              ? size.height / 2
              : (high - p) * size.height / (high - low);
      if (i == 0) {
        path.moveTo(x, y);
      } else {
        path.lineTo(x, y);
      }
    }
    canvas.drawPath(
        path,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.35
          ..isAntiAlias = true);
  }

  @override
  bool shouldRepaint(_Line old) => old.points != points || old.color != color;
}
