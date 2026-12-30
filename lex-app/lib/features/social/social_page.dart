import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import 'social_repository.dart';

enum _Section { discover, manage, history }

class SocialPage extends StatefulWidget {
  const SocialPage(
      {required this.repository, required this.accountId, super.key});

  final SocialRepository repository;
  final String accountId;

  @override
  State<SocialPage> createState() => _SocialPageState();
}

class _SocialPageState extends State<SocialPage> {
  var _mode = _Section.discover;
  late Future<List<Map<String, dynamic>>> _future = _load();

  Future<List<Map<String, dynamic>>> _load() => _mode == _Section.discover
      ? widget.repository.discovery()
      : _mode == _Section.manage
          ? widget.repository.management()
          : widget.repository.history();

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(context.displayStrings.copyTrading)),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          SegmentedButton<_Section>(
              segments: [
                ButtonSegment(
                    value: _Section.discover,
                    label: Text(context.displayStrings.findTraders)),
                ButtonSegment(
                    value: _Section.manage,
                    label: Text(context.displayStrings.active)),
                ButtonSegment(
                    value: _Section.history,
                    label: Text(context.displayStrings.history))
              ],
              selected: {
                _mode
              },
              onSelectionChanged: (value) => setState(() {
                    _mode = value.first;
                    _future = _load();
                  })),
          const SizedBox(height: 16),
          FutureBuilder<List<Map<String, dynamic>>>(
            future: _future,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              if (snapshot.hasError) {
                return Text(context.displayStrings.loadFailed(snapshot.error));
              }
              final rows = snapshot.data ?? const [];
              if (rows.isEmpty) {
                return Card(
                    child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Text(context.displayStrings.noCopyTrades)));
              }
              return Column(
                  children: rows
                      .map((row) => Card(
                          child: ListTile(
                              title: Text(
                                  '${row['name'] ?? row['leadName'] ?? row['nickname'] ?? context.displayStrings.leadTrader}'),
                              subtitle: Text(context.displayStrings
                                  .returnAndDrawdown(
                                      row['profit'] ?? row['profitRate'] ?? '—',
                                      row['maxDrawdown'] ?? '—')),
                              trailing: _mode == _Section.discover
                                  ? FilledButton(
                                      onPressed: () =>
                                          _showFollow(context, row),
                                      child: Text(context.displayStrings.copy))
                                  : const Icon(Icons.chevron_right),
                              onTap: () => _detail(context, row))))
                      .toList());
            },
          ),
        ]),
      );

  Future<void> _detail(BuildContext context, Map<String, dynamic> row) async {
    final id = '${row['id'] ?? row['leadId'] ?? ''}';
    if (id.isEmpty) return;
    final detail = await widget.repository.detail(id);
    if (!context.mounted) return;
    await showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        builder: (_) => Padding(
            padding: const EdgeInsets.all(24),
            child: ListView(shrinkWrap: true, children: [
              Text(
                  '${detail['name'] ?? detail['leadName'] ?? context.displayStrings.leadTrader}',
                  style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 12),
              Text(context.displayStrings.returnValue(
                  detail['profit'] ?? detail['profitRate'] ?? '—')),
              Text(context.displayStrings
                  .maxDrawdown(detail['maxDrawdown'] ?? '—')),
              Text(context.displayStrings.description(detail['description'] ??
                  detail['remark'] ??
                  context.displayStrings.unavailable)),
              if (_mode == _Section.manage &&
                  (row['id'] ?? row['followerId']) != null)
                FilledButton(
                    onPressed: () async {
                      await widget.repository
                          .closeFollow('${row['id'] ?? row['followerId']}');
                      if (context.mounted) {
                        Navigator.pop(context);
                        setState(() => _future = _load());
                      }
                    },
                    child: Text(context.displayStrings.stopCopying))
            ])));
  }

  Future<void> _showFollow(
      BuildContext context, Map<String, dynamic> row) async {
    final leadId = '${row['id'] ?? row['leadId'] ?? ''}';
    if (leadId.isEmpty) return;
    final confirmed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
                title: Text(context.displayStrings.confirmCopy),
                content: Text(context.displayStrings.copyRisk),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context, false),
                      child: Text(context.displayStrings.cancel)),
                  FilledButton(
                      onPressed: () => Navigator.pop(context, true),
                      child: Text(context.displayStrings.confirm))
                ]));
    if (confirmed == true) {
      await widget.repository
          .follow({'leadId': leadId, 'tradeAccountId': widget.accountId});
      if (mounted) {
        setState(() => _message(context, context.displayStrings.copySubmitted));
      }
    }
  }

  void _message(BuildContext context, String text) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
}
