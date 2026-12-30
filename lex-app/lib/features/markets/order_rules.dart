import '../../core/l10n/app_messages.dart';

/// Order codes and direction rules mirror TradeValidateServiceImpl. Prices
/// can still be displayed when the contract does not permit new positions.
enum EntryKind {
  market,
  limit,
  stop;

  String title(DisplayStrings strings) => switch (this) {
        market => strings.market,
        limit => strings.limit,
        stop => strings.stopMarket,
      };

  String code(bool buy) => switch (this) {
        EntryKind.market => '10',
        EntryKind.limit => buy ? '40' : '50',
        EntryKind.stop => buy ? '80' : '90',
      };
}

class OrderRules {
  OrderRules._(this.license, this.types, this.level, this.lifetime);
  final String license;
  final Set<String> types;
  final int? level;
  final int lifetime;

  factory OrderRules.from(Map row) {
    final raw = row['symbolConf'];
    final conf = raw is Map ? raw : const {};
    final orderTypes = conf['orderType'];
    final types = (orderTypes is List ? orderTypes : '$orderTypes'.split(','))
        .map((e) => '$e'.trim())
        .toSet();
    final level = int.tryParse('${conf["limitStopLevel"]}');
    final delay = conf['quotationDelay'];
    final seconds = delay == null ? 15 : int.tryParse('$delay') ?? 0;
    return OrderRules._(
        '${conf["tradeLicense"]}',
        types,
        level != null && level >= 0 ? level : null,
        seconds.clamp(0, 15) * 1000);
  }

  bool get stopLoss => types.contains('20');
  bool get takeProfit => types.contains('30');
  String title(DisplayStrings strings) => switch (license) {
        '10' || 'ENABLE' => strings.twoWay,
        '30' || 'ONLY_BUY' => strings.buyOnly,
        '40' || 'ONLY_SELL' => strings.sellOnly,
        '50' || 'ONLY_CLOSE' => strings.closeOnly,
        '20' || 'DISABLED' => strings.disabled,
        _ => strings.permissionUnknown
      };

  bool allows(bool buy, [EntryKind? kind]) {
    if (level == null || lifetime == 0) return false;
    final permitted = switch (license) {
      '10' || 'ENABLE' => true,
      '30' || 'ONLY_BUY' => buy,
      '40' || 'ONLY_SELL' => !buy,
      _ => false,
    };
    return permitted &&
        (kind != null
            ? types.contains(kind.code(buy))
            : EntryKind.values.any((k) => types.contains(k.code(buy))));
  }

  String? restriction(bool buy, DisplayStrings strings, {EntryKind? kind}) {
    if (level == null || lifetime == 0) return strings.specsUnknown;
    if (!allows(buy)) {
      if (license == 'ENABLE' || license == '10') {
        return strings.unsupportedSide;
      }
      return title(strings);
    }
    if (kind != null && !allows(buy, kind)) return strings.unsupportedOrder;
    return null;
  }
}
