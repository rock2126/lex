import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';

class AccountOperationsPage extends StatefulWidget {
  const AccountOperationsPage(
      {required this.api, required this.accountId, super.key});

  final LexApiClient api;
  final String accountId;

  @override
  State<AccountOperationsPage> createState() => _AccountOperationsPageState();
}

class _AccountOperationsPageState extends State<AccountOperationsPage> {
  final _amount = TextEditingController();
  var _mode = 'deposit';
  var _busy = false;
  String? _message;

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final amount = double.tryParse(_amount.text);
    if (amount == null || amount <= 0) {
      setState(() => _message = context.displayStrings.enterAmount);
      return;
    }
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(_mode == 'deposit'
            ? context.displayStrings.confirmDeposit
            : context.displayStrings.confirmWithdrawal),
        content: Text(context.displayStrings.amountConfirm(_amount.text)),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: Text(context.displayStrings.cancel)),
          FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: Text(context.displayStrings.confirm)),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final path = _mode == 'deposit'
          ? '/api/trade-payment/paymentClient/deposit/create'
          : '/api/trade-payment/paymentClient/withdrawl/create';
      await widget.api.postJson(path, {
        'tradeAccountId': widget.accountId,
        'baseOrderAmount': _amount.text
      });
      if (mounted) {
        setState(() => _message = context.displayStrings.requestSubmitted);
      }
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) =>
      ListView(padding: const EdgeInsets.all(16), children: [
        SegmentedButton<String>(
            segments: [
              ButtonSegment(
                  value: 'deposit',
                  label: Text(context.displayStrings.deposit)),
              ButtonSegment(
                  value: 'withdraw',
                  label: Text(context.displayStrings.withdraw))
            ],
            selected: {
              _mode
            },
            onSelectionChanged: (value) => setState(() {
                  _mode = value.first;
                  _message = null;
                })),
        const SizedBox(height: 16),
        TextField(
            controller: _amount,
            decoration:
                InputDecoration(labelText: context.displayStrings.amount),
            keyboardType: const TextInputType.numberWithOptions(decimal: true)),
        if (_message != null)
          Padding(
              padding: const EdgeInsets.only(top: 12), child: Text(_message!)),
        const SizedBox(height: 16),
        FilledButton(
            onPressed: _busy ? null : _submit,
            child: _busy
                ? const CircularProgressIndicator()
                : Text(_mode == 'deposit'
                    ? context.displayStrings.submitDeposit
                    : context.displayStrings.submitWithdrawal)),
      ]);
}
