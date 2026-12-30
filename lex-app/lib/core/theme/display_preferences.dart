import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

const informationLanguages = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  'en-US': 'English',
  'ja-JP': '日本語'
};

final displayLocales = {
  for (final tag in informationLanguages.keys)
    tag: Locale(tag.split('-').first, tag.split('-').last)
};

/// Device presentation only. Watchlists and the active account are never shared here.
class DisplayPreferences extends ChangeNotifier {
  DisplayPreferences({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();
  final FlutterSecureStorage _storage;
  static const _key = 'display.v1';
  ThemeMode _theme = ThemeMode.system;
  bool _detailed = true;
  String _language = 'zh-CN';
  String get language => _language;
  Locale get locale => displayLocales[_language]!;
  bool _disposed = false;
  int _revision = 0;
  Future<void> _pending = Future.value();
  ThemeMode get theme => _theme;
  bool get detailed => _detailed;

  Future<void> restore() async {
    final revision = _revision;
    try {
      final value = await _storage.read(key: _key);
      if (_disposed || revision != _revision || value == null) return;
      final data = jsonDecode(value);
      if (data is! Map) return;
      _theme =
          ThemeMode.values.where((m) => m.name == data['theme']).firstOrNull ??
              ThemeMode.system;
      _detailed = data['detailed'] != false;
      if (informationLanguages.containsKey(data['language'])) {
        _language = data['language'] as String;
      }
      notifyListeners();
    } catch (_) {
      /* Use system appearance when the OS storage is unavailable. */
    }
  }

  Future<bool> change({ThemeMode? theme, bool? detailed, String? language}) {
    if (language != null && !informationLanguages.containsKey(language)) {
      return Future.value(false);
    }
    _language = language ?? _language;
    _theme = theme ?? _theme;
    _detailed = detailed ?? _detailed;
    _revision++;
    notifyListeners();
    final value = jsonEncode(
        {'theme': _theme.name, 'detailed': _detailed, 'language': _language});
    final request =
        _pending.then((_) => _storage.write(key: _key, value: value));
    _pending = request.catchError((_) {});
    return request.then((_) => true, onError: (_) => false);
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

class DisplayScope extends InheritedNotifier<DisplayPreferences> {
  const DisplayScope(
      {required DisplayPreferences preferences,
      required super.child,
      super.key})
      : super(notifier: preferences);
  static DisplayPreferences? of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<DisplayScope>()?.notifier;
  static Future<void> update(BuildContext context,
      {ThemeMode? theme, bool? detailed, String? language}) async {
    final preferences = of(context);
    if (preferences == null) return;
    final saved = await preferences.change(
        theme: theme, detailed: detailed, language: language);
    if (!saved && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.displayStrings.notSaved)));
    }
  }

  static Future<void> showSettings(BuildContext context) =>
      showModalBottomSheet<void>(
          context: context,
          showDragHandle: true,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (_) => const _DisplaySheet());
}

extension DisplayLabels on BuildContext {
  DisplayStrings get displayStrings =>
      DisplayStrings(DisplayScope.of(this)?.language ?? 'zh-CN');
}

class DisplayStrings {
  const DisplayStrings(this.language);
  final String language;

  String text(String cn, String tw, String en, String ja) => switch (language) {
        'zh-TW' => tw,
        'en-US' => en,
        'ja-JP' => ja,
        _ => cn
      };

  String get display => text('语言与主题', '語言與主題', 'Language and theme', '言語とテーマ');
  String get languageTitle => text('语言', '語言', 'Language', '言語');
  String get theme => text('选择主题', '選擇主題', 'Choose a theme', 'テーマを選択');
  String themeName(ThemeMode mode) => switch (mode) {
        ThemeMode.system => text('跟随系统', '跟隨系統', 'System', 'システム'),
        ThemeMode.light => text('浅色', '淺色', 'Light', 'ライト'),
        ThemeMode.dark => text('深色', '深色', 'Dark', 'ダーク')
      };
  String get done => text('完成', '完成', 'Done', '完了');
  String get detailed => text('详细行情', '詳細行情', 'Detailed quotes', '詳細レート');
  String get detailedHint => text('显示报价时间、点差和高低价', '顯示報價時間、點差和高低價',
      'Show quote time, spread, high and low prices', '配信時刻、スプレッド、高値、安値を表示します');
  String get notSaved => text(
      '本次设置已生效，未能保存到设备',
      '設定已生效，但無法儲存到裝置',
      'Settings applied but could not be saved on this device.',
      '設定を適用しましたが、端末に保存できませんでした。');
  String get retry => text('重试', '重試', 'Retry', '再試行');
  String get connectionError => text(
      '暂时无法连接平台，请检查网络后重试',
      '暫時無法連線至平台，請檢查網路後重試',
      'Could not connect. Check your connection and try again.',
      '接続できません。通信環境をご確認の上、もう一度お試しください。');
  String get pushError => text(
      '无法确认推送解绑，请在联网后重新登录并退出。',
      '無法確認推播解除綁定，請在連線後重新登入並登出。',
      'Could not confirm that notifications were unlinked. Reconnect, sign in and sign out again.',
      'プッシュ通知の解除を確認できません。接続後にもう一度ログインしてからログアウトしてください。');
}

class _DisplaySheet extends StatelessWidget {
  const _DisplaySheet();

  @override
  Widget build(BuildContext context) {
    final preferences = DisplayScope.of(context)!;
    final labels = context.displayStrings;
    final heading = Theme.of(context).textTheme.titleSmall;
    return SafeArea(
        child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
            children: [
          Text(labels.languageTitle, style: heading),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 6, children: [
            for (final entry in informationLanguages.entries)
              ChoiceChip(
                  label: Text(entry.value),
                  selected: preferences.language == entry.key,
                  onSelected: (selected) {
                    if (selected) {
                      DisplayScope.update(context, language: entry.key);
                    }
                  })
          ]),
          const SizedBox(height: 20),
          Text(labels.theme, style: heading),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 6, children: [
            for (final mode in ThemeMode.values)
              ChoiceChip(
                  label: Text(labels.themeName(mode)),
                  selected: preferences.theme == mode,
                  onSelected: (selected) {
                    if (selected) DisplayScope.update(context, theme: mode);
                  })
          ]),
          const SizedBox(height: 20),
          FilledButton(
              onPressed: () => Navigator.pop(context), child: Text(labels.done))
        ]));
  }
}

class AppearanceSettings extends StatelessWidget {
  const AppearanceSettings({super.key});
  @override
  Widget build(BuildContext context) {
    final options = DisplayScope.of(context);
    final labels = context.displayStrings;
    return Column(children: [
      ListTile(
          leading: const Icon(Icons.contrast_outlined),
          title: Text(labels.theme),
          trailing: Text(labels.themeName(options?.theme ?? ThemeMode.system)),
          onTap: () async {
            final mode = await showModalBottomSheet<ThemeMode>(
                context: context,
                showDragHandle: true,
                useSafeArea: true,
                builder: (ctx) => SafeArea(
                        child: ListView(shrinkWrap: true, children: [
                      for (final mode in ThemeMode.values)
                        ListTile(
                            title: Text(ctx.displayStrings.themeName(mode)),
                            leading: Icon(switch (mode) {
                              ThemeMode.system =>
                                Icons.brightness_auto_outlined,
                              ThemeMode.light => Icons.light_mode_outlined,
                              ThemeMode.dark => Icons.dark_mode_outlined
                            }),
                            trailing: mode == options?.theme
                                ? Icon(Icons.check,
                                    color:
                                        Theme.of(context).colorScheme.primary)
                                : null,
                            onTap: () => Navigator.pop(ctx, mode))
                    ])));
            if (context.mounted && mode != null) {
              await DisplayScope.update(context, theme: mode);
            }
          }),
      const Divider(indent: 56),
      SwitchListTile(
          secondary: const Icon(Icons.view_list_outlined),
          title: Text(labels.detailed),
          subtitle: Text(labels.detailedHint),
          value: options?.detailed ?? true,
          onChanged: (value) => DisplayScope.update(context, detailed: value))
    ]);
  }
}
