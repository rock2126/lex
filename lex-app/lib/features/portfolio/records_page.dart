import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';

class RecordsPage extends StatefulWidget {
  const RecordsPage({required this.api, required this.accountId, super.key});

  final LexApiClient api;
  final String accountId;

  @override
  State<RecordsPage> createState() => _RecordsPageState();
}

class _RecordsPageState extends State<RecordsPage> {
  var _page = 1;
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() =>
      widget.api.getJson('/api/trade-core/coreApi/account/moneyRecords',
          query: {'accountId': widget.accountId, 'current': _page, 'size': 20});

  @override
  Widget build(BuildContext context) =>
      ListView(padding: const EdgeInsets.all(16), children: [
        FutureBuilder<Map<String, dynamic>>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError) {
              return Text(context.displayStrings.loadFailed(snapshot.error));
            }
            final rows = snapshot.data?['records'];
            if (rows is! List || rows.isEmpty) {
              return Card(
                  child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Text(context.displayStrings.noTransactions)));
            }
            return Column(
                children: rows
                    .whereType<Map>()
                    .map((row) => Card(
                        child: ListTile(
                            title: Text(
                                '${row['type'] ?? context.displayStrings.transaction}'),
                            subtitle: Text('${row['createTime'] ?? '—'}'),
                            trailing: Text(
                                '${row['money'] ?? row['amount'] ?? '—'}'))))
                    .toList());
          },
        ),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          TextButton(
              onPressed: _page > 1
                  ? () => setState(() {
                        _page--;
                        _future = _load();
                      })
                  : null,
              child: Text(context.displayStrings.previousPage)),
          Text('$_page'),
          TextButton(
              onPressed: () => setState(() {
                    _page++;
                    _future = _load();
                  }),
              child: Text(context.displayStrings.nextPage)),
        ]),
      ]);
}
