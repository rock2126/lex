import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';

class SecurityPage extends StatefulWidget {
  const SecurityPage({required this.api, super.key});

  final LexApiClient api;

  @override
  State<SecurityPage> createState() => _SecurityPageState();
}

class _SecurityPageState extends State<SecurityPage> {
  final _contact = TextEditingController();
  final _areaCode = TextEditingController(text: '+86');
  final _code = TextEditingController();
  final _password = TextEditingController();
  var _phone = false;
  var _busy = false;
  String? _message;

  Future<void> _bindContact() async {
    final code = int.tryParse(_code.text.trim());
    if (_contact.text.trim().isEmpty ||
        code == null ||
        (_phone && _areaCode.text.trim().isEmpty)) {
      setState(() => _message = context.displayStrings.enterContactCode);
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await widget.api.postJson(
          '/api/trade-crm/crmClient/user/bind${_phone ? 'Phone' : 'Email'}',
          _phone
              ? {
                  'phone': _contact.text.trim(),
                  'phoneAreaCode': _areaCode.text.trim(),
                  'phoneCode': code,
                }
              : {
                  'email': _contact.text.trim(),
                  'emailCode': code,
                });
      if (mounted) {
        setState(() => _message = context.displayStrings.contactLinked);
      }
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _changePassword() async {
    final code = int.tryParse(_code.text.trim());
    if (_password.text.length < 6 || code == null) {
      setState(() => _message = context.displayStrings.enterPasswordCode);
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await widget.api.postJson(
          '/api/trade-crm/crmClient/user/editPassword${_phone ? 'Phone' : 'Email'}',
          {
            'newPassword': md5.convert(utf8.encode(_password.text)).toString(),
            'validateCode': code
          });
      if (mounted) {
        setState(() => _message = context.displayStrings.passwordChanged);
      }
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _contact.dispose();
    _areaCode.dispose();
    _code.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(context.displayStrings.security)),
        body: ListView(padding: const EdgeInsets.all(24), children: [
          SegmentedButton<bool>(
              segments: [
                ButtonSegment(
                    value: false, label: Text(context.displayStrings.email)),
                ButtonSegment(
                    value: true, label: Text(context.displayStrings.phone))
              ],
              selected: {
                _phone
              },
              onSelectionChanged: (value) =>
                  setState(() => _phone = value.first)),
          const SizedBox(height: 12),
          if (_phone) ...[
            TextField(
                controller: _areaCode,
                decoration: InputDecoration(
                    labelText: context.displayStrings.callingCode)),
            const SizedBox(height: 12),
          ],
          TextField(
              controller: _contact,
              decoration: InputDecoration(
                  labelText: _phone
                      ? context.displayStrings.phone
                      : context.displayStrings.email)),
          const SizedBox(height: 12),
          TextField(
              controller: _code,
              decoration: InputDecoration(
                  labelText: context.displayStrings.verificationCode),
              keyboardType: TextInputType.number),
          FilledButton(
              onPressed: _busy ? null : _bindContact,
              child: Text(context.displayStrings.linkContact)),
          const Divider(height: 32),
          TextField(
              controller: _password,
              decoration: InputDecoration(
                  labelText: context.displayStrings.newPassword),
              obscureText: true),
          FilledButton(
              onPressed: _busy ? null : _changePassword,
              child: Text(context.displayStrings.changePassword)),
          if (_message != null)
            Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(_message!)),
        ]),
      );
}
