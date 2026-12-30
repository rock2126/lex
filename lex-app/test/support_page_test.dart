import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:lex_app/app.dart';
import 'package:lex_app/core/auth/session_store.dart';
import 'package:lex_app/core/theme/display_preferences.dart';
import 'package:lex_app/core/models/support_models.dart';
import 'package:lex_app/core/network/lex_api_client.dart';
import 'package:lex_app/features/auth/auth_repository.dart';
import 'package:lex_app/features/auth/login_page.dart';
import 'package:lex_app/core/theme/app_theme.dart';
import 'package:lex_app/features/profile/support_page.dart';

http.Response _ok(Object? data) =>
    http.Response(jsonEncode({'data': data, 'success': true}), 200,
        headers: {'content-type': 'application/json'});
const _session = {'id': 's', 'state': 'AI', 'version': 3};
const _deposit = {
  'id': '9007199254740993',
  'orderNo': 'DP-001',
  'amount': '15.4900',
  'currency': 'USD',
  'status': '1',
  'createdAt': 1700000000000
};

Future<void> _launch(
    WidgetTester tester, http.Response Function(http.Request) respond,
    {ThemeData? theme, String identity = 'u:1'}) async {
  tester.view.physicalSize = const Size(380, 740);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final api = LexApiClient(
      client: MockClient((r) async => switch (r.url.pathSegments.last) {
            'me' => _ok({
                'recent': _session,
                'preview': '你好',
                'unread': '3',
                'online': true,
                'id': identity
              }),
            'policy' =>
              _ok({'title': 'LEX', 'hours': '09:00 - 18:00', 'csat': true}),
            'articles' => _ok([
                {'question': '修改杠杆', 'answer': '请查看账户管理'},
                {'question': '入金未到账', 'answer': '请查看资金记录'}
              ]),
            _ => respond(r)
          }))
    ..origin = 'https://lex.test'
    ..accessToken = 'signed';
  addTearDown(api.close);
  await tester.pumpWidget(
      MaterialApp(theme: theme ?? AppTheme.light, home: SupportPage(api: api)));
  await tester.pumpAndSettle();
}

Future<void> _tap(WidgetTester t, String text) async {
  await t.tap(find.text(text));
  await t.pumpAndSettle();
}

Future<void> _press(WidgetTester t, String tooltip) async {
  await t.tap(find.byTooltip(tooltip));
  await t.pumpAndSettle();
}

class _MemoryStore extends SessionStore {
  @override
  Future<void> clear() async {}
}

Future<DisplayPreferences> _switchable(
    WidgetTester t, Future<http.Response> Function(http.Request) respond,
    {bool guest = false}) async {
  t.view.physicalSize = const Size(320, 568);
  t.view.devicePixelRatio = 1;
  addTearDown(t.view.resetPhysicalSize);
  addTearDown(t.view.resetDevicePixelRatio);
  final api = LexApiClient(client: MockClient(respond))
    ..origin = 'https://lex.test'
    ..clientId = 'app'
    ..clientSecret = 'test'
    ..accessToken = 'signed';
  final preferences = DisplayPreferences();
  preferences.addListener(() => api.locale = preferences.language);
  addTearDown(api.close);
  addTearDown(preferences.dispose);
  final home = guest
      ? LoginPage(
          repository: AuthRepository(api, _MemoryStore()),
          onAuthenticated: (_) {})
      : SupportPage(api: api);
  await t.pumpWidget(DisplayScope(
      preferences: preferences,
      child: Builder(
          builder: (context) => MaterialApp(
              localizationsDelegates: GlobalMaterialLocalizations.delegates,
              supportedLocales: displayLocales.values,
              locale: DisplayScope.of(context)!.locale,
              theme: AppTheme.light,
              darkTheme: AppTheme.dark,
              themeMode: DisplayScope.of(context)!.theme,
              home: home))));
  await t.pumpAndSettle();
  return preferences;
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('Login restores the support language and theme', (t) async {
    final settings = DisplayPreferences();
    await settings.change(language: 'en-US', theme: ThemeMode.dark);
    settings.dispose();
    await t.pumpWidget(const LexApp());
    await t.pumpAndSettle();
    final entry = t.element(find.text('Live support'));
    expect(Theme.of(entry).brightness, Brightness.dark);
    expect(Localizations.localeOf(entry), const Locale('en', 'US'));
  });

  testWidgets(
      'Guest keeps the same chat, draft and emoji on language and theme changes',
      (t) async {
    final calls = <http.Request>[];
    final preferences = await _switchable(t, (r) async {
      calls.add(r);
      return _ok(switch (r.url.pathSegments.last) {
        'token' => 'g' * 72,
        'me' => {'id': 'g:1'},
        'policy' => {'title': 'LEX'},
        'articles' => [],
        'sessions' => _session,
        's' => {
            'session': {..._session, 'state': 'HUMAN'},
            'agentName': '山田',
            'team': 'trading',
            'readSeq': 2,
            'messages': [
              {'seq': 1, 'kind': 'SYSTEM', 'body': 'TRANSFERRED'},
              {'seq': 2, 'kind': 'USER', 'body': '保留客户原文'}
            ]
          },
        _ => true,
      });
    }, guest: true);
    await _tap(t, '在线客服');
    await _press(t, '语言与主题');
    await _tap(t, 'English');
    await _tap(t, 'Dark');
    expect(Theme.of(t.element(find.text('Done'))).brightness, Brightness.dark);
    await _tap(t, 'Done');
    expect(find.text('Hi, how can we help?'), findsOneWidget);
    await _tap(t, 'Start a new chat');
    expect(find.text('山田'), findsOneWidget);
    expect(find.textContaining('Trading team'), findsNothing);
    expect(find.text('Transferred to another agent'), findsOneWidget);
    await t.enterText(find.byType(TextField), 'Draft ');
    await _press(t, 'Chat options');
    await _tap(t, 'Language and theme');
    await _tap(t, '繁體中文');
    await _tap(t, '淺色');
    await _tap(t, '完成');
    expect(find.text('山田'), findsOneWidget);
    expect(find.textContaining('交易支援組'), findsNothing);
    expect(find.text('保留客户原文'), findsOneWidget);
    expect(find.text('Draft '), findsOneWidget);
    expect(
        Theme.of(t.element(find.text('Draft '))).brightness, Brightness.light);
    await _press(t, '表情符號');
    expect(find.text('搜尋表情符號'), findsOneWidget);
    await preferences.change(language: 'ja-JP', theme: ThemeMode.dark);
    await t.pumpAndSettle();
    expect(
        Theme.of(t.element(find.text('絵文字を検索'))).brightness, Brightness.dark);
    await _press(t, 'デフォルトの肌の色');
    await _press(t, '中間の肌色');
    await t.enterText(find.widgetWithText(TextField, '絵文字を検索'), '女性技術者');
    await t.pumpAndSettle();
    await _tap(t, '👩🏽‍💻');
    expect(find.text('Draft 👩🏽‍💻'), findsOneWidget);
    await _press(t, 'メッセージを送信');
    final sent = calls.singleWhere((r) => r.url.path.endsWith('/messages'));
    expect(jsonDecode(sent.body)['body'], 'Draft 👩🏽‍💻');
    expect(jsonDecode(sent.body)['language'], 'ja-JP');
    expect(sent.headers['Language'], 'ja-JP');
    expect(sent.url.path, '/api/im-manager/guest/sessions/s/messages');
    final open = calls.singleWhere((r) => r.url.path.endsWith('/sessions'));
    expect(jsonDecode(open.body)['language'], 'en-US');
    expect(calls.skip(1).map((r) => r.headers['X-Im-Guest']),
        everyElement('g' * 72));
    expect(calls.map((r) => r.headers['Blade-Auth']), everyElement(isNull));
    await _press(t, '戻る');
    await _press(t, 'サポートを閉じる');
    expect(find.text('チャットサポート'), findsOneWidget);
  });

  testWidgets('Help ignores stale translations and keeps custom content',
      (t) async {
    t.platformDispatcher.textScaleFactorTestValue = 1.5;
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    final pending = Completer<http.Response>();
    final languages = <String>[];
    final preferences = await _switchable(t, (r) async {
      if (r.url.path.endsWith('/articles')) {
        final lang = r.url.queryParameters['language']!;
        languages.add(lang);
        if (lang == 'zh-TW') return pending.future;
        return _ok([
          {'question': 'FAQ $lang', 'answer': 'Answer $lang'}
        ]);
      }
      return _ok(r.url.path.endsWith('/policy')
          ? {'greeting': 'Custom greeting'}
          : {});
    });
    await _tap(t, 'FAQ zh-CN');
    expect(find.text('Answer zh-CN'), findsOneWidget);
    await preferences.change(language: 'zh-TW');
    await t.pump();
    await preferences.change(language: 'ja-JP');
    await t.pumpAndSettle();
    pending.complete(_ok([
      {'question': 'stale', 'answer': 'stale'}
    ]));
    await t.pumpAndSettle();
    expect(find.text('FAQ ja-JP'), findsOneWidget);
    expect(find.text('stale'), findsNothing);
    expect(find.text('Answer zh-CN'), findsNothing);
    await _tap(t, 'ホーム');
    await preferences.change(language: 'en-US', theme: ThemeMode.dark);
    await t.pumpAndSettle();
    expect(find.text('Messages'), findsOneWidget);
    expect(find.text('Custom greeting'), findsOneWidget);
    await preferences.change(theme: ThemeMode.light);
    await t.pumpAndSettle();
    expect(languages, ['zh-CN', 'zh-TW', 'ja-JP', 'en-US']);
  });

  testWidgets(
      'Changing locale with a deposit dialog open preserves consent and values',
      (t) async {
    final posts = <http.Request>[];
    final preferences = await _switchable(t, (r) async {
      if (r.method == 'POST') posts.add(r);
      return _ok(switch (r.url.pathSegments.last) {
        'me' => {'id': 'u:1', 'recent': _session},
        'policy' => {},
        'articles' => [],
        's' => {'session': _session, 'messages': []},
        'deposits' => [_deposit],
        _ => true
      });
    });
    await _tap(t, '继续对话');
    await _press(t, '附件');
    await preferences.change(language: 'en-US');
    await t.pumpAndSettle();
    await _tap(t, 'Deposit order');
    expect(find.textContaining('Pending'), findsOneWidget);
    await _tap(t, '15.4900 USD');
    expect(find.text('Share this deposit and connect to an agent?'),
        findsOneWidget);
    await preferences.change(language: 'ja-JP', theme: ThemeMode.dark);
    await t.pumpAndSettle();
    expect(find.text('入金注文を共有して担当者に接続しますか？'), findsOneWidget);
    expect(find.textContaining('DP-001\n15.4900 USD'), findsOneWidget);
    await _tap(t, 'キャンセル');
    expect(posts, isEmpty);
  });

  testWidgets('Emoji replaces the selection and keeps the caret after it',
      (t) async {
    await _launch(t, (r) => _ok({'session': _session, 'messages': []}));
    await _tap(t, '继续对话');
    await t.enterText(find.byType(TextField), '甲乙丙');
    final draft = t.widget<TextField>(find.byType(TextField)).controller!;
    draft.selection = const TextSelection(baseOffset: 2, extentOffset: 1);
    await _press(t, '表情');
    await _tap(t, '😊');
    expect(draft.text, '甲😊丙');
    expect(draft.selection, const TextSelection.collapsed(offset: 3));
  });

  testWidgets(
      'Search and categories work on a small dark screen with the keyboard up',
      (t) async {
    await _launch(t, (r) => _ok({'session': _session, 'messages': []}),
        theme: AppTheme.dark);
    await _tap(t, '继续对话');
    t.view.physicalSize = const Size(320, 568);
    await _press(t, '表情');
    expect(Theme.of(t.element(find.text('搜索表情'))).brightness, Brightness.dark);
    await _press(t, '动物与自然');
    expect(find.text('🐵'), findsOneWidget);
    final search = find.widgetWithText(TextField, '搜索表情');
    await t.enterText(search, '无匹配的关键词');
    addTearDown(t.view.resetViewInsets);
    t.view.viewInsets = const FakeViewPadding(bottom: 300);
    await t.pumpAndSettle();
    expect(find.text('没有找到表情，请换个关键词'), findsOneWidget);
    await _press(t, '清空搜索');
    await t.enterText(search, '女程序员');
    await t.pumpAndSettle();
    expect(t.getBottomLeft(find.text('👩‍💻')).dy, lessThan(268));
    await _tap(t, '👩‍💻');
    expect(find.text('👩‍💻'), findsOneWidget);
  });

  testWidgets('Landscape search leaves space for results above the keyboard',
      (t) async {
    await _launch(t, (r) => _ok({'session': _session, 'messages': []}));
    await _tap(t, '继续对话');
    await _press(t, '表情');
    t.view.physicalSize = const Size(720, 320);
    addTearDown(t.view.resetViewInsets);
    t.view.viewInsets = const FakeViewPadding(bottom: 214);
    await t.pumpAndSettle();
    await t.enterText(find.widgetWithText(TextField, '搜索表情'), '点赞');
    await t.pumpAndSettle();
    expect(t.getBottomLeft(find.text('👍')).dy, lessThanOrEqualTo(106));
    await _tap(t, '👍');
    expect(find.text('👍'), findsOneWidget);
  });

  testWidgets('Chosen tone and recents persist only for their owner',
      (t) async {
    Future<void> open(String user) async {
      await t.pumpWidget(const SizedBox.shrink());
      await _launch(t, (r) => _ok({'session': _session, 'messages': []}),
          identity: user);
      await _tap(t, '继续对话');
      await _press(t, '表情');
    }

    await open('u:1');
    await _press(t, '默认肤色');
    await _press(t, '中等肤色');
    await t.enterText(find.widgetWithText(TextField, '搜索表情'), 'THUMBS up');
    await t.pumpAndSettle();
    await _tap(t, '👍🏽');
    expect(find.text('👍🏽'), findsOneWidget);
    await open('u:2');
    expect(find.text('👍'), findsOneWidget);
    await _press(t, '最近使用');
    expect(find.text('暂无最近使用的表情'), findsOneWidget);
    await open('u:1');
    expect(find.text('👋🏽'), findsWidgets);
    await _press(t, '最近使用');
    expect(find.text('👍🏽'), findsOneWidget);
  });

  testWidgets('Long press sends the selected mixed tone sequence intact',
      (t) async {
    final sent = <String>[];
    await _launch(t, (r) {
      if (r.method == 'POST') {
        sent.add(jsonDecode(r.body)['body']);
        return _ok(true);
      }
      return _ok({'session': _session, 'messages': []});
    });
    await _tap(t, '继续对话');
    await _press(t, '表情');
    await t.longPress(find.text('🤝'));
    await t.pumpAndSettle();
    await _tap(t, '🫱🏻‍🫲🏾');
    expect(sent, isEmpty);
    await _press(t, '发送消息');
    expect(sent, ['🫱🏻‍🫲🏾']);
  });

  testWidgets(
      'The UTF-16 limit rejects a partial emoji but permits replacement',
      (t) async {
    await _launch(t, (r) => _ok({'session': _session, 'messages': []}));
    await _tap(t, '继续对话');
    final draft = t.widget<TextField>(find.byType(TextField)).controller!;
    await t.enterText(find.byType(TextField), 'a' * 3999);
    await _press(t, '表情');
    await _tap(t, '😊');
    expect(find.text('消息过长，请缩短后再添加表情'), findsOneWidget);
    expect(draft.text, 'a' * 3999);
    draft.selection = const TextSelection(baseOffset: 3998, extentOffset: 3999);
    await _press(t, '表情');
    await _tap(t, '😊');
    expect(draft.text, '${'a' * 3998}😊');
  });

  test('Guest upload, download, read and sign-out isolate the visitor identity',
      () async {
    final calls = <http.Request>[];
    var issued = 0;
    final api = LexApiClient(client: MockClient((r) async {
      calls.add(r);
      if (r.url.path.endsWith('/token')) return _ok('${++issued}' * 72);
      if (r.url.path.endsWith('/sessions')) return _ok(_session);
      if (r.method == 'GET') return http.Response.bytes([4, 5], 200);
      return _ok(true);
    }))
      ..origin = 'https://lex.test'
      ..accessToken = 'stale';
    addTearDown(api.close);
    final auth = AuthRepository(api, _MemoryStore());
    const path = '/api/im-manager/guest/sessions/s';
    await auth.guestSupport();
    await api.openSupportSession(SupportScope.guest, {});
    await api.postFile('$path/attachments', {'clientId': 'c'},
        Uint8List.fromList([4, 5]), 'test.bin');
    expect(await api.downloadFile('$path/attachments/1'), [4, 5]);
    await api.putJson('$path/read', {'seq': 1});
    expect(calls.skip(1).map((r) => r.headers['X-Im-Guest']),
        everyElement('1' * 72));
    expect(calls.map((r) => r.headers['Blade-Auth']), everyElement(isNull));
    expect(api.canLinkGuest, isTrue);
    await auth.signOut();
    api.accessToken = 'other';
    expect(api.canLinkGuest, isFalse);
    await expectLater(api.downloadFile('$path/attachments/1'),
        throwsA(isA<LexApiException>()));
    await auth.guestSupport();
    await api.openSupportSession(SupportScope.guest, {});
    expect(calls.last.headers['X-Im-Guest'], '2' * 72);
    expect(jsonDecode(calls.last.body)['device']['device'],
        isNot(jsonDecode(calls[1].body)['device']['device']));
    await expectLater(api.getJson('https://unrelated.test$path'),
        throwsA(isA<LexApiException>()));
    expect(calls.every((r) => r.url.host == 'lex.test'), isTrue);
  });

  testWidgets('History shows the subject, public preview and unread count',
      (t) async {
    await _launch(
        t,
        (r) => _ok([
              {
                ..._session,
                'subject': '订单查询',
                'preview': '请查看进度',
                'unread': '2'
              }
            ]));
    expect(find.text('3'), findsOneWidget);
    expect(find.text('你好'), findsOneWidget);
    await _tap(t, '消息');
    expect(find.text('订单查询 · 进行中'), findsOneWidget);
    expect(find.text('请查看进度'), findsOneWidget);
    expect(find.text('2'), findsOneWidget);
  });

  test('Private files use authenticated multipart and binary endpoints',
      () async {
    final calls = <http.Request>[];
    final api = LexApiClient(client: MockClient((r) async {
      calls.add(r);
      return r.method == 'POST'
          ? _ok({'seq': 4})
          : http.Response.bytes([1, 2, 3], 200);
    }))
      ..origin = 'https://lex.test'
      ..accessToken = 'test';
    addTearDown(api.close);
    const path = '/api/im-manager/user/sessions/s/attachments';
    await api.postFile(path, {'clientId': 'c1', 'body': 'hello'},
        Uint8List.fromList([1, 2, 3]), 'test.bin');
    expect(await api.downloadFile('$path/4'), [1, 2, 3]);
    expect(
        calls.first.headers['content-type'], startsWith('multipart/form-data'));
    expect(calls.first.body, contains('filename="test.bin"'));
    expect(calls.first.body, contains('name="clientId"'));
    expect(calls.first.body, contains('c1'));
    expect(
        calls.map((r) => r.headers['Blade-Auth']), everyElement('Bearer test'));
  });

  testWidgets('Messages use the last received sequence through a full page',
      (t) async {
    final cursors = <String?>[];
    final reads = <int>[];
    await _launch(t, (r) {
      if (r.method == 'PUT') {
        reads.add(jsonDecode(r.body)['seq']);
        return _ok(true);
      }
      final after = r.url.queryParameters['after'];
      cursors.add(after);
      return _ok({
        'session': _session,
        'messages': [
          if (after == '0')
            for (var i = 1; i <= 100; i++)
              {'seq': i, 'kind': 'AI', 'body': '咨询 $i'}
          else
            {'seq': 101, 'kind': 'AI', 'body': '最新消息'}
        ]
      });
    });
    await _tap(t, '继续对话');
    expect(cursors, ['0', '100']);
    expect(reads, [101]);
    expect(find.text('最新消息'), findsOneWidget);
  });

  testWidgets('Help searches the article body without opening a conversation',
      (t) async {
    final requests = <String>[];
    await _launch(t, (r) {
      requests.add(r.method);
      return _ok(true);
    });
    expect(find.text('客服在线 · 服务时间 09:00 - 18:00'), findsOneWidget);
    await _tap(t, '搜索帮助中心');
    await t.enterText(find.byType(TextField), '账户');
    await t.pump();
    expect(find.text('入金未到账'), findsNothing);
    await _tap(t, '修改杠杆');
    expect(find.text('请查看账户管理'), findsOneWidget);
    expect(requests, isEmpty);
  });

  testWidgets(
      'History carries the last raw cursor across filtered direct sessions',
      (t) async {
    final queries = <Map<String, String>>[];
    await _launch(t, (r) {
      queries.add(r.url.queryParameters);
      return _ok(queries.length == 1
          ? [
              for (var i = 0; i < 50; i++)
                {'id': 'd$i', 'kind': 'DIRECT', 'updatedAt': 123}
            ]
          : [_session]);
    });
    await _tap(t, '消息');
    await _tap(t, '加载更多');
    expect(queries.last, {'cursor': 'd49', 'before': '123'});
    expect(find.text('在线咨询 · 进行中'), findsOneWidget);
  });

  testWidgets(
      'Continue, acknowledge, retry with the same ID and poll new messages',
      (t) async {
    final sent = <Map<String, dynamic>>[];
    final reads = <int>[];
    final after = <String?>[];
    await _launch(t, (r) {
      if (r.method == 'PUT') {
        reads.add(jsonDecode(r.body)['seq']);
        return _ok(true);
      }
      if (r.method == 'POST') {
        sent.add(jsonDecode(r.body));
        return sent.length == 1 ? http.Response('', 503) : _ok({'seq': 2});
      }
      final cursor = r.url.queryParameters['after'];
      after.add(cursor);
      return _ok({
        'session': _session,
        'otherReadSeq': 2,
        'messages': [
          if (cursor == '0') {'seq': 1, 'kind': 'AI', 'body': '欢迎咨询'},
          if (sent.length == 2 && cursor == '1')
            {'seq': 2, 'kind': 'USER', 'body': '申请协助'},
          if (cursor == '2') {'seq': 3, 'kind': 'AI', 'body': '请描述问题'}
        ]
      });
    });
    await _tap(t, '继续对话');
    expect(reads, [1]);
    await t.enterText(find.byType(TextField), '申请协助');
    await t.pump();
    await t.tap(find.byTooltip('发送消息'));
    await t.pumpAndSettle();
    await _tap(t, '重试');
    expect(sent.length, 2);
    expect(sent.first, sent.last);
    expect(sent.last['clientId'], isNotEmpty);
    expect(find.text('申请协助'), findsOneWidget);
    expect(find.byIcon(Icons.done_all), findsOneWidget);
    await t.pump(const Duration(seconds: 3));
    await t.pumpAndSettle();
    expect(find.text('请描述问题'), findsOneWidget);
    expect(after.last, '2');
    expect(reads.last, 3);
    await t.tap(find.byTooltip('返回'));
    await t.pumpAndSettle();
    final count = after.length;
    await t.pump(const Duration(seconds: 6));
    expect(after, hasLength(count));
  });

  testWidgets(
      'Handoff, confirmed close and customer feedback use current version',
      (t) async {
    var current = _session;
    final writes = <Map>[];
    await _launch(t, (r) {
      if (r.method == 'POST') {
        final body = jsonDecode(r.body) as Map;
        writes.add(body);
        if (r.url.path.endsWith('rating')) return _ok(true);
        current = {
          'id': 's',
          'state': body['action'] == 'handoff' ? 'HUMAN' : 'CLOSED',
          'version': writes.length + 3
        };
        return _ok(current);
      }
      if (r.url.path.endsWith('rating')) return _ok({'score': 0});
      return _ok({
        'session': current,
        'agentName': '管理员',
        'team': '资金组',
        'messages': []
      });
    });
    await _tap(t, '继续对话');
    await _tap(t, '转人工');
    expect(find.text('LEX 客服'), findsWidgets);
    expect(find.textContaining('管理员'), findsNothing);
    expect(find.textContaining('资金组'), findsNothing);
    await t.tap(find.byTooltip('会话操作'));
    await t.pumpAndSettle();
    await _tap(t, '结束会话');
    await _tap(t, '确认结束');
    await t.tap(find.byTooltip('5 星'));
    await t.pumpAndSettle();
    await _tap(t, '未解决');
    await _tap(t, '提交评价');
    expect(find.text('感谢你的 5 星评价'), findsOneWidget);
    expect(writes, [
      {'version': 3, 'action': 'handoff'},
      {'version': 4, 'action': 'close'},
      {'score': 5, 'solved': 'no', 'comment': '', 'version': 5}
    ]);
  });

  testWidgets(
      'Only explicit confirmation shares a deposit and preserves ID and amount',
      (t) async {
    final shares = <Map>[];
    await _launch(t, (r) {
      if (r.url.path.endsWith('deposits')) {
        if (r.method == 'GET') return _ok([_deposit]);
        shares.add(jsonDecode(r.body));
        return _ok(true);
      }
      return _ok({'session': _session, 'messages': []});
    });
    await _tap(t, '继续对话');
    await t.tap(find.byTooltip('附件'));
    await t.pumpAndSettle();
    await _tap(t, '入金订单');
    await _tap(t, '15.4900 USD');
    expect(shares, isEmpty);
    await _tap(t, '确认分享');
    expect(shares.single['id'], '9007199254740993');
    expect(shares.single['clientId'], isNotEmpty);
  });

  test('Internal role labels or account IDs are not customer-facing aliases',
      () {
    for (final name in [
      '管理员',
      '管理員',
      'Admin',
      'Supervisor',
      'u:25',
      '800123',
      'admin@example.invalid'
    ]) {
      final thread = SupportThread({
        'session': _session,
        'messages': [
          {'authorName': name, 'kind': 'AGENT'}
        ],
        'agentName': name
      });
      expect(thread.agent, isEmpty);
      expect(thread.messages.single.authorName, isEmpty);
    }
    expect(
        SupportThread(
            {'session': _session, 'messages': [], 'agentName': 'Alice'}).agent,
        'Alice');
  });

  testWidgets('Transfers keep the original names and snoozed status',
      (t) async {
    await _launch(
        t,
        (r) => _ok({
              'session': {..._session, 'state': 'HUMAN', 'agent': 'u:2'},
              'agentName': '第二位',
              'team': 'deposit',
              'snoozedUntil': DateTime.now().millisecondsSinceEpoch + 60000,
              'readSeq': 3,
              'messages': [
                {
                  'seq': 1,
                  'kind': 'AGENT',
                  'author': 'u:1',
                  'authorName': '第一位',
                  'body': '你好'
                },
                {'seq': 2, 'kind': 'AGENT', 'author': 'u:3', 'body': '请稍候'},
                {'seq': 3, 'kind': 'AGENT', 'author': 'u:2', 'body': '接入'}
              ]
            }));
    await _tap(t, '继续对话');
    expect(find.text('等待跟进'), findsOneWidget);
    expect(find.text('第一位'), findsOneWidget);
    expect(find.text('LEX 客服'), findsOneWidget);
    expect(find.text('第二位'), findsNWidgets(2));
    expect(find.textContaining('资金支持组'), findsNothing);
  });

  testWidgets('Reopening and a new closure reset the previous score',
      (t) async {
    var state = 'CLOSED';
    var version = 4;
    var reads = 0;
    await _launch(t, (r) {
      if (r.url.path.endsWith('/rating')) {
        reads++;
        return _ok({'score': version == 4 ? 4 : 0});
      }
      return _ok({
        'session': {'id': 's', 'state': state, 'version': version},
        'messages': []
      });
    });
    await _tap(t, '继续对话');
    expect(find.text('感谢你的 4 星评价'), findsOneWidget);
    state = 'WAITING';
    version++;
    await t.pump(const Duration(seconds: 3));
    await t.pumpAndSettle();
    expect(find.text('输入消息…'), findsOneWidget);
    state = 'CLOSED';
    version++;
    await t.pump(const Duration(seconds: 3));
    await t.pumpAndSettle();
    expect(find.text('本次服务体验如何？'), findsOneWidget);
    // Reopen and close again between two polls.
    version += 2;
    await t.pump(const Duration(seconds: 3));
    await t.pumpAndSettle();
    expect(reads, 3);
  });

  testWidgets(
      'Only signed in customers can open a shared deposit by message sequence',
      (t) async {
    final calls = <http.Request>[];
    await _launch(t, (r) {
      calls.add(r);
      if (r.url.path.endsWith('/deposits/9')) return _ok(_deposit);
      return _ok({
        'session': _session,
        'readSeq': 9,
        'messages': [
          {'seq': 9, 'kind': 'DEPOSIT', 'body': '•••• 0001'}
        ]
      });
    });
    await _tap(t, '继续对话');
    expect(find.text('选择入金订单'), findsNothing);
    expect(calls, hasLength(1));
    await _tap(t, '入金订单  •••• 0001  ›');
    expect(calls.last.url.path, '/api/im-manager/user/sessions/s/deposits/9');
    expect(calls.last.headers['Blade-Auth'], 'Bearer signed');
    expect(calls.last.headers['X-Im-Guest'], isNull);
    expect(find.text('15.4900 USD'), findsOneWidget);
  });

  testWidgets('Deposit prompt requires selection and confirmation', (t) async {
    final deposits = <String>[];
    await _launch(t, (r) {
      if (r.url.path.endsWith('/deposits')) {
        deposits.add(r.method);
        return _ok([_deposit]);
      }
      return _ok({
        'session': _session,
        'readSeq': 2,
        'messages': [
          {'seq': 1, 'kind': 'USER', 'body': '我的 USDT 入金没到账'},
          {'seq': 2, 'kind': 'AI', 'body': '可以核对订单'}
        ]
      });
    });
    await _tap(t, '继续对话');
    expect(deposits, isEmpty);
    await _tap(t, '选择入金订单');
    await _tap(t, '15.4900 USD');
    await _tap(t, '取消');
    expect(deposits, ['GET']);
  });

  testWidgets(
      'Login opens guest-only support and signed-in linking needs consent',
      (t) async {
    final calls = <http.Request>[];
    final token = 'g' * 72;
    final api = LexApiClient(client: MockClient((r) async {
      calls.add(r);
      return _ok(switch (r.url.pathSegments.last) {
        'token' => token,
        'me' => {'id': 'g:1'},
        'policy' => {'title': 'LEX'},
        'articles' => [],
        'sessions' => r.method == 'GET' ? [_session] : _session,
        's' => {
            'session': _session,
            'messages': [
              {'seq': 1, 'kind': 'USER', 'author': 'g:1', 'body': '我想咨询入金'},
              {'seq': 2, 'kind': 'DEPOSIT', 'body': '•••• 0001'}
            ]
          },
        _ => true
      });
    }))
      ..origin = 'https://lex.test'
      ..clientId = 'app'
      ..clientSecret = 'test'
      ..accessToken = 'stale';
    addTearDown(api.close);
    await t.pumpWidget(MaterialApp(
        theme: AppTheme.light,
        home: LoginPage(
            repository: AuthRepository(api, SessionStore()),
            onAuthenticated: (_) {})));
    await _tap(t, '在线客服');
    await _tap(t, '发起新咨询');
    await _press(t, '表情');
    await _tap(t, '😀');
    await _press(t, '表情');
    await _press(t, '最近使用');
    expect(
        find.descendant(
            of: find.byType(BottomSheet), matching: find.text('😀')),
        findsOneWidget);
    await _press(t, '关闭表情');
    expect(await const FlutterSecureStorage().readAll(), isEmpty);
    expect(find.text('我想咨询入金'), findsOneWidget);
    expect(find.textContaining('•••• 0001'), findsNothing);
    expect(find.text('选择入金订单'), findsNothing);
    await t.tap(find.byTooltip('附件'));
    await t.pumpAndSettle();
    expect(find.text('上传附件'), findsOneWidget);
    expect(find.text('入金订单'), findsNothing);
    await t.binding.handlePopRoute();
    await t.pumpAndSettle();
    await t.tap(find.byTooltip('返回'));
    await t.pumpAndSettle();
    await t.tap(find.byTooltip('关闭客服'));
    await t.pumpAndSettle();
    await _tap(t, '在线客服');
    expect(calls.first.url.path, '/api/im-manager/guest/token');
    expect(calls.first.method, 'POST');
    expect(calls.first.headers['X-Im-Guest'], isNull);
    final open = calls.singleWhere((r) => r.url.path.endsWith('/sessions'));
    expect(jsonDecode(open.body)['device']['device'],
        matches(RegExp(r'^[a-f0-9]{32}$')));
    for (final request in calls) {
      expect(request.url.path, startsWith('/api/im-manager/guest/'));
      expect(request.headers['Blade-Auth'], isNull);
      expect(request.headers['Authorization'], isNull);
      if (request != calls.first) expect(request.headers['X-Im-Guest'], token);
    }
    calls.clear();
    api.accessToken = 'signed-in';
    await t.pumpWidget(MaterialApp(
        key: UniqueKey(), theme: AppTheme.light, home: SupportPage(api: api)));
    await t.pumpAndSettle();
    await _tap(t, '关联访客记录');
    expect(calls.every((r) => r.headers['X-Im-Guest'] == null), isTrue);
    await _tap(t, '确认关联');
    final claim = calls.singleWhere((r) => r.url.path.endsWith('/claim-guest'));
    expect(claim.url.path, '/api/im-manager/user/claim-guest');
    expect(claim.headers['Blade-Auth'], 'Bearer signed-in');
    expect(claim.headers['X-Im-Guest'], token);
    expect(find.text('在线咨询 · 进行中'), findsOneWidget);
    await _tap(t, '首页');
    expect(find.text('关联访客记录'), findsNothing);
  });
}
