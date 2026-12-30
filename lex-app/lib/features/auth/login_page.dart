import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/auth/session_store.dart';
import '../../core/theme/app_theme.dart';
import '../profile/support_page.dart';
import 'account_access_page.dart';
import 'auth_repository.dart';

class LoginPage extends StatefulWidget {
  const LoginPage(
      {required this.repository, required this.onAuthenticated, super.key});

  final AuthRepository repository;
  final void Function(LexSession session) onAuthenticated;

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _username = TextEditingController();
  final _password = TextEditingController();
  bool _obscure = true;
  var _signingIn = false;
  var _openingSupport = false;
  bool get _busy => _signingIn || _openingSupport;
  String Function(DisplayStrings)? _error;

  @override
  void dispose() {
    _username.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _openAccess(BuildContext context, AccessMode mode) async {
    final done = await Navigator.of(context).push<bool>(MaterialPageRoute(
        builder: (_) => AccountAccessPage(
            repository: widget.repository,
            mode: mode,
            onDone: () => Navigator.of(context).pop(true))));
    if (context.mounted && done == true) {
      _password.clear();
      setState(() => _error = null);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text(mode == AccessMode.register
              ? context.displayStrings.registered
              : context.displayStrings.passwordReset)));
    }
  }

  Future<void> _support() async {
    if (_busy) return;
    FocusScope.of(context).unfocus();
    setState(() => _openingSupport = true);
    try {
      final api = await widget.repository.guestSupport();
      if (!mounted) return;
      await Navigator.of(context).push<void>(
          MaterialPageRoute(builder: (_) => SupportPage.guest(api: api)));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(context.displayStrings.supportUnavailable)));
      }
    } finally {
      if (mounted) setState(() => _openingSupport = false);
    }
  }

  Future<void> _submit() async {
    if (_busy) return;
    if (_username.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = (strings) => strings.enterCredentials);
      return;
    }
    setState(() {
      _signingIn = true;
      _error = null;
    });
    try {
      final session = await widget.repository
          .signIn(username: _username.text, password: _password.text);
      if (mounted) widget.onAuthenticated(session);
    } catch (error) {
      if (mounted) setState(() => _error = (_) => '$error');
    } finally {
      if (mounted) setState(() => _signingIn = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      backgroundColor: context.panel,
      body: SafeArea(
          child: Center(
              child: SingleChildScrollView(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 26, vertical: 30),
                  child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 420),
                      child: AutofillGroup(
                          child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                            Wrap(
                                alignment: WrapAlignment.spaceBetween,
                                crossAxisAlignment: WrapCrossAlignment.center,
                                children: [
                                  const Brand(),
                                  if (DisplayScope.of(context) != null)
                                    IconButton(
                                        tooltip: context.displayStrings.display,
                                        onPressed: _busy
                                            ? null
                                            : () => DisplayScope.showSettings(
                                                context),
                                        icon: const Icon(Icons.language)),
                                  TextButton.icon(
                                      onPressed: _busy ? null : _support,
                                      icon: _openingSupport
                                          ? const SizedBox.square(
                                              dimension: 16,
                                              child: CircularProgressIndicator(
                                                  strokeWidth: 2))
                                          : const Icon(
                                              Icons.headset_mic_outlined,
                                              size: 18),
                                      label: Text(
                                          context.displayStrings.liveSupport))
                                ]),
                            const SizedBox(height: 32),
                            Text(context.displayStrings.signInTitle,
                                style: const TextStyle(
                                    fontWeight: FontWeight.w700, fontSize: 28)),
                            const SizedBox(height: 24),
                            TextField(
                                controller: _username,
                                enabled: !_busy,
                                autofillHints: const [AutofillHints.username],
                                textInputAction: TextInputAction.next,
                                autocorrect: false,
                                decoration: InputDecoration(
                                    labelText:
                                        context.displayStrings.emailOrPhone,
                                    prefixIcon:
                                        const Icon(Icons.person_outline)),
                                keyboardType: TextInputType.emailAddress),
                            const SizedBox(height: 14),
                            TextField(
                                controller: _password,
                                enabled: !_busy,
                                autofillHints: const [AutofillHints.password],
                                obscureText: _obscure,
                                enableSuggestions: false,
                                autocorrect: false,
                                decoration: InputDecoration(
                                    labelText: context.displayStrings.password,
                                    prefixIcon: const Icon(Icons.lock_outline),
                                    suffixIcon: IconButton(
                                        tooltip: _obscure
                                            ? context
                                                .displayStrings.showPassword
                                            : context
                                                .displayStrings.hidePassword,
                                        onPressed: () => setState(
                                            () => _obscure = !_obscure),
                                        icon: Icon(_obscure
                                            ? Icons.visibility_off_outlined
                                            : Icons.visibility_outlined))),
                                onSubmitted: (_) => _submit()),
                            if (_error != null)
                              Padding(
                                  padding: const EdgeInsets.only(top: 10),
                                  child: Text(_error!(context.displayStrings),
                                      style: TextStyle(
                                          color: Theme.of(context)
                                              .colorScheme
                                              .error))),
                            Align(
                                alignment: Alignment.centerRight,
                                child: TextButton(
                                    onPressed: _busy
                                        ? null
                                        : () => _openAccess(
                                            context, AccessMode.reset),
                                    child: Text(context
                                        .displayStrings.forgotPassword))),
                            const SizedBox(height: 8),
                            FilledButton(
                                onPressed: _busy ? null : _submit,
                                style: FilledButton.styleFrom(
                                    minimumSize: const Size.fromHeight(52)),
                                child: _signingIn
                                    ? const SizedBox.square(
                                        dimension: 20,
                                        child: CircularProgressIndicator(
                                            strokeWidth: 2))
                                    : Text(context.displayStrings.signIn,
                                        style: const TextStyle(
                                            fontSize: 16,
                                            fontWeight: FontWeight.w600))),
                            const SizedBox(height: 12),
                            Wrap(
                                alignment: WrapAlignment.center,
                                crossAxisAlignment: WrapCrossAlignment.center,
                                children: [
                                  Text(context.displayStrings.noAccount,
                                      style: TextStyle(color: context.muted)),
                                  TextButton(
                                      onPressed: _busy
                                          ? null
                                          : () => _openAccess(
                                              context, AccessMode.register),
                                      child: Text(
                                          context.displayStrings.signUpNow))
                                ]),
                            const SizedBox(height: 46),
                            Text(context.displayStrings.riskWarning,
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                    color: context.muted, fontSize: 12))
                          ])))))));
}
