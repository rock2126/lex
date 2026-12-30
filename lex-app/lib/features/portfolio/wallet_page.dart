import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';
import 'funding_page.dart';

class WalletPage extends StatefulWidget {
  const WalletPage({required this.api, required this.accountId, super.key});

  final LexApiClient api;
  final String accountId;

  @override
  State<WalletPage> createState() => _WalletPageState();
}

class _WalletPageState extends State<WalletPage> {
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() =>
      widget.api.getJson('/api/trade-core/coreApi/account/detail',
          query: {'id': widget.accountId});

  Future<void> _openFunding({required bool withdraw}) async {
    await Navigator.of(context).push(MaterialPageRoute<void>(
        builder: (_) => FundingPage(
            api: widget.api, accountId: widget.accountId, withdraw: withdraw)));
    if (mounted) setState(() => _future = _load());
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(context.displayStrings.wallet)),
        body: RefreshIndicator(
          onRefresh: () async => setState(() => _future = _load()),
          child: FutureBuilder<Map<String, dynamic>>(
            future: _future,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return ListView(
                    padding: const EdgeInsets.all(16),
                    children: const [
                      Center(child: CircularProgressIndicator())
                    ]);
              }
              if (snapshot.hasError) {
                return ListView(padding: const EdgeInsets.all(16), children: [
                  Text(context.displayStrings.loadFailed(snapshot.error))
                ]);
              }
              final data = snapshot.data ?? const <String, dynamic>{};
              final isSimulate = data['isSimulate'] == true;
              return ListView(padding: const EdgeInsets.all(16), children: [
                Card(
                    child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                  '${data['name'] ?? context.displayStrings.tradingAccount}',
                                  style:
                                      Theme.of(context).textTheme.titleLarge),
                              const SizedBox(height: 12),
                              _Metric(
                                  label: context.displayStrings.balance,
                                  value:
                                      '${data['money'] ?? '—'} ${data['currency'] ?? ''}'),
                              _Metric(
                                  label: context.displayStrings.margin,
                                  value: '${data['margin'] ?? '—'}'),
                              _Metric(
                                  label: context.displayStrings.pnl,
                                  value: '${data['profit'] ?? '—'}'),
                            ]))),
                if (!isSimulate) ...[
                  const SizedBox(height: 16),
                  FilledButton.icon(
                      onPressed: () => _openFunding(withdraw: false),
                      icon: const Icon(Icons.add),
                      label: Text(context.displayStrings.deposit)),
                  OutlinedButton.icon(
                      onPressed: () => _openFunding(withdraw: true),
                      icon: const Icon(Icons.arrow_upward),
                      label: Text(context.displayStrings.withdraw)),
                ]
              ]);
            },
          ),
        ),
      );
}

class _Metric extends StatelessWidget {
  const _Metric({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        Text(label),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w600))
      ]));
}
