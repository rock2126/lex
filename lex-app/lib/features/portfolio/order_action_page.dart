import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/models/order_identity.dart';
import '../../core/network/lex_api_client.dart';
import '../home/assets_page.dart';
import '../markets/order_draft.dart';
import 'portfolio_tab.dart';

class OrderActionPage extends StatefulWidget {
  const OrderActionPage(
      {required this.api,
      required this.accountId,
      required this.order,
      this.account,
      required this.kind,
      super.key});

  final LexApiClient api;
  final String accountId;
  final TradingAccount? account;
  final Map<String, dynamic> order;
  final PortfolioTab kind;

  @override
  State<OrderActionPage> createState() => _OrderActionPageState();
}

class _OrderActionPageState extends State<OrderActionPage> {
  late final _volume =
      TextEditingController(text: '${widget.order['orderVolume'] ?? ''}');
  var _busy = false;
  bool _unknown = false;
  String? _message;

  Future<void> _submit() async {
    if (_busy || _unknown) return;
    final id = widget.order['id'];
    if (!const [PortfolioTab.positions, PortfolioTab.pending]
            .contains(widget.kind) ||
        !RegExp(r'^[1-9][0-9]*$').hasMatch('$id') ||
        widget.account?.isCurrent == false ||
        (widget.account != null && widget.account!.id != widget.accountId) ||
        !orderBelongsTo(widget.order, widget.accountId)) {
      setState(() => _message = context.displayStrings.accountMismatch);
      return;
    }
    if (widget.kind == PortfolioTab.positions) {
      try {
        if (!const ['BUY', 'SELL'].contains(widget.order['buySell']) ||
            OrderDraft.units(_volume.text.trim()) >
                OrderDraft.units('${widget.order['orderVolume']}')) {
          throw const FormatException();
        }
      } on FormatException {
        setState(() => _message = context.displayStrings.invalidClose);
        return;
      }
    }
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      if (widget.kind == PortfolioTab.pending) {
        await widget.api.postJson(
            '/api/trade-core/coreApi/orders/orderCancel', const {},
            query: {'id': '$id'}, requireSuccess: true);
      } else {
        final result = await widget.api
            .postJson('/api/trade-core/coreApi/orders/createOrder', {
          'executeOrderId': id,
          'tradeAccountId': widget.accountId,
          'symbol': widget.order['symbol'],
          'buySell': widget.order['buySell'] == 'BUY' ? 'SELL' : 'BUY',
          'type': 'MARKET_ORDER',
          'orderVolume': _volume.text.trim()
        });
        if (!validOrderReceipt(result, widget.accountId) ||
            result['status'] != 'FINISH') {
          throw StateError('unconfirmed');
        }
      }
      if (mounted) Navigator.pop(context, true);
    } catch (_) {
      if (mounted) {
        setState(() {
          _unknown = true;
          _message = context.displayStrings.actionUnconfirmed;
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _volume.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PopScope(
      canPop: !_busy,
      child: Scaffold(
        appBar: AppBar(
            title: Text(widget.kind == PortfolioTab.pending
                ? context.displayStrings.cancelPending
                : context.displayStrings.closePosition)),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          if (widget.account != null)
            Text(widget.account!.badge(context.displayStrings),
                style: Theme.of(context).textTheme.labelLarge),
          const SizedBox(height: 8),
          Card(
              child: ListTile(
                  title: Text(
                      '${widget.order['symbol'] ?? context.displayStrings.order}'),
                  subtitle: Text(context.displayStrings.orderSummary(
                      widget.order['id'],
                      switch (widget.order['buySell']) {
                        'BUY' => context.displayStrings.buy,
                        'SELL' => context.displayStrings.sell,
                        _ => context.displayStrings.unknownSide
                      },
                      widget.order['orderVolume'] ?? '—')))),
          if (widget.kind != PortfolioTab.pending)
            TextField(
                enabled: !_busy && !_unknown,
                controller: _volume,
                decoration: InputDecoration(
                    labelText: context.displayStrings.closeVolume),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true)),
          if (_message != null)
            Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(_message!)),
          const SizedBox(height: 16),
          FilledButton(
              onPressed: _busy || _unknown ? null : _submit,
              child: _busy
                  ? const CircularProgressIndicator()
                  : Text(widget.kind == PortfolioTab.pending
                      ? context.displayStrings.confirmCancel
                      : context.displayStrings.confirmClose)),
          if (_unknown && Navigator.canPop(context))
            TextButton(
                onPressed: () => Navigator.pop(context, false),
                child: Text(context.displayStrings.checkTrades))
        ]),
      ));
}
