import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';

class TransferPage extends StatefulWidget {
  const TransferPage({required this.api, required this.userId, super.key});

  final LexApiClient api;
  final String userId;

  @override
  State<TransferPage> createState() => _TransferPageState();
}

class _TransferPageState extends State<TransferPage> {
  late final Future<List<Map<String, dynamic>>> _future = _load();
  String? _from;
  String? _to;
  final _amount = TextEditingController();
  String? _message;
  var _busy = false;

  Future<List<Map<String, dynamic>>> _load() async {
    final data =
        await widget.api.getJson('/api/trade-crm/crmClient/user/detail');
    final list = data['accountList'];
    return list is List
        ? list
            .whereType<Map>()
            .map((row) => Map<String, dynamic>.from(row))
            .where((row) => row['isSimulate'] != true)
            .toList()
        : const [];
  }

  Future<void> _submit() async {
    final amount = double.tryParse(_amount.text);
    if (_from == null ||
        _to == null ||
        _from == _to ||
        amount == null ||
        amount <= 0) {
      setState(() => _message = context.displayStrings.transferDetails);
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await widget.api.postJson('/api/trade-core/coreApi/account/transfer',
          {'fromAccountId': _from, 'toAccountId': _to, 'money': _amount.text});
      if (mounted) {
        setState(() => _message = context.displayStrings.transferSubmitted);
      }
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(context.displayStrings.transfer)),
        body: FutureBuilder<List<Map<String, dynamic>>>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError) {
              return Center(
                  child:
                      Text(context.displayStrings.loadFailed(snapshot.error)));
            }
            final accounts = snapshot.data ?? const [];
            return ListView(padding: const EdgeInsets.all(16), children: [
              DropdownButtonFormField<String>(
                  isExpanded: true,
                  // Flutter 3.24 CI predates the initialValue parameter.
                  // ignore: deprecated_member_use
                  value: _from,
                  decoration: InputDecoration(
                      labelText: context.displayStrings.fromAccount),
                  items: accounts
                      .map((account) => DropdownMenuItem(
                          value: '${account['id']}',
                          child: Text('${account['name'] ?? account['id']}')))
                      .toList(),
                  onChanged: (value) => setState(() => _from = value)),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                  isExpanded: true,
                  // Flutter 3.24 CI predates the initialValue parameter.
                  // ignore: deprecated_member_use
                  value: _to,
                  decoration: InputDecoration(
                      labelText: context.displayStrings.toAccount),
                  items: accounts
                      .map((account) => DropdownMenuItem(
                          value: '${account['id']}',
                          child: Text('${account['name'] ?? account['id']}')))
                      .toList(),
                  onChanged: (value) => setState(() => _to = value)),
              const SizedBox(height: 12),
              TextField(
                  controller: _amount,
                  decoration:
                      InputDecoration(labelText: context.displayStrings.amount),
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true)),
              if (_message != null)
                Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Text(_message!)),
              const SizedBox(height: 16),
              FilledButton(
                  onPressed: _busy ? null : _submit,
                  child: _busy
                      ? const CircularProgressIndicator()
                      : Text(context.displayStrings.confirmTransfer)),
            ]);
          },
        ),
      );
}
