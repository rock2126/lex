WITH requested AS (
    SELECT CAST(@symbol AS CHAR CHARACTER SET utf8mb4) AS symbol,
           CAST(@kline_type AS CHAR CHARACTER SET utf8mb4) AS kline_type
    WHERE CHAR_LENGTH(TRIM(@symbol)) BETWEEN 1 AND 64
      AND CHAR_LENGTH(TRIM(@kline_type)) BETWEEN 1 AND 32
      AND CAST(@from_ms AS CHAR) REGEXP '^[0-9]{1,15}$'
      AND CAST(@to_ms AS CHAR) REGEXP '^[0-9]{1,15}$'
      AND CAST(@to_ms AS SIGNED) - CAST(@from_ms AS SIGNED) BETWEEN 1 AND 604800000
),
bars AS (
    SELECT k.kline_time, k.`close`, k.history_source_identity
    FROM market_symbol_kline k FORCE INDEX (uk_symbol_type_time)
    WHERE k.symbol = CAST(@symbol AS CHAR CHARACTER SET utf8mb4)
      AND k.kline_type = CAST(@kline_type AS CHAR CHARACTER SET utf8mb4)
      AND k.kline_time >= CAST(@from_ms AS SIGNED)
      AND k.kline_time < CAST(@to_ms AS SIGNED)
      AND EXISTS (SELECT 1 FROM requested)
)
SELECT /*+ MAX_EXECUTION_TIME(30000) */
       r.symbol, r.kline_type,
       l.kline_time AS live_time_ms, l.`close` AS live_close,
       h.kline_time AS history_time_ms, h.`close` AS history_close,
       h.`close` / NULLIF(l.`close`, 0) AS history_to_live_ratio
FROM requested r
LEFT JOIN (
    SELECT kline_time, `close` FROM bars
    WHERE history_source_identity IS NULL
    ORDER BY kline_time DESC LIMIT 1
) l ON TRUE
LEFT JOIN (
    SELECT kline_time, `close` FROM bars
    WHERE history_source_identity IS NOT NULL
    ORDER BY kline_time DESC LIMIT 1
) h ON TRUE;
