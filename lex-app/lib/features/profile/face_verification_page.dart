import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';

class FaceVerificationPage extends StatefulWidget {
  const FaceVerificationPage(
      {required this.api, required this.name, required this.idCard, super.key});

  final LexApiClient api;
  final String name;
  final String idCard;

  @override
  State<FaceVerificationPage> createState() => _FaceVerificationPageState();
}

class _FaceVerificationPageState extends State<FaceVerificationPage> {
  var _busy = false;
  String? _message;
  StreamSubscription<Uri>? _deepLinkSubscription;

  @override
  void initState() {
    super.initState();
    final links = AppLinks();
    _deepLinkSubscription = links.uriLinkStream.listen(_handleDeepLink);
    links.getInitialLink().then((uri) {
      if (uri != null) _handleDeepLink(uri);
    });
  }

  void _handleDeepLink(Uri uri) {
    if (uri.scheme != 'lexapp' || uri.host != 'kyc-result') return;
    final token =
        uri.queryParameters['BizToken'] ?? uri.queryParameters['bizToken'];
    if (token == null || token.isEmpty || !mounted) return;
    _updateResult(token);
  }

  Future<void> _updateResult(String token) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await widget.api.postJson(
          '/api/trade-crm/crmClient/face/updateFaceResult',
          {'bizToken': token});
      if (mounted) {
        setState(() => _message = context.displayStrings.faceSubmitted);
      }
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _deepLinkSubscription?.cancel();
    super.dispose();
  }

  Future<void> _start() async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final data = await widget.api
          .postJson('/api/trade-crm/crmClient/face/getFaceAuthUrl', {
        'idCard': widget.idCard,
        'name': widget.name,
        'redirectUrl': 'lexapp://kyc-result'
      });
      final raw = data['url'] ?? data['Url'];
      final url = raw is String ? Uri.tryParse(raw) : null;
      if (url == null ||
          url.scheme != 'https' ||
          !await launchUrl(url, mode: LaunchMode.externalApplication)) {
        throw LexApiException(widget.api.strings.faceUnavailable);
      }
    } catch (error) {
      if (mounted) setState(() => _message = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(context.displayStrings.faceVerification)),
        body: ListView(padding: const EdgeInsets.all(24), children: [
          Card(
              child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(context.displayStrings.faceHint))),
          if (_message != null)
            Padding(
                padding: const EdgeInsets.only(top: 16),
                child: Text(_message!)),
          const SizedBox(height: 16),
          FilledButton(
              onPressed: _busy ? null : _start,
              child: _busy
                  ? const CircularProgressIndicator()
                  : Text(context.displayStrings.startFaceVerification)),
        ]),
      );
}
