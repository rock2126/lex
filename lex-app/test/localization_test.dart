import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:lex_app/core/auth/session_store.dart';
import 'package:lex_app/core/network/lex_api_client.dart';
import 'package:lex_app/core/notifications/push_notification_service.dart';
import 'package:lex_app/core/theme/display_preferences.dart';
import 'package:lex_app/features/auth/account_access_page.dart';
import 'package:lex_app/features/auth/auth_repository.dart';
import 'package:lex_app/features/auth/login_page.dart';
import 'package:lex_app/features/home/assets_page.dart';
import 'package:lex_app/features/home/home_page.dart';
import 'package:lex_app/features/insights/insights_page.dart';
import 'package:lex_app/features/insights/insights_repository.dart';
import 'package:lex_app/features/markets/chart_tools.dart';
import 'package:lex_app/features/markets/instrument_page.dart';
import 'package:lex_app/features/markets/market_book.dart';
import 'package:lex_app/features/markets/market_repository.dart';
import 'package:lex_app/features/markets/quote_stream.dart';
import 'package:lex_app/features/markets/trade_page.dart';
import 'package:lex_app/features/portfolio/account_operations_page.dart';
import 'package:lex_app/features/portfolio/funding_page.dart';
import 'package:lex_app/features/portfolio/order_action_page.dart';
import 'package:lex_app/features/portfolio/order_row.dart';
import 'package:lex_app/features/portfolio/portfolio_tab.dart';
import 'package:lex_app/features/portfolio/records_page.dart';
import 'package:lex_app/features/portfolio/wallet_page.dart';
import 'package:lex_app/features/profile/account_creation_page.dart';
import 'package:lex_app/features/profile/account_switch_page.dart';
import 'package:lex_app/features/profile/kyc_page.dart';
import 'package:lex_app/features/profile/notifications_page.dart';
import 'package:lex_app/features/profile/risk_disclosure_page.dart';
import 'package:lex_app/features/profile/security_page.dart';
import 'package:lex_app/features/profile/transfer_page.dart';
import 'package:lex_app/features/social/social_page.dart';
import 'package:lex_app/features/social/social_repository.dart';

Widget localized(DisplayPreferences preferences, Widget home) => DisplayScope(
    preferences: preferences,
    child: Builder(
        builder: (context) => MaterialApp(
              locale: DisplayScope.of(context)!.locale,
              supportedLocales: displayLocales.values,
              localizationsDelegates: GlobalMaterialLocalizations.delegates,
              home: home,
            )));

void useSmallScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(320, 568);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  testWidgets('guest can switch language without losing sign-in input',
      (tester) async {
    useSmallScreen(tester);
    final preferences = DisplayPreferences();
    final api = LexApiClient();
    addTearDown(preferences.dispose);
    addTearDown(api.close);
    await tester.pumpWidget(localized(
        preferences,
        LoginPage(
            repository: AuthRepository(api, SessionStore()),
            onAuthenticated: (_) {})));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'person@example.test');
    await tester.ensureVisible(find.text('登录'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('登录'));
    await tester.pumpAndSettle();
    expect(find.text('请输入账号和密码'), findsOneWidget);
    await tester.ensureVisible(find.byTooltip('语言与主题'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('语言与主题'));
    await tester.pumpAndSettle();
    for (final (name, done, button, support) in [
      ('English', 'Done', 'Sign in', 'Live support'),
      ('日本語', '完了', 'ログイン', 'チャットサポート'),
      ('繁體中文', '完成', '登入', '線上客服'),
      ('简体中文', '完成', '登录', '在线客服')
    ]) {
      await tester.tap(find.text(name));
      await tester.pumpAndSettle();
      await tester.tap(find.text(done));
      await tester.pumpAndSettle();
      expect(find.text(button), findsOneWidget);
      if (name == 'English') {
        expect(find.text('Enter your account and password.'), findsOneWidget);
      }
      expect(find.text(support), findsOneWidget);
      expect(find.text('person@example.test'), findsOneWidget);
      if (name != '简体中文') {
        await tester.tap(find.byIcon(Icons.language));
        await tester.pumpAndSettle();
      }
    }
  });
  testWidgets(
      'settings change refreshes signed-in quotes, portfolio and research',
      (tester) async {
    useSmallScreen(tester);
    final preferences = DisplayPreferences();
    final research = <String>[];
    final api = LexApiClient(client: MockClient((request) async {
      final lang = request.url.queryParameters['lang'];
      if (lang != null) {
        expect(request.headers['Language'], lang);
        research.add(lang);
      }
      final data = switch (request.url.pathSegments.last) {
        'detail' => {
            'accountList': [
              {
                'id': '1000001111',
                'isSimulate': false,
                'money': '20',
                'currencyUnit': 'USD',
                'status': 'ENABLE'
              }
            ]
          },
        'tradeSymbolList' => [
            {'symbol': 'XAUUSD', 'accountGroupId': 'g', 'classify': '20'}
          ],
        'klineList' => {'bars': [], 'buckets': []},
        _ => {'records': [], 'items': []}
      };
      return http.Response(jsonEncode({'success': true, 'data': data}), 200);
    }));
    preferences.addListener(() => api.locale = preferences.language);
    final push = PushNotificationService(api);
    addTearDown(push.dispose);
    addTearDown(preferences.dispose);
    addTearDown(api.close);
    await tester.pumpWidget(localized(
        preferences,
        HomePage(
            api: api,
            userId: 'user',
            push: push,
            insights: InsightsRepository(api),
            onSignedOut: () async {})));
    await tester.pumpAndSettle();
    Future<void> tap(String text) async {
      await tester.ensureVisible(find.text(text).last);
      await tester.pumpAndSettle();
      await tester.tap(find.text(text).last);
      await tester.pumpAndSettle();
    }

    await tap('我的');
    await tester.drag(find.byType(ListView).last, const Offset(0, -1600));
    await tester.pumpAndSettle();
    await tap('设置');
    await tap('English');
    expect(find.text('Settings'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.text('Live support'), findsOneWidget);
    await tap('Home');
    expect(find.text('Equity'), findsOneWidget);
    expect(find.text('Featured quotes'), findsOneWidget);
    await tap('Quotes');
    await tap('Commodities');
    expect(find.text('XAUUSD'), findsOneWidget);
    await preferences.change(language: 'ja-JP');
    await tester.pumpAndSettle();
    expect(find.text('商品'), findsOneWidget);
    expect(find.text('XAUUSD'), findsOneWidget);
    await tap('取引');
    expect(find.text('保有中の記録はありません'), findsOneWidget);
    expect(research, containsAll(['zh-CN', 'en-US', 'ja-JP']));
    await tester.pumpWidget(const SizedBox.shrink());
  });
  testWidgets(
      'order validation follows language without changing the draft or sending orders',
      (tester) async {
    useSmallScreen(tester);
    final preferences = DisplayPreferences();
    await preferences.change(language: 'en-US');
    final calls = <http.Request>[];
    final api = LexApiClient(client: MockClient((r) async {
      calls.add(r);
      return http.Response(jsonEncode({'success': true, 'data': '1.83'}), 200);
    }));
    addTearDown(preferences.dispose);
    addTearDown(api.close);
    await tester.pumpWidget(localized(
        preferences,
        TradePage(
            repository: MarketRepository(api),
            accountId: '123',
            symbol: const {
              'symbol': 'EURUSD',
              'accountGroupId': 'g1',
              'symbolDecimal': 5,
              'symbolConf': {
                'minTrade': '0.01',
                'tradeStep': '0.01',
                'maxTrade': '10',
                'tradeLicense': 'ENABLE',
                'limitStopLevel': 1,
                'orderType': '10,20,30,40,50,80,90'
              }
            },
            ticks: const Stream.empty(),
            initialQuote: QuoteTick(
                symbol: 'EURUSD',
                group: 'g1',
                buy: 1.10,
                sell: 1.10025,
                timestamp: DateTime.now().millisecondsSinceEpoch))));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Limit'));
    await tester.pumpAndSettle();
    await tester.enterText(
        find.widgetWithText(TextField, 'Order price'), '1.12');
    await tester.pumpAndSettle();
    expect(find.text('Order price must be at most 1.10024'), findsOneWidget);
    await preferences.change(language: 'ja-JP');
    await tester.pumpAndSettle();
    expect(find.text('注文価格は1.10024以下にしてください'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextField, '注文価格'), '1.09');
    await tester.pumpAndSettle();
    final preview = find.text('指値買い注文を確認');
    await tester.ensureVisible(preview);
    await tester.tap(preview);
    await tester.pumpAndSettle();
    expect(find.text('指値買い注文を確定'), findsOneWidget);
    expect(calls.single.url.pathSegments.last, 'newOrderMargin');
    expect(
        jsonDecode(calls.single.body), containsPair('type', 'LIMIT_BUY_ORDER'));
    expect(jsonDecode(calls.single.body), containsPair('limitPrice', '1.09'));
    await tester.pumpWidget(const SizedBox.shrink());
  });
  for (final locale in informationLanguages.keys) {
    testWidgets('narrow layout $locale', (tester) async {
      useSmallScreen(tester);
      final preferences = DisplayPreferences();
      await preferences.change(language: locale);
      final api = LexApiClient(
          client: MockClient((r) async => http.Response(
              jsonEncode({
                'success': true,
                'data': {'records': [], 'items': [], 'accountList': []}
              }),
              200)))
        ..locale = locale;
      addTearDown(preferences.dispose);
      addTearDown(api.close);
      final auth = AuthRepository(api, SessionStore());
      final insights = InsightsRepository(api);
      final book = MarketBook();
      final account = TradingAccount({
        'id': '123',
        'currencyUnit': 'USD',
        'isSimulate': false,
        'status': 'ENABLE',
        'money': 123
      });
      final symbol = {
        'symbol': 'EURUSD',
        'accountGroupId': 'g1',
        'classify': '30',
        'symbolDecimal': 5,
        'symbolConf': {
          'minTrade': '0.01',
          'maxTrade': '10',
          'tradeStep': '0.01',
          'tradeLicense': 'ENABLE',
          'limitStopLevel': 1,
          'orderType': '10,20,30,40,50,80,90'
        }
      };
      book.replace([symbol]);
      addTearDown(book.dispose);
      final order = {
        'symbol': 'EURUSD',
        'id': '123',
        'tradeAccountId': '123',
        'buySell': 'BUY',
        'orderVolume': '0.1',
        'type': 'LIMIT_BUY_ORDER'
      };
      for (final page in <Widget>[
        AccountAccessPage(
            repository: auth, mode: AccessMode.register, onDone: () {}),
        AccountAccessPage(
            repository: auth, mode: AccessMode.reset, onDone: () {}),
        AccountCreationPage(api: api),
        AccountSwitchPage(api: api, userId: 'u', onSelected: (_) {}),
        KycPage(api: api),
        SecurityPage(api: api),
        TransferPage(api: api, userId: 'u'),
        const RiskDisclosurePage(),
        NotificationsPage(api: api),
        Scaffold(body: AccountOperationsPage(api: api, accountId: '123')),
        FundingPage(api: api, accountId: '123'),
        OrderActionPage(
            api: api,
            accountId: '123',
            order: order,
            kind: PortfolioTab.pending),
        Scaffold(
            body: ListView(children: [
          OrderRow(
              row: order,
              account: account,
              hidden: false,
              kind: PortfolioTab.pending,
              action: () {},
              chart: () {})
        ])),
        Scaffold(body: RecordsPage(api: api, accountId: '123')),
        WalletPage(api: api, accountId: '123'),
        InstrumentPage(book: book, symbol: symbol, order: (_) {}),
        Scaffold(
            body: Column(children: [
          ChartIntervals(interval: '15', select: (_) {}),
          ChartTools(ready: true, style: 1, onTool: (_) {})
        ])),
        SocialPage(repository: SocialRepository(api), accountId: '123'),
        Scaffold(body: NewsTab(repository: insights)),
        Scaffold(body: CalendarTab(repository: insights)),
      ]) {
        await tester.pumpWidget(localized(
            preferences, KeyedSubtree(key: UniqueKey(), child: page)));
        await tester.pumpAndSettle();
        if (find.byType(OrderRow).evaluate().isNotEmpty) {
          await tester.tap(find.byType(OrderRow));
          await tester.pumpAndSettle();
        }
        if (locale == 'en-US') {
          final leftovers = tester
              .widgetList<Text>(find.byType(Text))
              .map((t) => t.data ?? '')
              .where((s) => RegExp(r'[\u4e00-\u9fff]').hasMatch(s));
          expect(leftovers, isEmpty, reason: page.runtimeType.toString());
        }
        final list = find.byType(ListView);
        if (list.evaluate().isNotEmpty) {
          await tester.drag(list.first, const Offset(0, -1200));
          await tester.pumpAndSettle();
        }
        expect(tester.takeException(), isNull,
            reason: page.runtimeType.toString());
      }
      await tester.pumpWidget(const SizedBox.shrink());
    });
  }
}
