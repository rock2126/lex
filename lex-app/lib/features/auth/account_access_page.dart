import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import 'auth_repository.dart';

class AccountAccessPage extends StatefulWidget {
  const AccountAccessPage(
      {required this.repository,
      required this.mode,
      required this.onDone,
      super.key});

  final AuthRepository repository;
  final AccessMode mode;
  final VoidCallback onDone;

  @override
  State<AccountAccessPage> createState() => _AccountAccessPageState();
}

enum AccessMode { register, reset }

class _AccountAccessPageState extends State<AccountAccessPage> {
  final _address = TextEditingController();
  final _password = TextEditingController();
  final _repeat = TextEditingController();
  final _code = TextEditingController();
  var _phone = false;
  var _accepted = false;
  var _seconds = 0;
  var _busy = false;
  String? _error;
  Timer? _timer;

  bool get _register => widget.mode == AccessMode.register;

  @override
  void dispose() {
    _timer?.cancel();
    _address.dispose();
    _password.dispose();
    _repeat.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _sendCode() async {
    if (_address.text.trim().isEmpty) {
      setState(() => _error = context.displayStrings.enterContact);
      return;
    }
    try {
      await widget.repository.sendVerificationCode(
          address: _address.text, phone: _phone, phoneAreaCode: '+86');
      if (!mounted) return;
      setState(() {
        _seconds = 60;
        _error = null;
      });
      _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
        if (!mounted) return timer.cancel();
        if (_seconds <= 1) {
          timer.cancel();
          setState(() => _seconds = 0);
        } else {
          setState(() => _seconds--);
        }
      });
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    }
  }

  Future<void> _submit() async {
    if (_address.text.trim().isEmpty ||
        _password.text.isEmpty ||
        _password.text != _repeat.text) {
      setState(() => _error = context.displayStrings.checkCredentials);
      return;
    }
    if (_password.text.length < 6 ||
        !RegExp(r'[A-Z]').hasMatch(_password.text) ||
        !RegExp(r'[a-z]').hasMatch(_password.text) ||
        !RegExp(r'[\W_]').hasMatch(_password.text)) {
      setState(() => _error = context.displayStrings.passwordRequirements);
      return;
    }
    if (!RegExp(r'^\d+$').hasMatch(_code.text)) {
      setState(() => _error = context.displayStrings.enterCode);
      return;
    }
    if (_register && !_accepted) {
      setState(() => _error = context.displayStrings.acceptTerms);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_register) {
        await widget.repository.register(
            address: _address.text,
            password: _password.text,
            code: _code.text,
            country: 'CN',
            phone: _phone,
            phoneAreaCode: '+86');
      } else {
        await widget.repository.resetPassword(
            address: _address.text,
            password: _password.text,
            code: _code.text,
            phone: _phone);
      }
      if (mounted) widget.onDone();
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
            title: Text(_register
                ? context.displayStrings.register
                : context.displayStrings.resetPassword)),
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
          const SizedBox(height: 16),
          TextField(
              controller: _address,
              decoration: InputDecoration(
                  labelText: _phone
                      ? context.displayStrings.phone
                      : context.displayStrings.email),
              keyboardType:
                  _phone ? TextInputType.phone : TextInputType.emailAddress),
          const SizedBox(height: 12),
          TextField(
              controller: _password,
              decoration:
                  InputDecoration(labelText: context.displayStrings.password),
              obscureText: true),
          const SizedBox(height: 12),
          TextField(
              controller: _repeat,
              decoration: InputDecoration(
                  labelText: context.displayStrings.confirmPassword),
              obscureText: true),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(
                child: TextField(
                    controller: _code,
                    decoration: InputDecoration(
                        labelText: context.displayStrings.verificationCode),
                    keyboardType: TextInputType.number)),
            const SizedBox(width: 8),
            OutlinedButton(
                onPressed: _seconds > 0 ? null : _sendCode,
                child: Text(_seconds > 0
                    ? context.displayStrings.secondsLeft(_seconds)
                    : context.displayStrings.sendCode))
          ]),
          if (_register)
            CheckboxListTile(
                value: _accepted,
                onChanged: (value) =>
                    setState(() => _accepted = value ?? false),
                title: Text(context.displayStrings.termsAgreement),
                contentPadding: EdgeInsets.zero),
          if (_error != null)
            Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(_error!,
                    style:
                        TextStyle(color: Theme.of(context).colorScheme.error))),
          const SizedBox(height: 16),
          FilledButton(
              onPressed: _busy ? null : _submit,
              child: _busy
                  ? const CircularProgressIndicator()
                  : Text(_register
                      ? context.displayStrings.register
                      : context.displayStrings.resetPassword)),
        ]),
      );
}
