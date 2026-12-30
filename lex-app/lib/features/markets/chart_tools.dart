import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/theme/app_theme.dart';

Map<String, String> periodLabels(DisplayStrings strings) => {
      '1': strings.minute1,
      '5': strings.minute5,
      '15': strings.minute15,
      '30': strings.minute30,
      '60': strings.hour1,
      '240': strings.hour4,
      '1D': strings.day,
      '1W': strings.week,
      '1M': strings.month
    };

class ChartIntervals extends StatelessWidget {
  const ChartIntervals(
      {required this.interval, required this.select, super.key});
  final String interval;
  final ValueChanged<String> select;
  @override
  Widget build(BuildContext context) => SizedBox(
      height: 42,
      child: Row(children: [
        for (final entry in periodLabels(context.displayStrings).entries)
          Expanded(
              flex: entry.value.length == 1 ? 4 : 5,
              child: Semantics(
                  selected: interval == entry.key,
                  button: true,
                  child: InkWell(
                      onTap: () => select(entry.key),
                      child: Container(
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                              border: Border(
                                  bottom: BorderSide(
                                      color: interval == entry.key
                                          ? context.palette.primary
                                          : Colors.transparent,
                                      width: 2))),
                          padding: const EdgeInsets.symmetric(horizontal: 3),
                          child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(entry.value,
                                  style: TextStyle(
                                      fontSize: 14,
                                      fontWeight: interval == entry.key
                                          ? FontWeight.w700
                                          : FontWeight.w500,
                                      color: interval == entry.key
                                          ? context.palette.primary
                                          : context.muted)))))))
      ]));
}

typedef Tool = ({String label, IconData icon, String action, Object? value});
Tool _item(String label, IconData icon, String action, [Object? value]) =>
    (label: label, icon: icon, action: action, value: value);
List<Tool> _main(DisplayStrings strings) => [
      _item(strings.chartStyle, Icons.candlestick_chart_outlined, 'types'),
      _item(strings.indicators, Icons.functions, 'insertIndicator'),
      _item(strings.draw, Icons.gesture_rounded, 'drawing'),
      _item(strings.settings, Icons.settings_outlined, 'chartProperties'),
      _item(strings.more, Icons.more_horiz, 'more')
    ];
List<Tool> _types(DisplayStrings strings) => [
      _item(strings.candles, Icons.candlestick_chart_outlined, 'style', 1),
      _item(strings.hollowCandles, Icons.candlestick_chart, 'style', 9),
      _item(strings.bars, Icons.bar_chart_rounded, 'style', 0),
      _item(strings.lineChart, Icons.show_chart_rounded, 'style', 2),
      _item(strings.areaChart, Icons.area_chart_outlined, 'style', 3),
      _item(strings.highLow, Icons.align_vertical_center, 'style', 12),
    ];
List<Tool> _drawings(DisplayStrings strings) => [
      _item(strings.trendLine, Icons.show_chart_rounded, 'draw', 'trend_line'),
      _item(strings.horizontalLine, Icons.horizontal_rule, 'draw',
          'horizontal_line'),
      _item(
          strings.verticalLine, Icons.height_rounded, 'draw', 'vertical_line'),
      _item(strings.fibRetracement, Icons.stacked_line_chart, 'draw',
          'fib_retracement'),
      _item(strings.parallelChannel, Icons.drag_handle_rounded, 'draw',
          'parallel_channel'),
      _item(strings.ray, Icons.north_east, 'draw', 'ray'),
      _item(strings.rectangle, Icons.crop_square, 'draw', 'rectangle'),
      _item(strings.arrow, Icons.trending_flat, 'draw', 'arrow'),
      _item(strings.drawingText, Icons.title, 'draw', 'text'),
      _item(strings.cursor, Icons.control_camera, 'draw', 'cursor'),
      _item(strings.objectTree, Icons.account_tree_outlined, 'paneObjectTree'),
      _item(strings.drawingToolbar, Icons.view_sidebar_outlined,
          'drawingToolbarAction')
    ];
List<Tool> _more(DisplayStrings strings) => [
      _item(strings.undo, Icons.undo, 'undo'),
      _item(strings.redo, Icons.redo, 'redo'),
      _item(
          strings.resetView, Icons.center_focus_strong_outlined, 'chartReset'),
      _item(strings.objectTree, Icons.account_tree_outlined, 'paneObjectTree'),
      _item(strings.toggleDrawings, Icons.visibility_outlined, 'lineHide'),
      _item(strings.lockDrawings, Icons.lock_outline, 'lineToggleLock'),
      _item(strings.scaleSettings, Icons.straighten, 'scalesProperties'),
      _item(strings.countdown, Icons.timer_outlined, 'showCountdown'),
      _item(strings.saveLayout, Icons.save_outlined, 'save'),
      _item(strings.contractDetails, Icons.description_outlined, 'contract'),
      _item(strings.refreshQuotes, Icons.refresh, 'reload'),
      _item(strings.reloadChart, Icons.sync_rounded, 'restart'),
    ];

class ChartTools extends StatelessWidget {
  const ChartTools(
      {required this.ready,
      required this.style,
      required this.onTool,
      super.key});
  final bool ready;
  final int style;
  final ValueChanged<Tool> onTool;

  Future<void> _select(BuildContext context, Tool item) async {
    final items = switch (item.action) {
      'types' => _types(context.displayStrings),
      'drawing' => _drawings(context.displayStrings),
      'more' => _more(context.displayStrings),
      _ => null
    };
    if (items == null) {
      onTool(item);
      return;
    }
    final picked = await showModalBottomSheet<Tool>(
        context: context,
        showDragHandle: true,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (ctx) => SafeArea(
                child: SingleChildScrollView(
                    child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                  Padding(
                      padding: const EdgeInsets.fromLTRB(18, 0, 18, 14),
                      child: Text(
                          switch (item.action) {
                            'types' => context.displayStrings.chartType,
                            'drawing' => context.displayStrings.drawingTools,
                            _ => context.displayStrings.chartTools
                          },
                          style: const TextStyle(
                              fontSize: 18, fontWeight: FontWeight.w600))),
                  Wrap(children: [
                    for (final option in items)
                      SizedBox(
                          width: MediaQuery.sizeOf(ctx).width / 3,
                          child: Builder(builder: (context) {
                            final selected = option.action == 'style' &&
                                option.value == style;
                            return Semantics(
                                button: true,
                                selected: selected,
                                child: InkWell(
                                    onTap: () => Navigator.pop(ctx, option),
                                    child: Padding(
                                        padding: const EdgeInsets.symmetric(
                                            vertical: 14, horizontal: 4),
                                        child: Column(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              Icon(option.icon,
                                                  color: selected
                                                      ? ctx.palette.primary
                                                      : ctx.ink,
                                                  size: 24),
                                              const SizedBox(height: 6),
                                              Text(option.label,
                                                  textAlign: TextAlign.center,
                                                  style: TextStyle(
                                                      color: selected
                                                          ? ctx.palette.primary
                                                          : ctx.ink,
                                                      fontSize: 13))
                                            ]))));
                          }))
                  ]),
                  const SizedBox(height: 12)
                ]))));
    if (picked != null && context.mounted) onTool(picked);
  }

  @override
  Widget build(BuildContext context) => Container(
      decoration: BoxDecoration(
          color: context.panel,
          border: Border(top: BorderSide(color: context.line))),
      child: Row(children: [
        for (final action in _main(context.displayStrings))
          Expanded(
              child: Semantics(
                  button: true,
                  enabled: ready,
                  child: InkWell(
                      onTap: ready ? () => _select(context, action) : null,
                      child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child:
                              Column(mainAxisSize: MainAxisSize.min, children: [
                            Icon(action.icon,
                                size: 21,
                                color: ready
                                    ? context.ink
                                    : context.muted.withAlpha(140)),
                            const SizedBox(height: 2),
                            Text(action.label,
                                style: TextStyle(
                                    fontSize: 11,
                                    color: ready ? context.ink : context.muted))
                          ])))))
      ]));
}
