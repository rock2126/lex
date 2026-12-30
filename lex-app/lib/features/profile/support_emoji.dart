part of 'support_page.dart';

enum _EmojiCategory {
  faces(Icons.sentiment_satisfied_alt),
  people(Icons.waving_hand_outlined),
  nature(Icons.pets_outlined),
  food(Icons.local_cafe_outlined),
  travel(Icons.directions_car_outlined),
  activities(Icons.sports_soccer_outlined),
  objects(Icons.lightbulb_outline),
  symbols(Icons.favorite_border),
  flags(Icons.outlined_flag),
  recent(Icons.history),
  common(Icons.star_border);

  const _EmojiCategory(this.icon);
  String label(SupportStrings s) => switch (this) {
        _EmojiCategory.faces => s.faces,
        _EmojiCategory.people => s.people,
        _EmojiCategory.nature => s.nature,
        _EmojiCategory.food => s.food,
        _EmojiCategory.travel => s.travel,
        _EmojiCategory.activities => s.activities,
        _EmojiCategory.objects => s.objects,
        _EmojiCategory.symbols => s.symbols,
        _EmojiCategory.flags => s.flags,
        _EmojiCategory.recent => s.recent,
        _EmojiCategory.common => s.common,
      };
  final IconData icon;
}

class _Emoji {
  _Emoji(List<dynamic> row)
      : category = _EmojiCategory.values[row[0]],
        cn = row[2],
        tw = row[6],
        en = row[3],
        ja = row[8][0],
        keywords = [row[1], row[2], row[3], row[4], row[6], row[8][0]]
            .join(' ')
            .toLowerCase(),
        variants = [row[1], ...row[5], ...row[7]];
  final _EmojiCategory category;
  final String cn, tw, en, ja, keywords;
  String label(SupportStrings s) => s.text(cn, tw, en, ja);
  final List<String> variants;

  String glyph(int tone) =>
      variants.length > 1 ? variants[tone] : variants.first;
}

class _Catalog {
  _Catalog(this.entries);
  final List<_Emoji> entries;
  late final byGlyph = {
    for (final entry in entries)
      for (final glyph in entry.variants) glyph: entry
  };

  static Future<_Catalog> load() => rootBundle
          .loadStructuredBinaryData('assets/support/catalog.json', (data) {
        final rows =
            jsonDecode(utf8.decode(Uint8List.sublistView(data))) as List;
        return _Catalog(rows.cast<List<dynamic>>().map(_Emoji.new).toList());
      });
}

class _EmojiPreferences {
  _EmojiPreferences(List<String>? scope)
      : _key = scope == null
            ? null
            : 'support.emoji.v1.${sha256.convert(utf8.encode(jsonEncode(scope)))}';

  final String? _key;
  static const _storage = FlutterSecureStorage();
  late final ready = _load();
  Future<void> _pending = Future.value();
  int tone = 0;
  List<String> recent = [];

  Future<void> _load() async {
    final key = _key;
    if (key == null) return;
    try {
      final raw = await _storage.read(key: key);
      if (raw == null) return;
      final data = jsonDecode(raw);
      if (data case {'tone': final int t, 'recent': final List values}) {
        if (t >= 0 && t <= 5) tone = t;
        recent = values.whereType<String>().take(24).toList();
      }
    } catch (_) {
      return;
    }
  }

  void remember(String glyph) {
    recent = {glyph, ...recent}.take(24).toList();
    save();
  }

  void save() {
    final key = _key;
    if (key == null) return;
    final value = jsonEncode({'tone': tone, 'recent': recent});
    _pending = _pending
        .then((_) => _storage.write(key: key, value: value))
        .catchError((_) {});
  }
}

class _EmojiPicker extends StatefulWidget {
  const _EmojiPicker({required this.preferences});
  final _EmojiPreferences preferences;

  @override
  State<_EmojiPicker> createState() => _EmojiPickerState();
}

class _EmojiPickerState extends State<_EmojiPicker> {
  static const _common =
      '😀 😊 😂 🥰 🤔 😅 😢 🙋 👍 👎 👌 🙏 👏 🎉 ❤️ ✅ 👋 🤝 💪 🙌 🙂 😍 🔥 💯';
  static const _tabs = [
    _EmojiCategory.recent,
    _EmojiCategory.common,
    _EmojiCategory.faces,
    _EmojiCategory.people,
    _EmojiCategory.nature,
    _EmojiCategory.food,
    _EmojiCategory.travel,
    _EmojiCategory.activities,
    _EmojiCategory.objects,
    _EmojiCategory.symbols,
    _EmojiCategory.flags
  ];
  final _search = TextEditingController();
  final _scroll = ScrollController();
  _EmojiPreferences get _prefs => widget.preferences;
  late final _catalog =
      (_Catalog.load(), _prefs.ready).wait.then((pair) => pair.$1);
  _EmojiCategory _category = _EmojiCategory.common;

  @override
  void dispose() {
    _search.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _filter([_EmojiCategory? category]) {
    if (category != null) {
      _search.clear();
      FocusScope.of(context).unfocus();
      _category = category;
    }
    if (_scroll.hasClients) _scroll.jumpTo(0);
    setState(() {});
  }

  Future<void> _chooseTone(_Emoji entry, {bool changeDefault = false}) async {
    FocusScope.of(context).unfocus();
    final selected = await showModalBottomSheet<int>(
        context: context,
        useSafeArea: true,
        builder: (ctx) => SafeArea(
                child: ListView(
                    shrinkWrap: true,
                    padding: const EdgeInsets.all(16),
                    children: [
                  Text(
                      changeDefault
                          ? ctx.support.defaultTone
                          : entry.label(ctx.support),
                      style: _bold),
                  const SizedBox(height: 12),
                  Wrap(alignment: WrapAlignment.center, children: [
                    for (final (index, glyph) in entry.variants.indexed)
                      IconButton(
                          tooltip:
                              changeDefault ? ctx.support.tones[index] : glyph,
                          style: IconButton.styleFrom(
                              backgroundColor:
                                  changeDefault && index == _prefs.tone
                                      ? ctx.palette.primaryContainer
                                      : null),
                          onPressed: () => Navigator.pop(ctx, index),
                          icon:
                              Text(glyph, style: const TextStyle(fontSize: 25)))
                  ])
                ])));
    if (!mounted || selected == null) return;
    if (changeDefault) {
      setState(() => _prefs.tone = selected);
      _prefs.save();
    } else {
      Navigator.pop(context, entry.variants[selected]);
    }
  }

  List<String> _results(_Catalog catalog, String query) {
    if (query.isNotEmpty) {
      if (catalog.byGlyph.containsKey(query)) return [query];
      final words = query.split(RegExp(r'\s+'));
      return [
        for (final e in catalog.entries)
          if (words.every(e.keywords.contains)) e.glyph(_prefs.tone)
      ];
    }
    if (_category == _EmojiCategory.recent) {
      return _prefs.recent.where(catalog.byGlyph.containsKey).toList();
    }
    if (_category == _EmojiCategory.common) {
      final defaults = _common
          .split(' ')
          .map((glyph) => catalog.byGlyph[glyph]!.glyph(_prefs.tone));
      return {..._prefs.recent.where(catalog.byGlyph.containsKey), ...defaults}
          .take(24)
          .toList();
    }
    return [
      for (final entry in catalog.entries)
        if (entry.category == _category) entry.glyph(_prefs.tone)
    ];
  }

  @override
  Widget build(BuildContext context) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
          top: false,
          child: SizedBox(
              height: (MediaQuery.sizeOf(context).height * .54).clamp(320, 420),
              child: FutureBuilder(
                  future: _catalog,
                  builder: (_, snapshot) {
                    if (snapshot.hasError) {
                      return Center(child: Text(context.support.emojiFailed));
                    }
                    final catalog = snapshot.data;
                    if (catalog == null) {
                      return const Center(child: CircularProgressIndicator());
                    }
                    return LayoutBuilder(
                        builder: (_, bounds) =>
                            _panel(catalog, compact: bounds.maxHeight < 190));
                  }))));

  Widget _panel(_Catalog catalog, {required bool compact}) {
    final query = _search.text.trim().toLowerCase();
    final matches = _results(catalog, query);
    final hand = catalog.byGlyph['👋']!;
    return DefaultTabController(
        initialIndex: _tabs.indexOf(_category),
        length: _tabs.length,
        child: Column(children: [
          Padding(
              padding: EdgeInsets.fromLTRB(14, compact ? 4 : 12, 4, 4),
              child: Row(children: [
                Expanded(
                    child: TextField(
                        controller: _search,
                        onChanged: (_) => _filter(),
                        textInputAction: TextInputAction.search,
                        style: const TextStyle(fontSize: 14),
                        decoration: InputDecoration(
                            hintText: context.support.searchEmoji,
                            isDense: true,
                            prefixIcon: const Icon(Icons.search, size: 20),
                            suffixIcon: _search.text.isEmpty
                                ? null
                                : IconButton(
                                    tooltip: context.support.clearSearch,
                                    onPressed: () {
                                      _search.clear();
                                      _filter();
                                    },
                                    icon:
                                        const Icon(Icons.cancel, size: 16))))),
                IconButton(
                    tooltip: context.support.defaultTone,
                    onPressed: () => _chooseTone(hand, changeDefault: true),
                    icon: Text(hand.glyph(_prefs.tone),
                        style: const TextStyle(fontSize: 22))),
                IconButton(
                    tooltip: context.support.closeEmoji,
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close, size: 20))
              ])),
          if (query.isEmpty && !compact)
            TabBar(
                isScrollable: true,
                tabAlignment: TabAlignment.start,
                labelPadding: EdgeInsets.zero,
                onTap: (index) => _filter(_tabs[index]),
                tabs: [
                  for (final tab in _tabs)
                    Tooltip(
                        message: tab.label(context.support),
                        child: SizedBox.square(
                            dimension: 44, child: Icon(tab.icon, size: 21)))
                ]),
          Expanded(
              child: CustomScrollView(
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  controller: _scroll,
                  slivers: [
                if (!compact)
                  SliverToBoxAdapter(
                      child: Padding(
                          padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
                          child: Row(children: [
                            Expanded(
                                child: Text(
                                    query.isEmpty
                                        ? _category.label(context.support)
                                        : '${context.support.results} · ${matches.length}',
                                    style: _bold)),
                            if (matches.any((glyph) =>
                                catalog.byGlyph[glyph]!.variants.length > 1))
                              Flexible(
                                  child: Text(context.support.toneHint,
                                      textAlign: TextAlign.end,
                                      style: TextStyle(
                                          color: context.muted, fontSize: 12)))
                          ]))),
                if (matches.isEmpty)
                  SliverFillRemaining(
                      hasScrollBody: false,
                      child: Center(
                          child: Text(
                              query.isEmpty
                                  ? context.support.noRecent
                                  : context.support.noEmoji,
                              style: TextStyle(color: context.muted))))
                else
                  SliverPadding(
                      padding: const EdgeInsets.fromLTRB(10, 0, 10, 16),
                      sliver: SliverGrid.builder(
                          gridDelegate:
                              const SliverGridDelegateWithMaxCrossAxisExtent(
                                  maxCrossAxisExtent: 60, mainAxisExtent: 48),
                          itemCount: matches.length,
                          itemBuilder: (_, index) {
                            final glyph = matches[index];
                            final entry = catalog.byGlyph[glyph]!;
                            final hasTones = entry.variants.length > 1;
                            return InkWell(
                                onTap: () => Navigator.pop(context, glyph),
                                onLongPress:
                                    hasTones ? () => _chooseTone(entry) : null,
                                borderRadius: BorderRadius.circular(10),
                                child: Stack(
                                    alignment: Alignment.center,
                                    children: [
                                      Text(glyph,
                                          semanticsLabel:
                                              entry.label(context.support),
                                          textScaler: TextScaler.noScaling,
                                          style: const TextStyle(
                                              fontSize: 26, height: 1)),
                                      if (hasTones)
                                        Positioned(
                                            bottom: 3,
                                            right: 3,
                                            child: Icon(Icons.arrow_drop_down,
                                                size: 12, color: context.muted))
                                    ]));
                          }))
              ]))
        ]));
  }
}
