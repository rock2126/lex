import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/models/insight_models.dart';
import 'insights_repository.dart';

String _timestamp(BuildContext context, int milliseconds) {
  final date = DateTime.fromMillisecondsSinceEpoch(milliseconds);
  final format = MaterialLocalizations.of(context);
  return '${format.formatShortDate(date)} ${format.formatTimeOfDay(TimeOfDay.fromDateTime(date), alwaysUse24HourFormat: MediaQuery.alwaysUse24HourFormatOf(context))}';
}

class CalendarTab extends StatefulWidget {
  const CalendarTab({required this.repository, super.key});

  final InsightsRepository repository;

  @override
  State<CalendarTab> createState() => _CalendarTabState();
}

class _CalendarTabState extends State<CalendarTab> {
  late Future<List<CalendarEvent>> _future;
  String _keyword = '';
  String _impact = '';

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() =>
      _future = widget.repository.calendar(keyword: _keyword, impacts: _impact);

  @override
  Widget build(BuildContext context) => RefreshIndicator(
        onRefresh: () async => setState(_reload),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            TextField(
              decoration: InputDecoration(
                  labelText: context.displayStrings.searchEvents,
                  prefixIcon: const Icon(Icons.search)),
              onChanged: (value) => setState(() {
                _keyword = value;
                _reload();
              }),
            ),
            const SizedBox(height: 12),
            SegmentedButton<String>(
              segments: [
                ButtonSegment(
                    value: '', label: Text(context.displayStrings.all)),
                ButtonSegment(
                    value: '1', label: Text(context.displayStrings.low)),
                ButtonSegment(
                    value: '2', label: Text(context.displayStrings.medium)),
                ButtonSegment(
                    value: '3', label: Text(context.displayStrings.high)),
              ],
              selected: {_impact},
              onSelectionChanged: (value) => setState(() {
                _impact = value.first;
                _reload();
              }),
            ),
            const SizedBox(height: 16),
            FutureBuilder<List<CalendarEvent>>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (snapshot.hasError) {
                  return _ErrorCard(
                      error: snapshot.error!, retry: () => setState(_reload));
                }
                final events = snapshot.data ?? const <CalendarEvent>[];
                if (events.isEmpty) {
                  return _EmptyCard(text: context.displayStrings.noEvents);
                }
                return Column(
                    children: events
                        .map((event) => _CalendarCard(
                            event: event, repository: widget.repository))
                        .toList());
              },
            ),
          ],
        ),
      );
}

class _CalendarCard extends StatelessWidget {
  const _CalendarCard({required this.event, required this.repository});

  final CalendarEvent event;
  final InsightsRepository repository;

  @override
  Widget build(BuildContext context) => Card(
        margin: const EdgeInsets.only(bottom: 12),
        child: ListTile(
          title: Text(event.name),
          subtitle: Text(
              '${_timestamp(context, event.timestamp)} · ${event.countryName ?? event.countryCode ?? '—'}'),
          trailing: Text('★' * event.impact),
          onTap: () => showModalBottomSheet<void>(
            context: context,
            isScrollControlled: true,
            builder: (_) =>
                _CalendarDetail(event: event, repository: repository),
          ),
        ),
      );
}

class _CalendarDetail extends StatelessWidget {
  const _CalendarDetail({required this.event, required this.repository});

  final CalendarEvent event;
  final InsightsRepository repository;

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
        future: repository.calendarDetail(event),
        builder: (context, snapshot) => Padding(
          padding: const EdgeInsets.all(24),
          child: snapshot.connectionState == ConnectionState.waiting
              ? const Center(child: CircularProgressIndicator())
              : snapshot.hasError
                  ? Text(context.displayStrings.loadFailed(snapshot.error))
                  : ListView(
                      shrinkWrap: true,
                      children: [
                        Text(event.name,
                            style: Theme.of(context).textTheme.titleLarge),
                        const SizedBox(height: 12),
                        Text(
                            '${snapshot.data?['description'] ?? event.description ?? context.displayStrings.noDescription}'),
                        const SizedBox(height: 12),
                        Text(context.displayStrings.historyCount(
                            (snapshot.data?['history'] as List?)?.length ?? 0)),
                      ],
                    ),
        ),
      );
}

class NewsTab extends StatefulWidget {
  const NewsTab({required this.repository, super.key});

  final InsightsRepository repository;

  @override
  State<NewsTab> createState() => _NewsTabState();
}

class _NewsTabState extends State<NewsTab> {
  var _page = 1;
  var _tier = '';
  final _sentiment = '';
  late Future<NewsPage> _future = _load();

  Future<NewsPage> _load() =>
      widget.repository.news(page: _page, tier: _tier, sentiment: _sentiment);
  void _reload() => setState(() => _future = _load());

  @override
  Widget build(BuildContext context) => RefreshIndicator(
        onRefresh: () async => _reload(),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Wrap(spacing: 8, children: [
              ChoiceChip(
                  label: Text(context.displayStrings.all),
                  selected: _tier.isEmpty,
                  onSelected: (_) => setState(() {
                        _tier = '';
                        _page = 1;
                        _future = _load();
                      })),
              for (final tier in {
                'official': context.displayStrings.officialNews,
                'wire': context.displayStrings.wireNews,
                'market': context.displayStrings.marketNews
              }.entries)
                ChoiceChip(
                    label: Text(tier.value),
                    selected: _tier == tier.key,
                    onSelected: (_) => setState(() {
                          _tier = tier.key;
                          _page = 1;
                          _future = _load();
                        })),
            ]),
            const SizedBox(height: 12),
            FutureBuilder<NewsPage>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (snapshot.hasError) {
                  return _ErrorCard(error: snapshot.error!, retry: _reload);
                }
                final page =
                    snapshot.data ?? const NewsPage(items: [], hasMore: false);
                if (page.items.isEmpty) {
                  return _EmptyCard(text: context.displayStrings.noNews);
                }
                return Column(children: [
                  ...page.items.map((item) => Card(
                        margin: const EdgeInsets.only(bottom: 12),
                        child: ListTile(
                          title: Text(item.title),
                          subtitle: Text(
                              '${item.author ?? item.sourceAdapter ?? '—'} · ${_timestamp(context, item.publishedAt)}'),
                          onTap: () => showModalBottomSheet<void>(
                              context: context,
                              isScrollControlled: true,
                              builder: (_) => _NewsDetail(
                                  item: item, repository: widget.repository)),
                        ),
                      )),
                  Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    TextButton(
                        onPressed: _page > 1
                            ? () {
                                setState(() {
                                  _page--;
                                  _future = _load();
                                });
                              }
                            : null,
                        child: Text(context.displayStrings.previousPage)),
                    Text('$_page'),
                    TextButton(
                        onPressed: page.hasMore
                            ? () {
                                setState(() {
                                  _page++;
                                  _future = _load();
                                });
                              }
                            : null,
                        child: Text(context.displayStrings.nextPage)),
                  ]),
                ]);
              },
            ),
          ],
        ),
      );
}

class _NewsDetail extends StatelessWidget {
  const _NewsDetail({required this.item, required this.repository});

  final NewsItem item;
  final InsightsRepository repository;

  @override
  Widget build(BuildContext context) => FutureBuilder<NewsItem>(
        future: repository.newsDetail(item.id),
        builder: (context, snapshot) => Padding(
          padding: const EdgeInsets.all(24),
          child: snapshot.connectionState == ConnectionState.waiting
              ? const Center(child: CircularProgressIndicator())
              : snapshot.hasError
                  ? Text(context.displayStrings.loadFailed(snapshot.error))
                  : ListView(shrinkWrap: true, children: [
                      Text(snapshot.data?.title ?? item.title,
                          style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 16),
                      Text(snapshot.data?.content ??
                          item.content ??
                          item.summary ??
                          context.displayStrings.noContent)
                    ]),
        ),
      );
}

class _EmptyCard extends StatelessWidget {
  const _EmptyCard({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) => Card(
      child: Padding(
          padding: const EdgeInsets.all(24), child: Center(child: Text(text))));
}

class _ErrorCard extends StatelessWidget {
  const _ErrorCard({required this.error, required this.retry});

  final Object error;
  final VoidCallback retry;

  @override
  Widget build(BuildContext context) => Card(
      child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(children: [
            Text('$error'),
            const SizedBox(height: 8),
            FilledButton(
                onPressed: retry, child: Text(context.displayStrings.retry))
          ])));
}
