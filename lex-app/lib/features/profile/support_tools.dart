part of 'support_page.dart';

Future<bool> _confirm(BuildContext context,
        (String, String, String) Function(SupportStrings) labels) async =>
    await showDialog<bool>(
        context: context,
        builder: (ctx) {
          final (title, body, action) = labels(ctx.support);
          return AlertDialog(
              scrollable: true,
              title: Text(title),
              content: Text(body),
              actions: [
                TextButton(
                    onPressed: () => Navigator.pop(ctx, false),
                    child: Text(ctx.support.cancel)),
                FilledButton(
                    onPressed: () => Navigator.pop(ctx, true),
                    child: Text(action))
              ]);
        }) ??
    false;

Widget _orderTile(BuildContext context, SupportDeposit order,
        {VoidCallback? tap}) =>
    ListTile(
        leading: const CircleAvatar(
            radius: 16,
            backgroundColor: Color(0xff16b59a),
            child: Icon(Icons.account_balance_wallet_outlined,
                color: Colors.white, size: 18)),
        title: Text(order.amount, style: _bold),
        subtitle: Text(
            '${order.orderNo}\n${_timestamp(context, order.createdAt)}\n${context.support.depositStatus(order.status)}'),
        onTap: tap);

Future<SupportDeposit?> _chooseOrder(
        BuildContext context, List<SupportDeposit> orders) =>
    showModalBottomSheet<SupportDeposit>(
        context: context,
        builder: (ctx) => SafeArea(
                child: ListView(shrinkWrap: true, children: [
              Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                      orders.isEmpty
                          ? ctx.support.noOrders
                          : ctx.support.chooseOrder,
                      style: _bold)),
              for (final order in orders)
                _orderTile(ctx, order, tap: () => Navigator.pop(ctx, order))
            ])));

class _Bubble extends StatelessWidget {
  const _Bubble(
      {required this.showDeposit,
      required this.message,
      required this.brand,
      required this.agent,
      required this.mine,
      required this.read,
      required this.api,
      required this.path});
  final bool showDeposit;
  final SupportMessage message;
  final String brand, agent, path;
  final bool mine, read;
  final LexApiClient api;

  Future<void> _openOrder(BuildContext context) async {
    try {
      final order =
          SupportDeposit(await api.getJson('$path/deposits/${message.seq}'));
      if (context.mounted) {
        await showModalBottomSheet<void>(
            context: context,
            builder: (ctx) => SafeArea(
                child: SingleChildScrollView(child: _orderTile(ctx, order))));
      }
    } catch (_) {
      if (context.mounted) _notice(context, (s) => s.orderUnavailable);
    }
  }

  Future<void> _download(BuildContext context) async {
    try {
      final bytes = await api.downloadFile('$path/attachments/${message.seq}');
      if (!context.mounted) return;
      if (message.mediaType.startsWith('image/')) {
        await showDialog<void>(
            context: context,
            builder: (ctx) => Dialog(
                child: InteractiveViewer(
                    child: Image.memory(bytes,
                        errorBuilder: (ctx, __, ___) =>
                            Text(ctx.support.imageUnavailable)))));
      } else {
        await FilePicker.platform
            .saveFile(fileName: message.filename, bytes: bytes);
      }
    } catch (_) {
      if (context.mounted) _notice(context, (s) => s.fileUnavailable);
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = message;
    if (m.kind == 'DEPOSIT' && !showDeposit) return const SizedBox.shrink();
    if (m.kind == 'SYSTEM') {
      return Padding(
          padding: const EdgeInsets.only(bottom: 18),
          child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            const SizedBox(width: 40, child: Divider()),
            Flexible(
                child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    child: Text(context.support.event(m.body),
                        style: TextStyle(color: context.muted, fontSize: 12),
                        textAlign: TextAlign.center))),
            const SizedBox(width: 40, child: Divider())
          ]));
    }
    final ai = m.kind == 'AI';
    final name = mine
        ? context.support.me
        : ai
            ? '$brand ${context.support.assistant}'
            : agent.isEmpty
                ? context.support.brand(brand)
                : agent;
    final color = mine ? context.palette.onPrimary : context.ink;
    const round = Radius.circular(12);
    const tip = Radius.circular(2);
    return Padding(
        padding: const EdgeInsets.only(bottom: 18),
        child: Row(
            textDirection: mine ? TextDirection.rtl : TextDirection.ltr,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (ai)
                Container(
                    width: 31,
                    height: 31,
                    decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(10),
                        gradient: const LinearGradient(
                            colors: [Color(0xff6a48fe), Color(0xffb180ff)])),
                    child: const Icon(Icons.auto_awesome,
                        color: Colors.white, size: 17))
              else
                _portrait(mine ? 0 : 1, 31),
              const SizedBox(width: 7),
              Flexible(
                  child: Padding(
                      padding: EdgeInsets.only(
                          left: mine ? 18 : 0, right: mine ? 0 : 18),
                      child: Column(
                          crossAxisAlignment: mine
                              ? CrossAxisAlignment.end
                              : CrossAxisAlignment.start,
                          children: [
                            Row(mainAxisSize: MainAxisSize.min, children: [
                              Flexible(
                                  child: Text(name,
                                      style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w600,
                                          color: ai
                                              ? (context.dark
                                                  ? const Color(0xffc2aeff)
                                                  : const Color(0xff7041d7))
                                              : context.muted))),
                              const SizedBox(width: 7),
                              Text(_time(context, m.time),
                                  style: TextStyle(
                                      fontSize: 11, color: context.muted)),
                              if (mine) ...[
                                const SizedBox(width: 6),
                                Icon(read ? Icons.done_all : Icons.done,
                                    semanticLabel: read
                                        ? context.support.read
                                        : context.support.sent,
                                    size: 14,
                                    color: context.palette.primary)
                              ]
                            ]),
                            const SizedBox(height: 5),
                            Container(
                                padding: const EdgeInsets.symmetric(
                                    vertical: 10, horizontal: 13),
                                decoration: BoxDecoration(
                                    color: mine
                                        ? context.palette.primary
                                        : ai
                                            ? (context.dark
                                                ? const Color(0xff2a2742)
                                                : const Color(0xfff6f5fc))
                                            : context.strip,
                                    borderRadius: BorderRadius.only(
                                        topLeft: mine ? round : tip,
                                        topRight: mine ? tip : round,
                                        bottomLeft: round,
                                        bottomRight: round)),
                                child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      if (m.kind == 'DEPOSIT')
                                        InkWell(
                                            onTap: () => _openOrder(context),
                                            child: Text(
                                                '${context.support.deposit}  ${m.body}  ›',
                                                style: TextStyle(color: color)))
                                      else if (m.body.isNotEmpty)
                                        Text(m.body,
                                            style: TextStyle(
                                                color: color,
                                                fontSize: 13,
                                                height: 1.65)),
                                      if (m.filename != null)
                                        InkWell(
                                            onTap: () => _download(context),
                                            child: Row(
                                                mainAxisSize: MainAxisSize.min,
                                                children: [
                                                  Icon(Icons.attach_file,
                                                      size: 16, color: color),
                                                  Flexible(
                                                      child: Text(m.filename!,
                                                          style: TextStyle(
                                                              color: color,
                                                              decoration:
                                                                  TextDecoration
                                                                      .underline)))
                                                ]))
                                    ]))
                          ])))
            ]));
  }
}

class _Rating extends StatefulWidget {
  const _Rating(
      {super.key,
      required this.version,
      required this.api,
      required this.path,
      required this.csat});
  final int version;
  final LexApiClient api;
  final String path;
  final bool csat;
  @override
  State<_Rating> createState() => _RatingState();
}

class _RatingState extends State<_Rating> {
  final _note = TextEditingController();
  int? _saved;
  int _score = 0;
  String _solved = 'yes';
  bool _busy = false;
  String get _url => '${widget.path}/rating';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _busy = true);
    try {
      final result = await widget.api.getJson(_url);
      if (mounted) setState(() => _saved = supportNumber(result['score']));
    } catch (_) {
      if (mounted) setState(() => _saved = null);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _save() async {
    if (_score == 0 || _busy) return;
    setState(() => _busy = true);
    try {
      await widget.api.postJson(
          _url,
          {
            'version': widget.version,
            'score': _score,
            'solved': _solved,
            'comment': _note.text.trim()
          },
          requireSuccess: true);
      if (mounted) setState(() => _saved = _score);
    } catch (_) {
      if (mounted) {
        await _load();
        if (mounted && (_saved ?? 0) == 0) {
          _notice(context, (s) => s.ratingFailed);
        }
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
      padding: const EdgeInsets.all(14),
      child: Column(children: [
        if ((_saved ?? 0) > 0)
          Text(context.support.thanks(_saved!), style: _bold)
        else if (_busy)
          const LinearProgressIndicator()
        else if (_saved == null)
          TextButton(
              onPressed: _load, child: Text(context.support.ratingLoadFailed))
        else if (widget.csat) ...[
          Text(context.support.ratingQuestion, style: _bold),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            for (var i = 1; i <= 5; i++)
              Flexible(
                  child: IconButton(
                      tooltip: context.support.stars(i),
                      icon: Icon(i <= _score ? Icons.star : Icons.star_border,
                          color: i <= _score
                              ? const Color(0xffffa928)
                              : context.muted),
                      onPressed: () => setState(() => _score = i)))
          ]),
          if (_score > 0) ...[
            Wrap(spacing: 6, children: [
              for (final pair in {
                'yes': context.support.resolved,
                'no': context.support.unresolved,
                'soon': context.support.followUp
              }.entries)
                ChoiceChip(
                    selected: _solved == pair.key,
                    label: Text(pair.value),
                    showCheckmark: false,
                    onSelected: (_) => setState(() => _solved = pair.key))
            ]),
            TextField(
                controller: _note,
                decoration: InputDecoration(hintText: context.support.comment),
                maxLength: 1000),
            _button(context.support.submitRating, _save)
          ]
        ],
        const SizedBox(height: 8),
        _button(context.support.newChat,
            _busy ? null : () => Navigator.pop(context, true),
            soft: true)
      ]));
}
