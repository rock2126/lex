package org.trade.market.history;

import org.trade.market.utils.BrokerZone;

import com.alibaba.fastjson.JSON;
import org.springframework.stereotype.Component;
import org.trade.market.conf.StaticCacheInfo;
import org.trade.market.enums.QuoteSourceType;
import org.trade.market.enums.UsableStatus;
import org.trade.market.mt5.mt5.Bar;
import org.trade.market.mt5.mt5.HistoryDayReader;
import org.trade.market.util.MinuteBars;
import org.trade.market.vo.SaveKlineVO;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** trade-quote-mt5 native day reads adapted to bounded UTC half-open windows. */
@Component
public class Mt5HistorySource {
    private final HistoryDayReader reader = new HistoryDayReader();

    @jakarta.annotation.PreDestroy
    public void close() { reader.close(); }

    public record Result(long from, long to, String sourceIdentity, List<SaveKlineVO> bars) {}

    public String identity(Mt5HistoryProperties.Route route) {
        return identity(route, configuration(route));
    }

    private String identity(Mt5HistoryProperties.Route route, com.alibaba.fastjson.JSONObject conf) {
        try {
            // Credentials stay in the existing quoteSource. Password rotation does not reset history.
            String value = route.identity() + "|" + conf.getString("host") + "|" + conf.getInteger("port") + "|" + conf.getLong("login");
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }

    private com.alibaba.fastjson.JSONObject configuration(Mt5HistoryProperties.Route route) {
        var quoteSource = StaticCacheInfo.quoteSourceConfigMap.get(route.getQuoteSourceCode());
        if (quoteSource == null || quoteSource.getQuoteSourceType() != QuoteSourceType.MT5 || quoteSource.getStatus() != UsableStatus.ENABLE)
            throw new IllegalStateException("MT5_HISTORY_SOURCE_UNAVAILABLE");
        var conf = JSON.parseObject(quoteSource.getConfInfo());
        if (conf == null || conf.getString("host") == null || conf.getInteger("port") == null
                || conf.getLong("login") == null || conf.getString("password") == null)
            throw new IllegalStateException("MT5_HISTORY_SOURCE_CONFIG_INVALID");
        return conf;
    }

    public Result fetch(Mt5HistoryProperties.Route route, long from, long to, int timeoutMillis) throws Exception {
        if (from < 0 || from % 60_000 != 0 || to % 60_000 != 0 || to <= from || to - from > 500 * 60_000L
                || to > System.currentTimeMillis() / 60_000 * 60_000)
            throw new IllegalArgumentException("INVALID_HISTORY_WINDOW");
        var conf = configuration(route);
        String identity = identity(route, conf);
        ZoneId zone = BrokerZone.resolve(route.getTimestampZone());
        LocalDate first = Instant.ofEpochMilli(from).atZone(zone).toLocalDate();
        LocalDate last = Instant.ofEpochMilli(to - 1).atZone(zone).toLocalDate();
        BigDecimal liveRef = StaticCacheInfo.filterLastSymbolBidMap.get(route.getSymbol());
        Double referencePrice = liveRef != null && liveRef.signum() > 0 ? liveRef.doubleValue() : null;
        TreeMap<Long, SaveKlineVO> result = new TreeMap<>();
        for (LocalDate date = first; !date.isAfter(last); date = date.plusDays(1)) {
            List<Bar> bars = readDay(conf.getLongValue("login"), conf.getString("password"), conf.getString("host"),
                conf.getIntValue("port"), route.getSourceSymbol(), date, timeoutMillis, referencePrice);
            for (SaveKlineVO bar : normalize(bars, date, zone, from, to)) {
                long time = bar.getTimestamp();
                if (time >= from && time < to && result.putIfAbsent(time, bar) != null)
                    throw new IllegalArgumentException("DUPLICATE_HISTORY_MINUTE");
            }
        }
        if (!identity.equals(identity(route))) throw new IllegalStateException("HISTORY_SOURCE_CHANGED");
        return new Result(from, to, identity, List.copyOf(result.values()));
    }

    protected List<Bar> readDay(long login, String password, String host, int port, String symbol,
                                LocalDate date, int timeoutMillis) throws Exception {
        return reader.readDay(login, password, host, port, symbol, date, timeoutMillis);
    }

    protected List<Bar> readDay(long login, String password, String host, int port, String symbol,
                                LocalDate date, int timeoutMillis, Double referencePrice) throws Exception {
        return reader.readDay(login, password, host, port, symbol, date, timeoutMillis, referencePrice);
    }

    static List<SaveKlineVO> normalize(List<Bar> bars, LocalDate date, ZoneId zone) {
        return normalize(bars, date, zone, Long.MIN_VALUE, Long.MAX_VALUE);
    }

    private static List<SaveKlineVO> normalize(List<Bar> bars, LocalDate date, ZoneId zone, long from, long to) {
        if (bars == null || bars.size() > 1500) throw new IllegalArgumentException("INVALID_HISTORY_DAY");
        int rollbackIndex = findSingleOverlapRollbackIndex(bars, zone);
        List<SaveKlineVO> result = new ArrayList<>();
        Set<Long> seen = new HashSet<>();
        for (int i = 0; i < bars.size(); i++) {
            Bar bar = bars.get(i);
            if (bar.Time == null || !date.equals(bar.Time.toLocalDate()) || bar.Time.getSecond() != 0 || bar.Time.getNano() != 0)
                throw new IllegalArgumentException("HISTORY_DATE_MISMATCH");
            var offsets = zone.getRules().getValidOffsets(bar.Time);
            ZoneOffset offset;
            if (offsets.size() == 1) {
                offset = offsets.get(0);
            } else if (offsets.size() == 2) {
                if (rollbackIndex >= 0) {
                    offset = i < rollbackIndex ? offsets.get(0) : offsets.get(1);
                } else {
                    // LocalDateTime cannot distinguish repeated DST minutes without a chronological rollback.
                    if (offsets.stream().noneMatch(candidateOffset -> {
                        long candidate = bar.Time.toInstant(candidateOffset).toEpochMilli();
                        return candidate >= from && candidate < to;
                    })) continue;
                    throw new IllegalArgumentException("AMBIGUOUS_HISTORY_TIMESTAMP");
                }
            } else {
                throw new IllegalArgumentException("AMBIGUOUS_HISTORY_TIMESTAMP");
            }
            long time = bar.Time.toInstant(offset).toEpochMilli();
            if (time < from || time >= to) continue;
            if (!seen.add(time)) throw new IllegalArgumentException("DUPLICATE_HISTORY_MINUTE");
            SaveKlineVO value = new SaveKlineVO(time, BigDecimal.valueOf(bar.OpenPrice), BigDecimal.valueOf(bar.HighPrice),
                BigDecimal.valueOf(bar.LowPrice), BigDecimal.valueOf(bar.ClosePrice));
            MinuteBars.validate(value);
            result.add(value);
        }
        return result;
    }

    private static int findSingleOverlapRollbackIndex(List<Bar> bars, ZoneId zone) {
        int rollbackIndex = -1;
        for (int i = 1; i < bars.size(); i++) {
            LocalDateTime prev = bars.get(i - 1).Time;
            LocalDateTime curr = bars.get(i).Time;
            if (prev == null || curr == null) return -1;
            if (!curr.isAfter(prev)) {
                if (rollbackIndex != -1
                        || zone.getRules().getValidOffsets(prev).size() != 2
                        || zone.getRules().getValidOffsets(curr).size() != 2) {
                    return -1;
                }
                rollbackIndex = i;
            }
        }
        return rollbackIndex;
    }
}
