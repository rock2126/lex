import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';
import 'funding_repository.dart';

enum FundingPane { methods, history, addresses }

enum FundingMode {
  deposit,
  withdraw;

  String title(DisplayStrings strings) =>
      this == deposit ? strings.deposit : strings.withdraw;
}

class FundingPage extends StatefulWidget {
  const FundingPage(
      {required this.api,
      required this.accountId,
      this.withdraw = false,
      this.initialPane = FundingPane.methods,
      super.key});

  final LexApiClient api;
  final bool withdraw;
  final FundingPane initialPane;
  final String accountId;

  @override
  State<FundingPage> createState() => _FundingPageState();
}

class _FundingPageState extends State<FundingPage> {
  late final _repository = FundingRepository(widget.api);
  late FundingMode _mode =
      widget.withdraw ? FundingMode.withdraw : FundingMode.deposit;
  late FundingPane _pane = widget.initialPane;
  late Future<List<Map<String, dynamic>>> _future = _load();

  Future<List<Map<String, dynamic>>> _load() {
    if (_pane == FundingPane.methods) {
      return _repository.methods(
          fundsType: _mode == FundingMode.deposit ? 1 : 2,
          accountId: widget.accountId);
    }
    if (_pane == FundingPane.history) {
      return _repository.orders(
          deposit: _mode == FundingMode.deposit, accountId: widget.accountId);
    }
    return _repository.addresses(bank: _mode == FundingMode.withdraw);
  }

  void _reload() => setState(() => _future = _load());

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(_mode.title(context.displayStrings))),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          SegmentedButton<FundingMode>(
              segments: [
                ButtonSegment(
                    value: FundingMode.deposit,
                    label: Text(context.displayStrings.deposit)),
                ButtonSegment(
                    value: FundingMode.withdraw,
                    label: Text(context.displayStrings.withdraw))
              ],
              selected: {
                _mode
              },
              onSelectionChanged: (value) {
                _mode = value.first;
                _reload();
              }),
          const SizedBox(height: 12),
          SegmentedButton<FundingPane>(
              segments: [
                ButtonSegment(
                    value: FundingPane.methods,
                    label: Text(context.displayStrings.methods)),
                ButtonSegment(
                    value: FundingPane.history,
                    label: Text(context.displayStrings.orderHistory)),
                ButtonSegment(
                    value: FundingPane.addresses,
                    label: Text(context.displayStrings.addresses))
              ],
              selected: {
                _pane
              },
              onSelectionChanged: (value) {
                _pane = value.first;
                _reload();
              }),
          const SizedBox(height: 16),
          FutureBuilder<List<Map<String, dynamic>>>(
            future: _future,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              if (snapshot.hasError) {
                return Card(
                    child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Text(context.displayStrings
                            .loadFailed(snapshot.error))));
              }
              final rows = snapshot.data ?? const [];
              if (rows.isEmpty) {
                return Card(
                    child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Text(context.displayStrings.noData)));
              }
              return Column(
                  children: rows
                      .map((row) => _FundingRow(
                          row: row,
                          mode: _mode,
                          pane: _pane,
                          accountId: widget.accountId,
                          repository: _repository,
                          onChanged: _reload))
                      .toList());
            },
          ),
        ]),
      );
}

class _FundingRow extends StatefulWidget {
  const _FundingRow(
      {required this.row,
      required this.mode,
      required this.pane,
      required this.accountId,
      required this.repository,
      required this.onChanged});

  final Map<String, dynamic> row;
  final FundingMode mode;
  final String accountId;
  final FundingPane pane;
  final FundingRepository repository;
  final VoidCallback onChanged;

  @override
  State<_FundingRow> createState() => _FundingRowState();
}

class _FundingRowState extends State<_FundingRow> {
  var _submitting = false;

  @override
  Widget build(BuildContext context) {
    final row = widget.row;
    final id = '${row['id'] ?? ''}';
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: ListTile(
        enabled: !_submitting,
        title: Text(
            '${row['name'] ?? row['channelName'] ?? row['paymentType'] ?? widget.mode.title(context.displayStrings)}'),
        subtitle: Text(
            '${row['status'] ?? row['remark'] ?? row['address'] ?? ''}\n${row['createTime'] ?? row['updatedAt'] ?? ''}'),
        trailing: _submitting
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2))
            : Text(
                '${row['money'] ?? row['amount'] ?? row['baseOrderAmount'] ?? ''}'),
        onTap: _submitting
            ? null
            : widget.pane == FundingPane.history && id.isNotEmpty
                ? () => _showActions(id)
                : widget.pane == FundingPane.methods
                    ? _createOrder
                    : null,
      ),
    );
  }

  Future<void> _createOrder() async {
    if (_submitting) return;
    final amount = TextEditingController();
    final value = await showDialog<String>(
        context: context,
        builder: (context) => AlertDialog(
                title: Text(context.displayStrings.createFundingOrder(
                    widget.mode.title(context.displayStrings))),
                content: TextField(
                    controller: amount,
                    decoration: InputDecoration(
                        labelText: context.displayStrings.amount),
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true)),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: Text(context.displayStrings.cancel)),
                  FilledButton(
                      onPressed: () => Navigator.pop(context, amount.text),
                      child: Text(context.displayStrings.continueAction))
                ]));
    amount.dispose();
    if (value == null ||
        double.tryParse(value) == null ||
        double.parse(value) <= 0) {
      return;
    }
    if (!mounted) return;
    setState(() => _submitting = true);
    try {
      if (widget.mode == FundingMode.deposit) {
        await widget.repository.createDeposit({
          'channelId': widget.row['id'],
          'tradeAccountId': widget.accountId,
          'baseOrderAmount': value
        });
      } else {
        await widget.repository.createWithdrawal({
          'channelId': widget.row['id'],
          'tradeAccountId': widget.accountId,
          'baseOrderAmount': value
        });
      }
      widget.onChanged();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text(context.displayStrings.fundingFailed(
                widget.mode.title(context.displayStrings), error))));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _showActions(String id) async {
    if (_submitting || widget.mode != FundingMode.deposit) return;
    final cancel = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
                title: Text(context.displayStrings.depositOrder),
                content: Text(context.displayStrings.orderId(id)),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context, false),
                      child: Text(context.displayStrings.dismiss)),
                  FilledButton(
                      onPressed: () => Navigator.pop(context, true),
                      child: Text(context.displayStrings.cancelOrder))
                ]));
    if (cancel != true || !mounted) return;
    setState(() => _submitting = true);
    try {
      await widget.repository.cancelDeposit(id);
      widget.onChanged();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text(context.displayStrings.cancelFailed(error))));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }
}
