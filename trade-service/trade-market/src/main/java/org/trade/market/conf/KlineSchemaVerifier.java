package org.trade.market.conf;

import jakarta.annotation.PostConstruct;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Component;

/** K线结构是实时写入的前置条件，与外部历史采集开关无关。 */
@Component
public class KlineSchemaVerifier {
    private final JdbcTemplate jdbc;

    public KlineSchemaVerifier(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @PostConstruct
    public void verify() {
        try {
            jdbc.execute("SELECT symbol,source_identity,calendar_zone,start_time,anchor,backward_cursor,forward_cursor FROM market_kline_history_progress WHERE 1=0");
            jdbc.execute("SELECT history_source_identity,history_covered_until,first_tick_ms,last_tick_ms,local_derived FROM market_symbol_kline WHERE 1=0");
            jdbc.execute("SELECT symbol FROM market_kline_write_lock WHERE 1=0");
            jdbc.execute("SELECT symbol,file_hour,file_size,modified_time,closed_until,checked_at FROM market_kline_archive_receipt WHERE 1=0");
            jdbc.execute("SELECT symbol,backward_cursor,forward_cursor,next_recheck FROM market_kline_rebuild_progress WHERE 1=0");
            var migratedSymbols = new java.util.HashSet<>(jdbc.queryForList(
                "SELECT symbol FROM market_kline_history_progress", String.class));
            for (String symbol : jdbc.queryForList("SELECT DISTINCT symbol FROM market_symbol_kline", String.class)) {
                if (symbol == null || migratedSymbols.contains(symbol)) {
                    continue;
                }
                var oldBuckets = jdbc.queryForList(
                    "SELECT 1 FROM market_symbol_kline WHERE symbol = ? AND kline_type IN ('1week','1mon') AND MOD(kline_time,86400000)=0 LIMIT 1",
                    Integer.class, symbol);
                if (!oldBuckets.isEmpty()) {
                    throw new IllegalStateException("KLINE_CALENDAR_MIGRATION_REQUIRED: legacy UTC week/month buckets found; check the trading calendar before starting trade-market");
                }
            }
        } catch (DataAccessException failure) {
            throw new IllegalStateException("KLINE_SCHEMA_NOT_READY: verify the database against deploy/database/baseline before starting trade-market", failure);
        }
    }
}
