part of 'support_page.dart';

const _messageLimit = 4000;

class _Chat extends StatefulWidget {
  const _Chat(
      {required this.api,
      required this.scope,
      required this.session,
      required this.brand,
      required this.csat,
      required this.identity});
  final LexApiClient api;
  final SupportScope scope;
  final SupportSession session;
  final String brand, identity;
  final bool csat;
  @override
  State<_Chat> createState() => _ChatState();
}

class _ChatState extends State<_Chat> with WidgetsBindingObserver {
  late SupportSession _session = widget.session;
  late final _emoji = _EmojiPreferences(_customer
      ? [widget.api.origin, LexApiClient.tenantId, widget.identity]
      : null);
  final _draft = TextEditingController();
  final _scroll = ScrollController();
  final _messages = <SupportMessage>[];
  final _pollInterval = const Duration(seconds: 3);
  late final Timer _timer;
  bool _polling = false,
      _again = false,
      _foreground = true,
      _failed = false,
      _busy = false;
  int _read = 0, _otherRead = 0;
  String _agent = '';
  Future<void> Function()? _retry;
  int _snoozedUntil = 0;
  String get _path => widget.scope.path(_session.id);
  bool get _customer =>
      widget.scope == SupportScope.user &&
      widget.identity.startsWith('u:') &&
      !_session.direct;
  bool get _canShare => _customer && !_session.closed;
  bool get _promptForDeposit =>
      _canShare &&
      _messages.reversed
              .where((m) => m.kind == 'USER' || m.kind == 'DEPOSIT')
              .firstOrNull
              ?.asksAboutDeposit ==
          true;
  String get _title => switch (_session.state) {
        'AI' => '${widget.brand} ${context.support.assistant}',
        'WAITING' => context.support.waiting,
        _ => _agent.isEmpty ? context.support.brand(widget.brand) : _agent
      };

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _timer = Timer.periodic(_pollInterval, (_) => _poll());
    _poll();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) _poll();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer.cancel();
    _draft.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _poll() async {
    if (!mounted || !_foreground) return;
    if (_polling) {
      _again = true;
      return;
    }
    _polling = true;
    try {
      final after = _messages.lastOrNull?.seq ?? 0;
      final result = SupportThread(
          await widget.api.getJson(_path, query: {'after': after}));
      if (!mounted) return;
      final rows = result.messages.where((m) => m.seq > after);
      setState(() {
        if (result.session.version >= _session.version) {
          _session = result.session;
          _snoozedUntil = result.snoozedUntil;
          _agent = result.agent;
        }
        _messages.addAll(rows);
        if (result.otherRead > _otherRead) _otherRead = result.otherRead;
        if (result.read > _read) _read = result.read;
        _failed = false;
      });
      if (result.messages.length == 100 && rows.isNotEmpty) {
        _again = true;
        return;
      }
      final seq = _messages.lastOrNull?.seq ?? 0;
      if (_foreground &&
          seq > _read &&
          ModalRoute.of(context)?.isCurrent == true &&
          (!_scroll.hasClients || _scroll.offset < 32)) {
        await widget.api.putJson('$_path/read', {'seq': seq});
        _read = seq;
      }
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    } finally {
      _polling = false;
      if (_again) {
        _again = false;
        _poll();
      }
    }
  }

  Future<void> _send(Future<void> Function() write) async {
    if (_busy || _session.closed) return;
    setState(() {
      _busy = true;
      _retry = null;
    });
    try {
      await write();
      if (!mounted) return;
      if (_scroll.hasClients) _scroll.jumpTo(0);
    } catch (_) {
      if (mounted) setState(() => _retry = write);
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        _poll();
      }
    }
  }

  void _submit({Uint8List? file, String? filename, String? order}) {
    final body = order == null ? _draft.text.trim() : '';
    if (body.isEmpty && file == null && order == null) return;
    if (body.length > _messageLimit) {
      _notice(context, (s) => s.tooLong);
      return;
    }
    final clientId = DateTime.now().microsecondsSinceEpoch.toString();
    final fields = {
      'body': body,
      'clientId': clientId,
      if (!_session.direct) 'language': widget.api.locale,
    };
    _send(() async {
      if (order != null) {
        if (!_canShare) return;
        await widget.api
            .postJson('$_path/deposits', {'id': order, 'clientId': clientId});
      } else if (file != null) {
        await widget.api
            .postFile('$_path/attachments', fields, file, filename!);
      } else {
        await widget.api.postJson('$_path/messages', fields);
      }
      if (mounted && order == null && _draft.text.trim() == body) {
        _draft.clear();
      }
    });
  }

  Future<void> _action(String action) async {
    if (_busy) return;
    if (action == 'close' &&
        !await _confirm(
            context, (s) => (s.endChat, s.endDetails, s.confirmEnd))) {
      return;
    }
    if (!mounted || _busy || _session.closed) return;
    setState(() => _busy = true);
    try {
      final updated = SupportSession(await widget.api.postJson(
          '$_path/actions', {'action': action, 'version': _session.version}));
      if (mounted && updated.version >= _session.version) {
        setState(() => _session = updated);
      }
    } catch (_) {
      if (mounted) _notice(context, (s) => s.actionFailed);
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        _poll();
      }
    }
  }

  Future<void> _shareOrder() async {
    if (!_canShare || _busy || _retry != null) return;
    setState(() => _busy = true);
    SupportDeposit? selected;
    try {
      final data = await widget.api.getJson('$_path/deposits');
      final orders = (data['value'] as List)
          .cast<SupportJson>()
          .map(SupportDeposit.new)
          .toList();
      if (!mounted || !_canShare) return;
      final order = await _chooseOrder(context, orders);
      if (mounted &&
          order != null &&
          await _confirm(
              context,
              (s) => (
                    s.shareQuestion,
                    '${order.orderNo}\n${order.amount}\n${s.shareDetails}',
                    s.confirmShare
                  )) &&
          mounted) {
        selected = order;
      }
    } catch (_) {
      if (mounted) _notice(context, (s) => s.ordersFailed);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    if (mounted && selected != null && _canShare) _submit(order: selected.id);
  }

  Future<void> _attach() async {
    final choice = await showModalBottomSheet<String>(
        context: context,
        builder: (ctx) => SafeArea(
                child: ListView(shrinkWrap: true, children: [
              ListTile(
                  leading: const Icon(Icons.attach_file),
                  title: Text(ctx.support.upload),
                  subtitle: Text(ctx.support.fileLimit),
                  onTap: () => Navigator.pop(ctx, 'file')),
              if (_canShare)
                ListTile(
                    leading: const Icon(Icons.account_balance_wallet_outlined),
                    title: Text(ctx.support.deposit),
                    onTap: () => Navigator.pop(ctx, 'order'))
            ])));
    if (!mounted || choice == null) return;
    if (choice == 'order') return _shareOrder();
    try {
      final file = (await FilePicker.platform.pickFiles())?.files.single;
      if (!mounted || file == null) return;
      if (file.size == 0 || file.size > 5 * 1024 * 1024) {
        _notice(context, (s) => s.fileSize);
        return;
      }
      if (!await _confirm(
              context, (s) => (s.sendFile, file.name, s.confirmSend)) ||
          !mounted) {
        return;
      }
      final bytes = file.bytes ?? await File(file.path!).readAsBytes();
      if (mounted) _submit(file: bytes, filename: file.name);
    } catch (_) {
      if (mounted) _notice(context, (s) => s.readFailed);
    }
  }

  bool get _compact =>
      MediaQuery.sizeOf(context).height -
          MediaQuery.viewInsetsOf(context).bottom -
          MediaQuery.paddingOf(context).top <
      190;

  @override
  Widget build(BuildContext context) => Scaffold(
      backgroundColor: context.panel,
      appBar: _compact
          ? null
          : AppBar(
              backgroundColor: context.panel,
              toolbarHeight: 64,
              leading: IconButton(
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(Icons.chevron_left, size: 19),
                  tooltip: context.support.back),
              centerTitle: false,
              titleSpacing: 0,
              title: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: _bold),
                    const SizedBox(height: 3),
                    Text(
                        !_session.closed && _snoozedUntil > 0
                            ? context.support.snoozed
                            : context.support.status(_session.state),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 12, color: context.muted))
                  ]),
              actions: [
                  if (_session.state == 'AI')
                    TextButton(
                        onPressed: _busy ? null : () => _action('handoff'),
                        child: Text(context.support.handoff)),
                  if (!_session.closed || DisplayScope.of(context) != null)
                    PopupMenuButton<String>(
                        tooltip: context.support.actions,
                        onSelected: (action) {
                          if (action == 'display') {
                            DisplayScope.showSettings(context);
                          } else {
                            _action(action);
                          }
                        },
                        itemBuilder: (_) => [
                              if (DisplayScope.of(context) != null)
                                PopupMenuItem(
                                    value: 'display',
                                    child: Text(context.support.display)),
                              if (!_session.closed)
                                PopupMenuItem(
                                    value: 'close',
                                    child: Text(context.support.closeChat))
                            ])
                ]),
      body: SafeArea(
          child: Column(children: [
        const Divider(height: 1),
        if (_failed)
          TextButton(onPressed: _poll, child: Text(context.support.syncFailed)),
        Expanded(
            child: _messages.isEmpty
                ? Center(
                    child: Text(
                        _session.closed
                            ? context.support.ended
                            : context.support.prompt,
                        style: TextStyle(color: context.muted)))
                : ListView.builder(
                    reverse: true,
                    controller: _scroll,
                    padding: const EdgeInsets.all(12),
                    itemCount: _messages.length,
                    itemBuilder: (ctx, index) {
                      final i = _messages.length - index - 1;
                      final msg = _messages[i];
                      return Column(children: [
                        if (i == 0 ||
                            !DateUtils.isSameDay(
                                msg.time, _messages[i - 1].time))
                          Padding(
                              padding: const EdgeInsets.only(bottom: 16),
                              child: Text(
                                  DateUtils.isSameDay(msg.time, DateTime.now())
                                      ? context.support.today
                                      : MaterialLocalizations.of(context)
                                          .formatCompactDate(msg.time),
                                  style: TextStyle(
                                      color: context.muted, fontSize: 12))),
                        _Bubble(
                            message: msg,
                            brand: widget.brand,
                            agent: msg.authorName.isNotEmpty
                                ? msg.authorName
                                : msg.author.isNotEmpty &&
                                        msg.author == _session.agent
                                    ? _agent
                                    : '',
                            showDeposit: _customer,
                            mine: msg.kind == 'USER' || msg.kind == 'DEPOSIT',
                            read: msg.seq <= _otherRead,
                            api: widget.api,
                            path: _path)
                      ]);
                    })),
        const Divider(height: 1),
        if (_session.closed)
          Flexible(
              fit: FlexFit.loose,
              child: SingleChildScrollView(
                  child: _Rating(
                      key: ValueKey(_session.version),
                      version: _session.version,
                      api: widget.api,
                      path: _path,
                      csat: widget.csat)))
        else ...[
          if (_retry != null)
            Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(context.support.sendFailed),
                  TextButton(
                      onPressed: () => _send(_retry!),
                      child: Text(context.support.retry)),
                  TextButton(
                      onPressed: () => setState(() => _retry = null),
                      child: Text(context.support.cancel))
                ]),
          if (!_compact && _promptForDeposit && _retry == null)
            TextButton.icon(
                onPressed: _busy ? null : _shareOrder,
                icon:
                    const Icon(Icons.account_balance_wallet_outlined, size: 18),
                label: Text(context.support.pickDeposit)),
          _composer()
        ]
      ])));

  Future<void> _pickEmoji() async {
    final draft = _draft.value;
    final range = draft.selection.isValid
        ? draft.selection
        : TextRange.collapsed(draft.text.length);
    FocusScope.of(context).unfocus();
    final glyph = await showModalBottomSheet<String>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => _EmojiPicker(preferences: _emoji));
    if (!mounted ||
        glyph == null ||
        _session.closed ||
        _draft.text != draft.text) {
      return;
    }
    final text = draft.text.replaceRange(range.start, range.end, glyph);
    if (text.length > _messageLimit) {
      _notice(context, (s) => s.tooLongEmoji);
      return;
    }
    _draft.value = TextEditingValue(
        text: text,
        selection: TextSelection.collapsed(offset: range.start + glyph.length));
    _emoji.remember(glyph);
  }

  Widget _composer() {
    final disabled = _busy || _retry != null;
    return Padding(
        padding: const EdgeInsets.fromLTRB(4, 10, 10, 10),
        child: Row(children: [
          IconButton(
              onPressed: disabled ? null : _attach,
              tooltip: context.support.attachment,
              icon: const Icon(Icons.attach_file, size: 19),
              visualDensity: VisualDensity.compact),
          Expanded(
              child: TextField(
                  controller: _draft,
                  enabled: !disabled,
                  maxLength: _messageLimit,
                  minLines: 1,
                  maxLines: _compact ? 1 : 4,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => _submit(),
                  style: const TextStyle(fontSize: 13),
                  decoration: InputDecoration(
                      filled: true,
                      fillColor: context.strip,
                      border: OutlineInputBorder(
                          borderSide: BorderSide.none,
                          borderRadius: BorderRadius.circular(8)),
                      hintText: context.support.draft,
                      counterText: '',
                      isDense: true,
                      contentPadding: const EdgeInsets.all(11)))),
          IconButton(
              tooltip: context.support.emoji,
              onPressed: disabled ? null : _pickEmoji,
              icon: const Icon(Icons.sentiment_satisfied_alt, size: 19),
              visualDensity: VisualDensity.compact),
          ValueListenableBuilder(
              valueListenable: _draft,
              builder: (_, value, __) => IconButton.filled(
                  tooltip: context.support.send,
                  onPressed:
                      disabled || value.text.trim().isEmpty ? null : _submit,
                  style: IconButton.styleFrom(
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(7))),
                  icon: const Icon(Icons.arrow_upward, size: 18)))
        ]));
  }
}
