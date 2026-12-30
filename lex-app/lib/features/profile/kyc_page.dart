import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';
import 'face_verification_page.dart';

class KycPage extends StatefulWidget {
  const KycPage({required this.api, super.key});

  final LexApiClient api;

  @override
  State<KycPage> createState() => _KycPageState();
}

class _KycPageState extends State<KycPage> {
  final _firstName = TextEditingController();
  final _lastName = TextEditingController();
  final _id = TextEditingController();
  var _type = 'ID_CARD';
  var _country = 'CN';
  var _busy = false;
  var _advancedBusy = false;
  String? _file;
  String? _message;

  Future<void> _pickDocument() async {
    setState(() {
      _advancedBusy = true;
      _message = null;
    });
    try {
      final data = await widget.api.uploadDocument();
      final name = data['name']?.toString() ?? data['link']?.toString();
      if (name == null || name.isEmpty) {
        throw LexApiException(widget.api.strings.missingFile);
      }
      if (mounted) setState(() => _file = name);
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _advancedBusy = false);
    }
  }

  Future<void> _submitAdvanced() async {
    if (_file == null) return;
    setState(() {
      _advancedBusy = true;
      _message = null;
    });
    try {
      await widget.api.postJson('/api/trade-crm/crmClient/user/seniorAuth', {},
          query: {'authImgsUrl': _file!});
      if (mounted) {
        setState(() => _message = context.displayStrings.advancedSubmitted);
      }
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _advancedBusy = false);
    }
  }

  Future<void> _submit() async {
    if (_firstName.text.trim().isEmpty ||
        _lastName.text.trim().isEmpty ||
        _id.text.trim().isEmpty) {
      setState(() => _message = context.displayStrings.completeIdentity);
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await widget.api.postJson('/api/trade-crm/crmClient/user/baseAuth', {
        'country': _country,
        'firstName': _firstName.text.trim(),
        'lastName': _lastName.text.trim(),
        'identificationType': _type,
        'identificationCode': _id.text.trim()
      });
      if (mounted) {
        setState(() => _message = context.displayStrings.basicSubmitted);
      }
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _firstName.dispose();
    _lastName.dispose();
    _id.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(context.displayStrings.identity)),
        body: ListView(padding: const EdgeInsets.all(24), children: [
          Text(context.displayStrings.basicVerification,
              style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 16),
          TextField(
              controller: _firstName,
              decoration:
                  InputDecoration(labelText: context.displayStrings.givenName)),
          const SizedBox(height: 12),
          TextField(
              controller: _lastName,
              decoration: InputDecoration(
                  labelText: context.displayStrings.familyName)),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
              isExpanded: true,
              // Flutter 3.24 CI predates the initialValue parameter.
              // ignore: deprecated_member_use
              value: _country,
              decoration:
                  InputDecoration(labelText: context.displayStrings.country),
              items: [
                DropdownMenuItem(
                    value: 'CN', child: Text(context.displayStrings.china)),
                DropdownMenuItem(
                    value: 'SG', child: Text(context.displayStrings.singapore)),
                DropdownMenuItem(
                    value: 'HK', child: Text(context.displayStrings.hongKong))
              ],
              onChanged: (value) {
                if (value != null) setState(() => _country = value);
              }),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
              isExpanded: true,
              // Flutter 3.24 CI predates the initialValue parameter.
              // ignore: deprecated_member_use
              value: _type,
              decoration: InputDecoration(
                  labelText: context.displayStrings.documentType),
              items: [
                DropdownMenuItem(
                    value: 'ID_CARD',
                    child: Text(context.displayStrings.idCard)),
                DropdownMenuItem(
                    value: 'PASSPORT',
                    child: Text(context.displayStrings.passport))
              ],
              onChanged: (value) {
                if (value != null) setState(() => _type = value);
              }),
          const SizedBox(height: 12),
          TextField(
              controller: _id,
              decoration: InputDecoration(
                  labelText: context.displayStrings.documentNumber)),
          const SizedBox(height: 24),
          Text(context.displayStrings.advancedVerification,
              style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          OutlinedButton.icon(
              onPressed: _advancedBusy ? null : _pickDocument,
              icon: const Icon(Icons.upload_file),
              label: Text(_file == null
                  ? context.displayStrings.selectDocument
                  : context.displayStrings
                      .fileSelected(_file!.split('/').last))),
          FilledButton(
              onPressed:
                  _advancedBusy || _file == null ? null : _submitAdvanced,
              child: _advancedBusy
                  ? const CircularProgressIndicator()
                  : Text(context.displayStrings.submitAdvanced)),
          OutlinedButton.icon(
              onPressed: _busy
                  ? null
                  : () => Navigator.of(context).push(MaterialPageRoute(
                      builder: (_) => FaceVerificationPage(
                          api: widget.api,
                          name:
                              '${_lastName.text.trim()}${_firstName.text.trim()}',
                          idCard: _id.text.trim()))),
              icon: const Icon(Icons.face),
              label: Text(context.displayStrings.startFaceVerification)),
          if (_message != null)
            Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(_message!)),
          const SizedBox(height: 16),
          FilledButton(
              onPressed: _busy ? null : _submit,
              child: _busy
                  ? const CircularProgressIndicator()
                  : Text(context.displayStrings.submitIdentity)),
        ]),
      );
}
