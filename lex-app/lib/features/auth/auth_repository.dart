import 'dart:convert';

import 'package:crypto/crypto.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/auth/session_store.dart';
import '../../core/network/lex_api_client.dart';

class AuthRepository {
  const AuthRepository(this._api, this._sessions);

  final LexApiClient _api;
  final SessionStore _sessions;

  Future<LexSession?> restore() async {
    final session = await _sessions.read();
    if (session == null) return null;
    await _loadConfig();
    _api.accessToken = session.accessToken;
    _api.tokenType = session.tokenType;
    if (_isExpired(session)) return _refresh(session);
    return session;
  }

  Future<void> ensureConfig() => _loadConfig();

  Future<void> _loadConfig() async {
    final config = await _api.getRawJson('/platform/config.json');
    _api.clientId = '${config['CLIENT_ID_H5'] ?? ''}';
    _api.clientSecret = '${config['CLIENT_SECRET_H5'] ?? ''}';
    _api.websocketUrl = config['ws']?.toString();
    if (_api.clientId!.isEmpty || _api.clientSecret!.isEmpty) {
      throw LexApiException(_api.strings.incompleteConfig);
    }
  }

  bool _isExpired(LexSession session) =>
      session.expiresAt != null &&
      session.expiresAt! <= DateTime.now().millisecondsSinceEpoch + 30000;

  Future<LexSession?> _refresh(LexSession session) async {
    if (session.refreshToken == null || session.refreshToken!.isEmpty) {
      await signOut();
      return null;
    }
    final uri = Uri.parse(_api.origin).resolve('/api/blade-auth/oauth/token');
    final fields = {
      'grant_type': 'refresh_token',
      'scope': 'all',
      'refresh_token': session.refreshToken!,
    };
    try {
      final response =
          await _api.postForm(uri, fields, _api.clientId!, _api.clientSecret!);
      final next = LexSession.fromJson({
        ...session.toJson(),
        ...response,
        'user_id': session.userId,
        'expires_at': DateTime.now().millisecondsSinceEpoch +
            (int.tryParse('${response['expires_in'] ?? 3600}') ?? 3600) * 1000,
      });
      await _sessions.write(next);
      _api.accessToken = next.accessToken;
      _api.tokenType = next.tokenType;
      return next;
    } catch (_) {
      await signOut();
      return null;
    }
  }

  Future<LexSession> signIn(
      {required String username, required String password}) async {
    await _loadConfig();
    final clientId = _api.clientId!;
    final clientSecret = _api.clientSecret!;
    final uri = Uri.parse(_api.origin).resolve('/api/blade-auth/oauth/token');
    final fields = {
      'grant_type': 'password',
      'scope': 'all',
      'username': username.trim(),
      'password': md5.convert(utf8.encode(password)).toString(),
    };
    final tokenResponse =
        await _api.postForm(uri, fields, clientId, clientSecret);
    final session = LexSession.fromJson({
      ...tokenResponse,
      'expires_at': DateTime.now().millisecondsSinceEpoch +
          (int.tryParse('${tokenResponse['expires_in'] ?? 3600}') ?? 3600) *
              1000,
    });
    if (session.accessToken.isEmpty) {
      throw LexApiException(_api.strings.missingToken);
    }
    await _sessions.write(session);
    _api.accessToken = session.accessToken;
    _api.tokenType = session.tokenType;
    return session;
  }

  Future<void> sendVerificationCode(
      {required String address,
      required bool phone,
      String? phoneAreaCode}) async {
    await _loadConfig();
    final suffix = phone ? 'Phone' : 'Email';
    await _api.postJson(
        '/api/trade-crm/crmClient/validateCode/custom$suffix', const {},
        query: {
          if (phone) 'phone': address.trim(),
          if (phone && phoneAreaCode != null) 'phoneAreaCode': phoneAreaCode,
          if (!phone) 'email': address.trim(),
        },
        authorized: false);
  }

  Future<void> register(
      {required String address,
      required String password,
      required String code,
      required String country,
      bool phone = false,
      String? phoneAreaCode}) async {
    await _loadConfig();
    await _api.postJson(
        '/api/trade-crm/crmClient/register/submit${phone ? 'Phone' : 'Email'}',
        {
          'emailOrPhone': address.trim(),
          'validateCode': int.tryParse(code),
          'country': country,
          'code': const String.fromEnvironment('LEX_REGISTER_CODE',
              defaultValue: 'STANDARD'),
          'password': md5.convert(utf8.encode(password)).toString(),
          if (phoneAreaCode != null) 'phoneAreaCode': phoneAreaCode,
        },
        authorized: false);
  }

  Future<void> resetPassword(
      {required String address,
      required String password,
      required String code,
      bool phone = false}) async {
    await _loadConfig();
    await _api.postJson(
        '/api/trade-crm/crmClient/register/forgetPassword${phone ? 'Phone' : 'Email'}',
        {
          'emailOrPhone': address.trim(),
          'validateCode': int.tryParse(code),
          'newPassword': md5.convert(utf8.encode(password)).toString(),
        },
        authorized: false);
  }

  Future<LexApiClient> guestSupport() async {
    await _api.beginGuestSupport();
    return _api;
  }

  Future<void> signOut() async {
    _api.clearSupportIdentity();
    await _sessions.clear();
    _api.accessToken = null;
    _api.tokenType = null;
  }
}
