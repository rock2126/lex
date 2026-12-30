import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:http/http.dart' as http;

import '../l10n/app_messages.dart';
import '../models/support_models.dart';

class LexApiException implements Exception {
  const LexApiException(this.message,
      {this.statusCode, this.connectionFailure = false});

  final String message;
  final int? statusCode;
  final bool connectionFailure;

  // Only opt-in read paths may use this schedule. Authentication errors,
  // invalid content and business rejections need a user or server action.
  bool get temporary =>
      connectionFailure || const {408, 500, 502, 503, 504}.contains(statusCode);
  Duration? delayForRead(int attempt) {
    const delays = [2, 5, 12];
    if (!temporary || attempt < 0 || attempt >= delays.length) return null;
    return Duration(seconds: delays[attempt]);
  }

  @override
  String toString() => message;
}

class LexApiClient {
  LexApiClient(
      {http.Client? client, this.timeout = const Duration(seconds: 25)})
      : _client = client ?? http.Client();

  final http.Client _client;
  final Duration timeout;
  String origin = const String.fromEnvironment(
    'LEX_ORIGIN',
    defaultValue: 'https://client.vtstrade.com',
  );
  static const tenantId =
      String.fromEnvironment('LEX_TENANT_ID', defaultValue: '000000');
  String locale = 'zh-CN';
  DisplayStrings get strings => DisplayStrings(locale);
  String? clientId;
  String? clientSecret;
  String? websocketUrl;
  String? accessToken;
  String? tokenType;

  Future<Map<String, dynamic>> postForm(Uri uri, Map<String, String> fields,
      String clientId, String clientSecret) async {
    final credentials = base64Encode(utf8.encode('$clientId:$clientSecret'));
    try {
      final response = await _client
          .post(
            uri,
            headers: {
              'Accept': 'application/json',
              'Tenant-Id': tenantId,
              'Language': locale,
              'Authorization': 'Basic $credentials',
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: fields,
          )
          .timeout(timeout);
      dynamic decoded;
      try {
        decoded = response.body.isEmpty
            ? <String, dynamic>{}
            : jsonDecode(response.body);
      } catch (_) {
        throw LexApiException(strings.invalidResponse,
            statusCode: response.statusCode);
      }
      if (response.statusCode < 200 ||
          response.statusCode >= 300 ||
          decoded is! Map) {
        throw LexApiException(
          '${decoded is Map ? decoded['error_description'] ?? decoded['msg'] ?? strings.loginFailed : strings.loginFailed} (${response.statusCode})',
          statusCode: response.statusCode,
        );
      }
      return Map<String, dynamic>.from(decoded);
    } on TimeoutException {
      throw LexApiException(strings.loginTimeout);
    } on LexApiException {
      rethrow;
    } catch (_) {
      throw LexApiException(strings.networkError);
    }
  }

  ({String origin, String token, DateTime expires})? _guest;
  bool _guestHistory = false;
  String? _device;
  String _newDeviceId() {
    final random = Random.secure();
    return List.generate(
            16, (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'))
        .join();
  }

  bool get _guestActive =>
      _guest?.origin == origin && _guest!.expires.isAfter(DateTime.now());

  bool get canLinkGuest => _guestActive && _guestHistory && accessToken != null;

  Future<void> beginGuestSupport() async {
    if (_guestActive) return;
    final site = origin;
    final expires = DateTime.now().add(const Duration(days: 1));
    final data = await postJson('${SupportScope.guest.root}/token', const {},
        authorized: false, requireSuccess: true);
    final token = data['value'];
    if (origin != site || token is! String || token.length != 72) {
      throw LexApiException(strings.guestUnavailable);
    }
    clearSupportIdentity();
    _guest = (origin: site, token: token, expires: expires);
  }

  Future<SupportSession> openSupportSession(
      SupportScope scope, SupportJson device) async {
    final session = SupportSession(await postJson('${scope.root}/sessions', {
      'language': locale,
      'device': {...device, 'device': _device ??= _newDeviceId()}
    }));
    if (scope == SupportScope.guest) _guestHistory = true;
    return session;
  }

  Future<void> linkGuestHistory() async {
    if (!canLinkGuest) throw LexApiException(strings.guestHistoryUnavailable);
    await postJson('${SupportScope.user.root}/claim-guest', const {},
        requireSuccess: true);
    _guest = null;
    _guestHistory = false;
  }

  void clearSupportIdentity() {
    _guest = null;
    _guestHistory = false;
    _device = null;
  }

  Map<String, String> _headers(Uri uri, bool authorized) {
    final guest = uri.path.startsWith('${SupportScope.guest.root}/');
    final claim = uri.path == '${SupportScope.user.root}/claim-guest';
    final needsGuest =
        claim || (guest && uri.path != '${SupportScope.guest.root}/token');
    if (uri.origin != Uri.parse(origin).origin ||
        (needsGuest && !_guestActive)) {
      throw LexApiException(strings.identityUnavailable);
    }
    return {
      'Accept': 'application/json',
      'Tenant-Id': tenantId,
      'Language': locale,
      if (needsGuest) 'X-Im-Guest': _guest!.token,
      if (!guest && clientId != null && clientSecret != null)
        'Authorization':
            'Basic ${base64Encode(utf8.encode('$clientId:$clientSecret'))}',
      if (!guest && authorized && accessToken != null)
        'Blade-Auth': '${tokenType ?? 'Bearer'} $accessToken',
    };
  }

  Future<Uint8List> downloadFile(String path) async {
    final uri = Uri.parse(origin).resolve(path);
    final response = await _client.get(uri,
        headers: {..._headers(uri, true), 'Accept': '*/*'}).timeout(timeout);
    if (response.statusCode != 200 ||
        response.bodyBytes.isEmpty ||
        response.headers['content-type']?.startsWith('application/json') ==
            true) {
      throw LexApiException(strings.attachmentUnavailable,
          statusCode: response.statusCode);
    }
    return response.bodyBytes;
  }

  Future<Map<String, dynamic>> postFile(String path, Map<String, String> fields,
      Uint8List bytes, String name) async {
    final uri = Uri.parse(origin).resolve(path);
    final request = http.MultipartRequest('POST', uri)
      ..headers.addAll(_headers(uri, true))
      ..fields.addAll(fields)
      ..files.add(http.MultipartFile.fromBytes('file', bytes, filename: name));
    return _decode(await _client
        .send(request)
        .then(http.Response.fromStream)
        .timeout(timeout));
  }

  Future<Map<String, dynamic>> putJson(
          String path, Map<String, dynamic> body) =>
      _writeJson(path, body, _client.put);

  Future<Map<String, dynamic>> postJson(String path, Map<String, dynamic> body,
          {bool authorized = true,
          Map<String, dynamic>? query,
          bool requireSuccess = false}) =>
      _writeJson(path, body, _client.post,
          authorized: authorized, query: query, requireSuccess: requireSuccess);

  Future<Map<String, dynamic>> _writeJson(
      String path,
      Map<String, dynamic> body,
      Future<http.Response> Function(Uri,
              {Map<String, String>? headers, Object? body, Encoding? encoding})
          write,
      {bool authorized = true,
      Map<String, dynamic>? query,
      bool requireSuccess = false}) async {
    final uri = Uri.parse(origin).resolve(path).replace(
        queryParameters: query?.map((key, value) => MapEntry(key, '$value')));
    final headers = {
      ..._headers(uri, authorized),
      'Content-Type': 'application/json'
    };
    try {
      final response =
          await write(uri, headers: headers, body: jsonEncode(body))
              .timeout(timeout);
      return _decode(response, requireSuccess: requireSuccess);
    } on TimeoutException {
      throw LexApiException(strings.requestTimeout);
    } on LexApiException {
      rethrow;
    } catch (_) {
      throw LexApiException(strings.networkError);
    }
  }

  Future<Map<String, dynamic>> uploadDocument() async {
    final picked = await FilePicker.platform
        .pickFiles(type: FileType.image, withData: false);
    if (picked == null || picked.files.isEmpty) {
      throw LexApiException(strings.chooseDocument);
    }
    final path = picked.files.single.path;
    if (path == null || path.isEmpty) {
      throw LexApiException(strings.chooseDocument);
    }
    final uri =
        Uri.parse(origin).resolve('/api/blade-resource/oss/endpoint/put-file');
    final request = http.MultipartRequest('POST', uri)
      ..headers.addAll({
        'Accept': 'application/json',
        'Tenant-Id': tenantId,
        'Language': locale,
        if (clientId != null && clientSecret != null)
          'Authorization':
              'Basic ${base64Encode(utf8.encode('$clientId:$clientSecret'))}',
        if (accessToken != null)
          'Blade-Auth': '${tokenType ?? 'Bearer'} $accessToken',
      })
      ..files.add(await http.MultipartFile.fromPath('file', path,
          filename: picked.files.single.name));
    try {
      final response = await _client.send(request).timeout(timeout);
      final body = await response.stream.bytesToString();
      final decoded = body.isEmpty ? <String, dynamic>{} : jsonDecode(body);
      if (response.statusCode < 200 ||
          response.statusCode >= 300 ||
          decoded is! Map) {
        throw LexApiException(strings.uploadFailed(response.statusCode),
            statusCode: response.statusCode);
      }
      final data = decoded['data'];
      if (data is! Map) throw LexApiException(strings.uploadResponseInvalid);
      return Map<String, dynamic>.from(data);
    } on TimeoutException {
      throw LexApiException(strings.uploadTimeout);
    } on LexApiException {
      rethrow;
    } catch (_) {
      throw LexApiException(strings.uploadNetworkError);
    }
  }

  Future<Map<String, dynamic>> getRawJson(String path,
      {bool authorized = false}) async {
    final uri = Uri.parse(origin).resolve(path);
    final headers = <String, String>{
      'Accept': 'application/json',
      'Tenant-Id': tenantId,
      'Language': locale,
      if (clientId != null && clientSecret != null)
        'Authorization':
            'Basic ${base64Encode(utf8.encode('$clientId:$clientSecret'))}',
      if (authorized && accessToken != null)
        'Blade-Auth': '${tokenType ?? 'Bearer'} $accessToken',
    };
    try {
      final response =
          await _client.get(uri, headers: headers).timeout(timeout);
      dynamic decoded;
      try {
        decoded = response.body.isEmpty
            ? <String, dynamic>{}
            : jsonDecode(response.body);
      } catch (_) {
        throw LexApiException(strings.invalidResponse,
            statusCode: response.statusCode);
      }
      if (response.statusCode < 200 ||
          response.statusCode >= 300 ||
          decoded is! Map) {
        throw LexApiException(strings.configFailed(response.statusCode),
            statusCode: response.statusCode);
      }
      return Map<String, dynamic>.from(decoded);
    } on TimeoutException {
      throw LexApiException(strings.requestTimeout);
    } on LexApiException {
      rethrow;
    } catch (_) {
      throw LexApiException(strings.networkError);
    }
  }

  Future<Map<String, dynamic>> getJson(
    String path, {
    Map<String, dynamic>? query,
    bool authorized = true,
  }) async {
    final uri = Uri.parse(origin).resolve(path).replace(
          queryParameters: Map<String, String>.fromEntries(
            (query?.entries ?? const <MapEntry<String, dynamic>>[])
                .where((entry) =>
                    entry.value != null && '${entry.value}'.isNotEmpty)
                .map((entry) => MapEntry(entry.key, '${entry.value}')),
          ),
        );
    final headers = _headers(uri, authorized);
    try {
      final response =
          await _client.get(uri, headers: headers).timeout(timeout);
      return _decode(response);
    } on TimeoutException {
      throw LexApiException(strings.requestTimeout, connectionFailure: true);
    } on LexApiException {
      rethrow;
    } catch (_) {
      throw LexApiException(strings.networkError, connectionFailure: true);
    }
  }

  Map<String, dynamic> _decode(http.Response response,
      {bool requireSuccess = false}) {
    dynamic decoded;
    try {
      decoded = response.body.isEmpty
          ? <String, dynamic>{}
          : jsonDecode(response.body);
    } catch (_) {
      throw LexApiException(strings.invalidResponse,
          statusCode: response.statusCode);
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw LexApiException(
        '${decoded is Map ? decoded['msg'] ?? strings.requestFailed : strings.requestFailed} (${response.statusCode})',
        statusCode: response.statusCode,
      );
    }
    if (decoded is! Map<String, dynamic>) {
      throw LexApiException(strings.invalidResponseFormat,
          statusCode: response.statusCode);
    }
    if (decoded['success'] == false || decoded['error'] != null) {
      throw LexApiException(
          '${decoded['msg'] ?? decoded['error'] ?? strings.requestFailed}');
    }
    if (requireSuccess &&
        (decoded['success'] != true || decoded['data'] == false)) {
      throw LexApiException(strings.unconfirmed);
    }
    final data = decoded['data'];
    return data is Map<String, dynamic>
        ? data
        : <String, dynamic>{'value': data};
  }

  void close() => _client.close();
}
