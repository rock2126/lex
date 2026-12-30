import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:lex_app/core/auth/session_store.dart';
import 'package:lex_app/core/network/lex_api_client.dart';
import 'package:lex_app/features/auth/auth_repository.dart';
import 'package:lex_app/features/home/assets_page.dart';
import 'package:lex_app/features/markets/quote_stream.dart';
import 'package:lex_app/features/portfolio/order_row.dart';
import 'package:lex_app/features/portfolio/portfolio_tab.dart';
import 'package:lex_app/features/profile/account_creation_page.dart';
import 'package:lex_app/features/profile/account_switch_page.dart';
import 'package:lex_app/features/profile/kyc_page.dart';
import 'package:lex_app/features/profile/notifications_page.dart';
import 'package:lex_app/features/profile/security_page.dart';
import 'package:lex_app/features/profile/support_page.dart';
import 'package:lex_app/features/profile/transfer_page.dart';

class _MemorySessionStore extends SessionStore {
  LexSession? _value;
  @override
  Future<LexSession?> read() async => _value;
  @override
  Future<void> write(LexSession session) async => _value = session;
  @override
  Future<void> clear() async => _value = null;
}

LexApiClient _mockApi(
    Future<http.Response> Function(http.Request request) handler) {
  final api = LexApiClient(client: MockClient(handler));
  api.origin = 'https://lex.test';
  api.accessToken = 'token';
  return api;
}

http.Response _jsonOk(Object? data) => http.Response(
      jsonEncode({'code': 200, 'success': true, 'data': data}),
      200,
      headers: {'content-type': 'application/json'},
    );

void main() {
  test('AuthRepository.sendVerificationCode passes @RequestParam via query',
      () async {
    final requests = <http.Request>[];
    final api = _mockApi((req) async {
      requests.add(req);
      if (req.url.path == '/platform/config.json') {
        return http.Response(
            jsonEncode({'CLIENT_ID_H5': 'c', 'CLIENT_SECRET_H5': 's'}), 200);
      }
      return _jsonOk(true);
    });
    final repo = AuthRepository(api, _MemorySessionStore());

    await repo.sendVerificationCode(address: 'user@lex.test', phone: false);
    await repo.sendVerificationCode(
        address: '13800138000', phone: true, phoneAreaCode: '+86');

    final emailReq = requests
        .firstWhere((r) => r.url.path.endsWith('/validateCode/customEmail'));
    expect(emailReq.url.queryParameters['email'], 'user@lex.test');

    final phoneReq = requests
        .firstWhere((r) => r.url.path.endsWith('/validateCode/customPhone'));
    expect(phoneReq.url.queryParameters['phone'], '13800138000');
    expect(phoneReq.url.queryParameters['phoneAreaCode'], '+86');
  });

  testWidgets('SecurityPage sends MD5 password and exact bind DTO fields',
      (tester) async {
    final calls = <Map<String, dynamic>>[];
    final api = _mockApi((req) async {
      calls.add({
        'path': req.url.path,
        'body': jsonDecode(req.body),
      });
      return _jsonOk(true);
    });

    await tester.pumpWidget(MaterialApp(home: SecurityPage(api: api)));
    await tester.enterText(find.widgetWithText(TextField, '邮箱'), 'a@lex.test');
    await tester.enterText(find.widgetWithText(TextField, '验证码'), '123456');
    await tester.enterText(find.widgetWithText(TextField, '新密码'), 'Secret123!');

    await tester.tap(find.text('绑定联系方式'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('修改密码'));
    await tester.pumpAndSettle();

    expect(calls[0]['path'], '/api/trade-crm/crmClient/user/bindEmail');
    expect(calls[0]['body'], {'email': 'a@lex.test', 'emailCode': 123456});

    expect(calls[1]['path'], '/api/trade-crm/crmClient/user/editPasswordEmail');
    expect(calls[1]['body'], {
      'newPassword': md5.convert(utf8.encode('Secret123!')).toString(),
      'validateCode': 123456,
    });
  });

  testWidgets('SupportPage opens IM session and loads/sends thread messages',
      (tester) async {
    final paths = <String>[];
    final api = _mockApi((req) async {
      paths.add('${req.method} ${req.url.path}');
      if (req.method == 'POST' &&
          req.url.path == '/api/im-manager/user/sessions') {
        return _jsonOk({'id': 'sess-1', 'state': 'AI'});
      }
      if (req.method == 'GET' &&
          req.url.path == '/api/im-manager/user/sessions/sess-1') {
        return _jsonOk({
          'session': {'id': 'sess-1'},
          'messages': [
            {'seq': 1, 'body': 'Welcome to LEX', 'createdAt': 1700000000000}
          ]
        });
      }
      if (req.method == 'POST' &&
          req.url.path == '/api/im-manager/user/sessions/sess-1/messages') {
        return _jsonOk({'seq': 2, 'body': 'Need help'});
      }
      return http.Response('not found', 404);
    });

    await tester.pumpWidget(MaterialApp(home: SupportPage(api: api)));
    await tester.pumpAndSettle();

    expect(paths, isNot(contains('POST /api/im-manager/user/sessions')));
    await tester.tap(find.text('发起新咨询'));
    await tester.pumpAndSettle();
    expect(find.text('Welcome to LEX'), findsOneWidget);
    await tester.enterText(
        find.widgetWithText(TextField, '输入消息…'), 'Need help');
    await tester.pump();
    await tester.tap(find.byTooltip('发送消息'));
    await tester.pumpAndSettle();

    expect(paths, contains('POST /api/im-manager/user/sessions'));
    expect(paths, contains('GET /api/im-manager/user/sessions/sess-1'));
    expect(
        paths, contains('POST /api/im-manager/user/sessions/sess-1/messages'));
  });

  testWidgets(
      'KycPage, NotificationsPage, AccountSwitchPage, TransferPage and AccountCreationPage use client endpoints and required fields',
      (tester) async {
    final seen = <Map<String, dynamic>>[];
    final api = _mockApi((req) async {
      seen.add({
        'method': req.method,
        'path': req.url.path,
        'body': req.body.isEmpty ? null : jsonDecode(req.body),
      });
      if (req.url.path == '/api/trade-crm/crmClient/user/detail') {
        return _jsonOk({
          'accountList': [
            {'id': '1001', 'name': 'Live', 'isSimulate': false, 'money': '100'}
          ]
        });
      }
      if (req.url.path == '/api/blade-message/message/my/list') {
        return _jsonOk({'records': []});
      }
      if (req.url.path == '/api/trade-crm/crmClient/account/accountGroup') {
        return _jsonOk([
          {'id': 'g-1', 'groupName': 'Standard'}
        ]);
      }
      return _jsonOk(true);
    });

    await tester.pumpWidget(MaterialApp(home: NotificationsPage(api: api)));
    await tester.pumpAndSettle();
    expect(seen.any((c) => c['path'] == '/api/blade-message/message/my/list'),
        isTrue);

    await tester.pumpWidget(MaterialApp(
        home: AccountSwitchPage(api: api, userId: 'u1', onSelected: (_) {})));
    await tester.pumpAndSettle();
    await tester
        .pumpWidget(MaterialApp(home: TransferPage(api: api, userId: 'u1')));
    await tester.pumpAndSettle();
    expect(
        seen
            .where((c) => c['path'] == '/api/trade-crm/crmClient/user/detail')
            .length,
        2);
    expect(seen.any((c) => c['path'] == '/api/trade-crm/crmApi/client/detail'),
        isFalse);

    await tester.pumpWidget(MaterialApp(home: KycPage(api: api)));
    await tester.enterText(find.widgetWithText(TextField, '名'), 'San');
    await tester.enterText(find.widgetWithText(TextField, '姓'), 'Zhang');
    await tester.enterText(
        find.widgetWithText(TextField, '证件号码'), '110101199001011234');
    await tester.drag(find.byType(ListView), const Offset(0, -400));
    await tester.pumpAndSettle();
    await tester.tap(find.text('提交认证'));
    await tester.pumpAndSettle();
    expect(
        seen.any((c) => c['path'] == '/api/trade-crm/crmClient/user/baseAuth'),
        isTrue);

    await tester.pumpWidget(MaterialApp(home: AccountCreationPage(api: api)));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Standard').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('提交开户'));
    await tester.pumpAndSettle();
    final createCall = seen
        .firstWhere((c) => c['path'] == '/api/trade-core/coreApi/account/save');
    expect(createCall['body']['name'], 'Standard');
  });

  testWidgets('OrderRow displays 未设置 when stopLoss/takeProfit are -1 or 0',
      (tester) async {
    final account = TradingAccount({
      'id': '1001',
      'currencyUnit': 'USD',
      'currencyDecimal': 2,
    });
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: OrderRow(
          row: const {
            'id': '9001',
            'symbol': 'EURUSD',
            'buySell': 'BUY',
            'orderVolume': '0.1',
            'startPrice': '1.08500',
            'symbolDecimal': 5,
            'stopLoss': -1,
            'takeProfit': 0,
          },
          kind: PortfolioTab.positions,
          account: account,
          hidden: false,
          action: null,
          chart: null,
        ),
      ),
    ));

    await tester.tap(find.text('EURUSD'));
    await tester.pumpAndSettle();

    expect(find.text('未设置'), findsNWidgets(2));
    expect(find.textContaining('-1'), findsNothing);
  });

  test('QuoteStream stays reusable across server disconnect and reconnect',
      () async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    addTearDown(() => server.close(force: true));
    var connections = 0;
    final secondSocket = Completer<WebSocket>();
    server.listen((request) async {
      final socket = await WebSocketTransformer.upgrade(request,
          protocolSelector: (_) => 'WebSocket');
      connections++;
      if (connections == 1) {
        await socket.close();
      } else {
        secondSocket.complete(socket);
      }
    });

    final stream = QuoteStream(
        websocketUrl: 'ws://127.0.0.1:${server.port}',
        userId: '1',
        token: 'fixture');
    addTearDown(stream.dispose);

    final disconnected = Completer<void>();
    await stream.connect('/000000/symbol/EURUSD/1', onDisconnect: () {
      if (!disconnected.isCompleted) disconnected.complete();
    });
    await disconnected.future.timeout(const Duration(seconds: 5));

    final tickFuture = stream.ticks.first;
    await stream.connect('/000000/symbol/EURUSD/1');
    final peer = await secondSocket.future.timeout(const Duration(seconds: 5));
    peer.add(jsonEncode({
      'header': {'msgId': 'tick'},
      'body': '1,1.1000,0,1.1002,0,source,EURUSD,1'
    }));
    final tick = await tickFuture.timeout(const Duration(seconds: 5));
    expect(tick.symbol, 'EURUSD');
    await peer.close();
  });
}
