import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';

const periods = {
  '1': '1min',
  '5': '5min',
  '15': '15min',
  '30': '30min',
  '60': '60min',
  '240': '4hour',
  '1D': '1day',
  '1W': '1week',
  '1M': '1mon',
};

class ChartHistory {
  const ChartHistory(this.api, this.symbol);
  final LexApiClient api;
  final String symbol;

  Future<Map<String, dynamic>> load(Map params) async {
    final end = params['klineTime'];
    final type = params['klineType'];
    if (!periods.containsValue(type) ||
        end is! int ||
        end <= 0 ||
        end > 8640000000000000) {
      throw FormatException(api.strings.invalidChartRequest);
    }
    final data = await api
        .getJson('/api/trade-market/marketApi/kline/symbol/klineList', query: {
      'symbol': symbol,
      'chart': true,
      'first': params['first'] == true,
      'current': 1,
      'size': 200,
      'klineTime': end,
      'klineType': type,
    });
    if (data['bars'] is! List || data['buckets'] is! List) {
      throw FormatException(api.strings.invalidBars);
    }
    return {'bars': data['bars'], 'buckets': data['buckets']};
  }
}
