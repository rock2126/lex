import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';

class AccountCreationPage extends StatefulWidget {
  const AccountCreationPage({required this.api, super.key});

  final LexApiClient api;

  @override
  State<AccountCreationPage> createState() => _AccountCreationPageState();
}

class _AccountCreationPageState extends State<AccountCreationPage> {
  late Future<List<Map<String, dynamic>>> _future = _loadGroups();
  final _name = TextEditingController();
  List<Map<String, dynamic>> _groups = const [];
  String? _group;
  var _simulate = false;
  var _busy = false;
  String? _message;

  Future<List<Map<String, dynamic>>> _loadGroups() async {
    final data = await widget.api.getJson(
        '/api/trade-crm/crmClient/account/accountGroup',
        query: {'isSimulate': _simulate});
    final rows = data['value'] ?? data['items'];
    final groups = rows is List
        ? rows
            .whereType<Map>()
            .map((row) => Map<String, dynamic>.from(row))
            .toList()
        : const <Map<String, dynamic>>[];
    _groups = groups;
    return groups;
  }

  Future<void> _create() async {
    if (_group == null) {
      setState(() => _message = context.displayStrings.selectGroup);
      return;
    }
    final selected =
        _groups.where((row) => '${row['id']}' == _group).firstOrNull;
    final defaultName =
        '${selected?['groupName'] ?? selected?['name'] ?? (_simulate ? 'Demo Account' : 'Live Account')}'
            .trim();
    final accountName =
        _name.text.trim().isNotEmpty ? _name.text.trim() : defaultName;
    if (accountName.isEmpty) {
      setState(() => _message = context.displayStrings.enterAccountName);
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await widget.api.postJson('/api/trade-core/coreApi/account/save', {
        'accountGroupId': _group,
        'name': accountName,
        'isSimulate': _simulate
      });
      if (mounted) {
        setState(() => _message = context.displayStrings.accountRequested);
      }
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(context.displayStrings.openTradingAccount)),
        body: ListView(padding: const EdgeInsets.all(24), children: [
          SegmentedButton<bool>(
              segments: [
                ButtonSegment(
                    value: false,
                    label: Text(context.displayStrings.liveAccount)),
                ButtonSegment(
                    value: true,
                    label: Text(context.displayStrings.demoAccount))
              ],
              selected: {
                _simulate
              },
              onSelectionChanged: (value) => setState(() {
                    _simulate = value.first;
                    _group = null;
                    _future = _loadGroups();
                  })),
          const SizedBox(height: 16),
          FutureBuilder<List<Map<String, dynamic>>>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (snapshot.hasError) {
                  return Text(
                      context.displayStrings.groupFailed(snapshot.error));
                }
                return DropdownButtonFormField<String>(
                    isExpanded: true,
                    // Flutter 3.24 CI predates the initialValue parameter.
                    // ignore: deprecated_member_use
                    value: _group,
                    decoration: InputDecoration(
                        labelText: context.displayStrings.accountGroup),
                    items: (snapshot.data ?? const [])
                        .map((row) => DropdownMenuItem(
                            value: '${row['id']}',
                            child: Text(
                                '${row['name'] ?? row['groupName'] ?? row['id']}')))
                        .toList(),
                    onChanged: (value) => setState(() => _group = value));
              }),
          const SizedBox(height: 12),
          TextField(
              controller: _name,
              decoration: InputDecoration(
                  labelText: context.displayStrings.accountName,
                  hintText: context.displayStrings.accountNameHint)),
          if (_message != null)
            Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(_message!)),
          const SizedBox(height: 16),
          FilledButton(
              onPressed: _busy ? null : _create,
              child: _busy
                  ? const CircularProgressIndicator()
                  : Text(context.displayStrings.submitAccount)),
        ]),
      );
}
