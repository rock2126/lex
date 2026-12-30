import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'core/auth/session_store.dart';
import 'core/network/lex_api_client.dart';
import 'core/notifications/push_notification_service.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/display_preferences.dart';
import 'features/auth/auth_repository.dart';
import 'features/auth/login_page.dart';
import 'features/home/home_page.dart';
import 'features/insights/insights_repository.dart';

class LexApp extends StatefulWidget {
  const LexApp({super.key});

  @override
  State<LexApp> createState() => _LexAppState();
}

class _LexAppState extends State<LexApp> {
  final _messenger = GlobalKey<ScaffoldMessengerState>();
  final _display = DisplayPreferences();
  final _api = LexApiClient();
  late final _sessions = SessionStore();
  late final _push = PushNotificationService(_api);
  late final _auth = AuthRepository(_api, _sessions);
  late final _insights = InsightsRepository(_api);
  LexSession? _session;
  Object? _startupError;
  var _loading = true;

  @override
  void initState() {
    super.initState();
    _display.addListener(() => _api.locale = _display.language);
    unawaited(_display.restore());
    _restoreSession();
  }

  Future<void> _restoreSession() async {
    if (!_loading) {
      setState(() {
        _loading = true;
        _startupError = null;
      });
    }
    try {
      final session = await _auth.restore();
      if (mounted) {
        setState(() => _session = session);
        if (session?.userId != null) unawaited(_push.start(session!.userId!));
      }
    } catch (error) {
      if (mounted) setState(() => _startupError = error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _display.dispose();
    _push.dispose();
    _api.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => DisplayScope(
      preferences: _display,
      child: Builder(
          builder: (context) => MaterialApp(
                localizationsDelegates: GlobalMaterialLocalizations.delegates,
                supportedLocales: displayLocales.values,
                locale: DisplayScope.of(context)!.locale,
                darkTheme: AppTheme.dark,
                themeMode: DisplayScope.of(context)!.theme,
                scaffoldMessengerKey: _messenger,
                title: 'LEX',
                debugShowCheckedModeBanner: false,
                theme: AppTheme.light,
                home: _loading
                    ? const Scaffold(
                        body: Center(
                            child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                            Brand(),
                            SizedBox(height: 30),
                            SizedBox(
                                width: 130,
                                child: LinearProgressIndicator(minHeight: 2))
                          ])))
                    : _startupError != null
                        ? _StartupError(retry: _restoreSession)
                        : _session == null
                            ? LoginPage(
                                repository: _auth,
                                onAuthenticated: (session) {
                                  setState(() => _session = session);
                                  if (session.userId != null) {
                                    unawaited(_push.start(session.userId!));
                                  }
                                })
                            : HomePage(
                                insights: _insights,
                                api: _api,
                                userId: _session?.userId,
                                push: _push,
                                onSignedOut: () async {
                                  try {
                                    await _push.stop();
                                  } catch (_) {
                                    _messenger.currentState
                                        ?.showSnackBar(SnackBar(
                                      content: Text(
                                          DisplayStrings(_display.language)
                                              .pushError),
                                    ));
                                  }
                                  await _auth.signOut();
                                  if (mounted) setState(() => _session = null);
                                },
                              ),
              )));
}

class _StartupError extends StatelessWidget {
  const _StartupError({required this.retry});

  final VoidCallback retry;

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              const Brand(),
              const SizedBox(height: 24),
              Text(context.displayStrings.connectionError,
                  textAlign: TextAlign.center),
              const SizedBox(height: 16),
              FilledButton(
                  onPressed: retry, child: Text(context.displayStrings.retry)),
            ]),
          ),
        ),
      );
}
