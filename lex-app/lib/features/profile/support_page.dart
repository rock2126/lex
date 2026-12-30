import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../core/models/support_models.dart';
import '../../core/network/lex_api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/display_preferences.dart';
import 'support_strings.dart';

part 'support_chat.dart';
part 'support_tools.dart';
part 'support_emoji.dart';

const _bold = TextStyle(fontWeight: FontWeight.w600, fontSize: 14);

Widget _portrait(int n, [double size = 34]) => ClipOval(
    child: SvgPicture.asset('assets/support/avatar$n.svg',
        width: size, height: size));

String _time(BuildContext context, DateTime date) =>
    MaterialLocalizations.of(context).formatTimeOfDay(
        TimeOfDay.fromDateTime(date),
        alwaysUse24HourFormat: MediaQuery.alwaysUse24HourFormatOf(context));

String _timestamp(BuildContext context, DateTime date) =>
    '${MaterialLocalizations.of(context).formatCompactDate(date)} ${_time(context, date)}';

void _notice(BuildContext context, String Function(SupportStrings) text) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
        SnackBar(content: Builder(builder: (ctx) => Text(text(ctx.support)))));
}

Widget _button(String text, VoidCallback? tap,
        {IconData? icon, bool soft = false}) =>
    (soft ? FilledButton.tonal : FilledButton.new)(
        onPressed: tap,
        style: FilledButton.styleFrom(
            minimumSize: const Size(double.infinity, 44),
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(7))),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) ...[Icon(icon, size: 17), const SizedBox(width: 6)],
          Flexible(child: Text(text))
        ]));

class SupportPage extends StatefulWidget {
  const SupportPage({required this.api, super.key}) : scope = SupportScope.user;
  const SupportPage.guest({required this.api, super.key})
      : scope = SupportScope.guest;
  final SupportScope scope;
  final LexApiClient api;
  @override
  State<SupportPage> createState() => _SupportPageState();
}

typedef _Article = ({String question, String answer});

class _SupportPageState extends State<SupportPage> {
  String get _root => widget.scope.root;
  var _tab = 0;
  var _opening = false, _loadingHistory = false, _more = true;
  final _history = <String, SupportSession>{};
  final _query = TextEditingController();
  String? _language;
  int _articlesRequest = 0;
  _Article? _reading;
  List<_Article>? _articles;
  SupportJson _policy = {}, _me = {};
  SupportSession? _recent, _cursor;
  bool _articlesFailed = false, _meFailed = false, _historyFailed = false;
  String get _brand =>
      _policy['title']?.trim().isNotEmpty == true ? _policy['title'] : 'LEX';

  @override
  void initState() {
    super.initState();
    _loadMe();
    _loadPolicy();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final language = DisplayScope.of(context)?.language ?? widget.api.locale;
    if (_language == language) return;
    _language = language;
    _reading = null;
    _articles = null;
    _articlesFailed = false;
    _query.clear();
    _loadArticles();
  }

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    await Future.wait([_loadMe(), _loadArticles(), _loadPolicy()]);
  }

  Future<void> _loadMe() async {
    try {
      final me = await widget.api.getJson('$_root/me');
      final recent = me['recent'] is SupportJson && me['recent']['id'] != null
          ? SupportSession({
              ...me['recent'],
              if (me['preview'] != null) 'preview': me['preview'],
              if (me['unread'] != null) 'unread': me['unread'],
            })
          : null;
      if (mounted) {
        setState(() {
          _me = me;
          _recent = recent;
          _meFailed = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _meFailed = true);
    }
  }

  Future<void> _loadPolicy() async {
    try {
      final policy = await widget.api.getJson('$_root/policy');
      if (mounted) setState(() => _policy = policy);
    } on LexApiException {
      // The default LEX branding remains usable if policy is unavailable.
    }
  }

  Future<void> _loadArticles() async {
    final request = ++_articlesRequest;
    try {
      final data = await widget.api
          .getJson('$_root/articles', query: {'language': _language});
      final rows = (data['value'] as List)
          .cast<SupportJson>()
          .map((v) => (
                question: v['question'] as String,
                answer: v['answer'] as String
              ))
          .toList();
      if (mounted && request == _articlesRequest) {
        setState(() {
          _articles = rows;
          _articlesFailed = false;
        });
      }
    } catch (_) {
      if (mounted && request == _articlesRequest) {
        setState(() => _articlesFailed = true);
      }
    }
  }

  Future<void> _loadHistory({bool refresh = false}) async {
    if (_loadingHistory) return;
    setState(() {
      _loadingHistory = true;
      _historyFailed = false;
    });
    try {
      final cursor = refresh ? null : _cursor;
      final data = await widget.api.getJson('$_root/sessions',
          query: {'before': cursor?.updatedAt, 'cursor': cursor?.id});
      final page = (data['value'] as List)
          .cast<SupportJson>()
          .map(SupportSession.new)
          .toList();
      if (!mounted) return;
      setState(() {
        if (refresh) _history.clear();
        for (final session in page) {
          if (!session.direct) _history[session.id] = session;
        }
        _cursor = page.lastOrNull;
        _more = page.length == 50;
      });
    } catch (_) {
      if (mounted) setState(() => _historyFailed = true);
    } finally {
      if (mounted) setState(() => _loadingHistory = false);
    }
  }

  SupportJson _deviceHints() {
    final size = MediaQuery.sizeOf(context);
    final dimensions = [size.width, size.height]..sort();
    return {
      'screen': dimensions.map((n) => (n / 100).round() * 100).join('x'),
      'language': Platform.localeName.replaceAll('_', '-'),
      'zone': DateTime.now().timeZoneName,
    };
  }

  Future<void> _open([SupportSession? selected]) async {
    if (_opening) return;
    setState(() => _opening = true);
    try {
      final previous = _recent;
      if (selected == null &&
          previous != null &&
          !previous.closed &&
          previous.seq > 0) {
        if (!await _confirm(
                context, (s) => (s.startOver, s.endPrevious, s.endAndStart)) ||
            !mounted) {
          return;
        }
        await widget.api.postJson('${widget.scope.path(previous.id)}/actions',
            {'action': 'close', 'version': previous.version},
            requireSuccess: true);
        if (!mounted) return;
      }
      var current = selected;
      do {
        final session = current ??
            await widget.api.openSupportSession(widget.scope, _deviceHints());
        if (!mounted) return;
        final restart = await Navigator.of(context).push<bool>(
            MaterialPageRoute(
                builder: (_) => _Chat(
                    api: widget.api,
                    scope: widget.scope,
                    session: session,
                    brand: _brand,
                    csat: _policy['csat'] != false,
                    identity: _me['id'] ?? '')));
        if (!mounted) return;
        if (restart != true) break;
        current = null;
      } while (mounted);
      _loadMe();
      if (_tab == 1) _loadHistory(refresh: true);
    } catch (_) {
      if (mounted) {
        _loadMe();
        _notice(context, (s) => s.openFailed);
      }
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  Future<void> _linkGuest() async {
    if (_opening ||
        !await _confirm(
            context, (s) => (s.linkQuestion, s.linkDetails, s.confirmLink)) ||
        !mounted) {
      return;
    }
    setState(() => _opening = true);
    try {
      await widget.api.linkGuestHistory();
      if (!mounted) return;
      await _loadMe();
      if (mounted) {
        _select(1);
        _notice(context, (s) => s.linked);
      }
    } catch (_) {
      if (mounted) _notice(context, (s) => s.linkFailed);
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  void _select(int index) {
    setState(() {
      _tab = index;
      _reading = null;
      _query.clear();
    });
    if (index == 1) _loadHistory(refresh: true);
  }

  void _back() {
    if (_reading != null) {
      setState(() => _reading = null);
    } else if (_tab != 0) {
      _select(0);
    } else {
      Navigator.maybePop(context);
    }
  }

  @override
  Widget build(BuildContext context) {
    final home = _tab == 0;
    return PopScope(
        canPop: home,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) _back();
        },
        child: Scaffold(
            backgroundColor: context.panel,
            appBar: home
                ? null
                : AppBar(
                    backgroundColor: context.panel,
                    leading: IconButton(
                        tooltip: context.support.back,
                        onPressed: _back,
                        icon: const Icon(Icons.chevron_left)),
                    actions: [
                      if (DisplayScope.of(context) != null) _displayButton()
                    ],
                    centerTitle: false,
                    titleSpacing: 0,
                    title: Text(
                        _tab == 1
                            ? context.support.messages
                            : context.support.helpCenter,
                        style: _bold)),
            body: SafeArea(
                top: false,
                bottom: false,
                child: home
                    ? _home()
                    : _tab == 1
                        ? _sessions()
                        : _help()),
            bottomNavigationBar: DecoratedBox(
                decoration: BoxDecoration(
                    border: Border(top: BorderSide(color: context.line))),
                child: SafeArea(
                    top: false,
                    child: SizedBox(
                        height: 64,
                        child: Row(children: [
                          for (final tab in [
                            (Icons.home_outlined, context.support.home),
                            (
                              Icons.chat_bubble_outline,
                              context.support.messages
                            ),
                            (Icons.menu_book_outlined, context.support.help)
                          ].indexed)
                            Expanded(
                                child: InkWell(
                                    onTap: () => _select(tab.$1),
                                    child: Column(
                                        mainAxisAlignment:
                                            MainAxisAlignment.center,
                                        children: [
                                          Icon(tab.$2.$1,
                                              size: 18,
                                              color: _tab == tab.$1
                                                  ? context.palette.primary
                                                  : context.ink),
                                          const SizedBox(height: 3),
                                          Flexible(
                                              child: FittedBox(
                                                  fit: BoxFit.scaleDown,
                                                  child: Text(tab.$2.$2,
                                                      style: TextStyle(
                                                          fontSize: 12,
                                                          color: _tab == tab.$1
                                                              ? context.palette
                                                                  .primary
                                                              : context.ink))))
                                        ])))
                        ]))))));
  }

  Widget _displayButton({Color? color}) => IconButton(
      tooltip: context.support.display,
      color: color,
      onPressed: () => DisplayScope.showSettings(context),
      icon: const Icon(Icons.translate, size: 19));

  Widget _home() {
    final banner =
        context.dark ? const Color(0xff203966) : const Color(0xff2954da);
    final greeting = '${_policy['greeting'] ?? ''}';
    final online = _me['online'] == true;
    final hours = '${_policy['hours'] ?? ''}';
    return RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
            padding: EdgeInsets.zero,
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              Container(
                  decoration: BoxDecoration(
                      gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                        context.dark
                            ? const Color(0xff101e36)
                            : const Color(0xff152d60),
                        banner
                      ])),
                  padding: EdgeInsets.fromLTRB(
                      20, MediaQuery.paddingOf(context).top + 21, 20, 14),
                  child: DefaultTextStyle.merge(
                      style: const TextStyle(color: Colors.white, fontSize: 12),
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(children: [
                              SvgPicture.asset('assets/support/lex-dark.svg',
                                  width: 30, height: 30),
                              const SizedBox(width: 9),
                              Expanded(
                                  child: Text(context.support.brand(_brand),
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.w600))),
                              SizedBox(
                                  width: 60,
                                  height: 34,
                                  child: Stack(children: [
                                    _portrait(1),
                                    Positioned(right: 0, child: _portrait(2))
                                  ])),
                              if (DisplayScope.of(context) != null)
                                _displayButton(color: Colors.white),
                              if (Navigator.canPop(context))
                                IconButton(
                                    tooltip: context.support.close,
                                    onPressed: _back,
                                    color: Colors.white,
                                    icon: const Icon(Icons.close, size: 19),
                                    constraints: const BoxConstraints.tightFor(
                                        width: 34, height: 34),
                                    style: IconButton.styleFrom(
                                        tapTargetSize:
                                            MaterialTapTargetSize.shrinkWrap))
                            ]),
                            const SizedBox(height: 28),
                            Text(
                                greeting.isEmpty
                                    ? context.support.greeting
                                    : greeting,
                                style: const TextStyle(
                                    fontSize: 22,
                                    fontWeight: FontWeight.w600,
                                    height: 1.4)),
                            const SizedBox(height: 10),
                            Row(children: [
                              CircleAvatar(
                                  radius: 5,
                                  backgroundColor: online
                                      ? const Color(0xff19bf85)
                                      : Colors.white54),
                              const SizedBox(width: 9),
                              Expanded(
                                  child: Text(
                                      "${online ? context.support.online : context.support.offline}${hours.isEmpty ? '' : ' · ${context.support.hours} $hours'}"))
                            ])
                          ]))),
              Stack(children: [
                if (_recent != null) Container(height: 26, color: banner),
                Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 18),
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (_recent != null) ...[
                            _sessionCard(_recent!, home: true),
                            const SizedBox(height: 14)
                          ] else
                            const SizedBox(height: 18),
                          _button(
                              context.support.newChat, _opening ? null : _open,
                              icon: Icons.chat_bubble_outline),
                          if (widget.scope == SupportScope.user &&
                              widget.api.canLinkGuest)
                            Center(
                                child: TextButton(
                                    onPressed: _opening ? null : _linkGuest,
                                    child: Text(context.support.linkGuest))),
                          if (_meFailed)
                            TextButton(
                                onPressed: _loadMe,
                                child: Text(context.support.recentFailed)),
                          const SizedBox(height: 20),
                          Text(context.support.faq, style: _bold),
                          const SizedBox(height: 8),
                          ..._questions(true),
                          const SizedBox(height: 12),
                          _button(context.support.searchHelp, () => _select(2),
                              icon: Icons.search, soft: true)
                        ]))
              ])
            ]));
  }

  Widget _sessionCard(SupportSession session, {bool home = false}) {
    final subject = session.subject.trim().isEmpty
        ? context.support.subject
        : session.subject;
    final preview = session.preview;
    final timestamp = session.updatedAt > 0
        ? _timestamp(
            context, DateTime.fromMillisecondsSinceEpoch(session.updatedAt))
        : context.support.status(session.state);
    return Material(
        color: context.panel,
        shape: RoundedRectangleBorder(
            side: BorderSide(color: context.line),
            borderRadius: BorderRadius.circular(13)),
        child: InkWell(
            onTap: _opening ? null : () => _open(session),
            child: Padding(
                padding: const EdgeInsets.all(20),
                child: Row(children: [
                  _portrait(0),
                  const SizedBox(width: 10),
                  Expanded(
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                        Text(
                            home
                                ? (session.closed
                                    ? context.support.previous
                                    : context.support.resume)
                                : '$subject · ${session.closed ? context.support.resolved : context.support.active}',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: _bold),
                        const SizedBox(height: 4),
                        Text(
                            preview.isNotEmpty
                                ? preview
                                : home
                                    ? context.support.status(session.state)
                                    : timestamp,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style:
                                TextStyle(color: context.muted, fontSize: 12))
                      ])),
                  if (session.unread > 0)
                    Badge.count(
                        count: session.unread,
                        backgroundColor: context.palette.primary,
                        textColor: context.palette.onPrimary),
                  const Icon(Icons.chevron_right, size: 18)
                ]))));
  }

  Widget _sessions() => RefreshIndicator(
      onRefresh: () => _loadHistory(refresh: true),
      child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(18),
          children: [
            for (final session in _history.values) ...[
              _sessionCard(session),
              const SizedBox(height: 12)
            ],
            if (_loadingHistory)
              const LinearProgressIndicator()
            else if (_historyFailed)
              TextButton(
                  onPressed: _loadHistory,
                  child: Text(context.support.historyFailed))
            else if (_more)
              TextButton(
                  onPressed: _loadHistory,
                  child: Text(context.support.loadMore))
            else if (_history.isEmpty)
              Center(child: Text(context.support.noChats)),
            const SizedBox(height: 14),
            _button(context.support.newChat, _opening ? null : _open)
          ]));

  Iterable<Widget> _questions(bool home) sync* {
    if (_articlesFailed) {
      yield TextButton(
          onPressed: _loadArticles,
          child: Text(context.support.articlesFailed));
      return;
    }
    if (_articles == null) {
      yield const LinearProgressIndicator();
      return;
    }
    final query = _query.text.trim().toLowerCase();
    final list = home
        ? _articles!.take(4)
        : _articles!.where(
            (a) => '${a.question} ${a.answer}'.toLowerCase().contains(query));
    if (list.isEmpty) {
      yield Padding(
          padding: const EdgeInsets.all(12),
          child: Text(context.support.noArticles));
    }
    for (final a in list) {
      yield InkWell(
          onTap: () => setState(() {
                _tab = 2;
                _reading = a;
              }),
          child: Container(
              width: double.infinity,
              constraints: const BoxConstraints(minHeight: 46),
              alignment: Alignment.centerLeft,
              padding: const EdgeInsets.all(9),
              decoration: BoxDecoration(
                  border: Border(bottom: BorderSide(color: context.line))),
              child: Text(a.question, style: const TextStyle(fontSize: 13))));
    }
  }

  Widget _help() {
    final article = _reading;
    return ListView(padding: const EdgeInsets.all(18), children: [
      if (article == null) ...[
        TextField(
            controller: _query,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search),
                hintText: context.support.searchArticles)),
        ..._questions(false)
      ] else ...[
        Text(article.question,
            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600)),
        const SizedBox(height: 14),
        SelectableText(article.answer, style: const TextStyle(height: 1.7))
      ],
      const SizedBox(height: 20),
      _button(
          article == null ? context.support.contact : context.support.moreHelp,
          _opening
              ? null
              : () => _open(_recent?.closed == false ? _recent : null),
          soft: article == null)
    ]);
  }
}
