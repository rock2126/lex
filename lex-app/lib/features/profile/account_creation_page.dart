import 'package:flutter/material.dart';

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
      setState(() => _message = '请选择账户组');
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
      setState(() => _message = '请输入账户名称');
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
      if (mounted) setState(() => _message = '账户申请已提交');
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
        appBar: AppBar(title: const Text('开立交易账户')),
        body: ListView(padding: const EdgeInsets.all(24), children: [
          SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, label: Text('真实账户')),
                ButtonSegment(value: true, label: Text('模拟账户'))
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
                if (snapshot.hasError) return Text('加载账户组失败：${snapshot.error}');
                return DropdownButtonFormField<String>(
                    // Flutter 3.24 CI predates the initialValue parameter.
                    // ignore: deprecated_member_use
                    value: _group,
                    decoration: const InputDecoration(labelText: '账户组'),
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
              decoration: const InputDecoration(
                  labelText: '账户名称', hintText: '留空将默认使用所选账户组名称')),
          if (_message != null)
            Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(_message!)),
          const SizedBox(height: 16),
          FilledButton(
              onPressed: _busy ? null : _create,
              child: _busy
                  ? const CircularProgressIndicator()
                  : const Text('提交开户')),
        ]),
      );
}
