package org.trade.market.parity;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.MybatisSqlSessionFactoryBuilder;
import org.apache.ibatis.mapping.Environment;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.mybatis.spring.SqlSessionTemplate;
import org.mybatis.spring.transaction.SpringManagedTransactionFactory;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.redis.lock.RedisLockClient;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.trade.market.history.Mt5HistoryProperties;
import org.trade.market.history.Mt5HistorySource;
import org.trade.market.mapper.KlineHistoryMapper;
import org.trade.market.mapper.SymbolKlineMapper;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncSymbolRow;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncTaskConfig;
import org.trade.market.parity.mapper.QuoteSyncLogMapper;
import org.trade.market.parity.mapper.QuoteSyncTaskMapper;
import org.trade.market.parity.service.SyncHistoryParityService;
import org.trade.market.service.impl.KlineWriter;
import org.trade.market.vo.SaveKlineVO;
import org.trade.market.vo.SymbolKlineSearchVO;

import java.math.BigDecimal;
import java.util.ArrayDeque;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class QuoteSyncAcceptanceTest {
	private final ArrayDeque<Runnable> queue = new ArrayDeque<>();
	private final Mt5HistorySource source = mock(Mt5HistorySource.class);
	private final QuoteSyncTaskConfig request = new QuoteSyncTaskConfig();
	private SyncHistoryParityService service;
	private SymbolKlineMapper bars;
	private KlineWriter writer;
	private MockedStatic<AuthUtil> auth;
	private JdbcTemplate jdbc;

	@BeforeEach
	void setup() throws Exception {
		var db = new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
		jdbc = new JdbcTemplate(db);
		jdbc.execute("""
			CREATE TABLE trade_quote_sync_task(id BIGINT PRIMARY KEY, tenant_id VARCHAR, config_id VARCHAR,
			start_time TIMESTAMP, end_time TIMESTAMP, status VARCHAR, server VARCHAR, account VARCHAR,
			data_type VARCHAR, mode VARCHAR, from_time VARCHAR, to_time VARCHAR, only_quote_session INT,
			symbol_summary VARCHAR, symbols_json VARCHAR, total_symbols INT, success_symbols INT, failed_symbols INT,
			progress_percent INT, operator VARCHAR, error_summary VARCHAR, create_user BIGINT, update_user BIGINT,
			create_time TIMESTAMP, update_time TIMESTAMP, is_deleted INT)
			""");
		jdbc.execute("""
			CREATE TABLE trade_quote_sync_log(id BIGINT PRIMARY KEY, tenant_id VARCHAR, task_id VARCHAR,
			log_time TIMESTAMP, level VARCHAR, tag VARCHAR, message VARCHAR, is_anomaly INT, create_user BIGINT,
			update_user BIGINT, create_time TIMESTAMP, update_time TIMESTAMP, is_deleted INT)
			""");
		jdbc.execute("""
			CREATE TABLE market_symbol_kline(id BIGINT AUTO_INCREMENT PRIMARY KEY, symbol VARCHAR, kline_type VARCHAR,
			kline_time BIGINT, `open` DECIMAL(24,8), high DECIMAL(24,8), low DECIMAL(24,8), `close` DECIMAL(24,8),
			first_tick_ms BIGINT,last_tick_ms BIGINT,local_derived TINYINT DEFAULT 0, history_source_identity VARCHAR,
			history_covered_until BIGINT, UNIQUE(symbol,kline_type,kline_time))
			""");
		jdbc.execute("CREATE TABLE market_kline_write_lock(symbol VARCHAR PRIMARY KEY)");
		jdbc.execute("""
			CREATE TABLE market_kline_history_progress(symbol VARCHAR PRIMARY KEY, source_identity VARCHAR,
			calendar_zone VARCHAR, start_time BIGINT, anchor BIGINT, backward_cursor BIGINT, forward_cursor BIGINT)
			""");
		var config = new MybatisConfiguration(new Environment("test", new SpringManagedTransactionFactory(), db));
		config.addMapper(QuoteSyncTaskMapper.class);
		config.addMapper(QuoteSyncLogMapper.class);
		config.addMapper(SymbolKlineMapper.class);
		config.addMapper(KlineHistoryMapper.class);
		var session = new SqlSessionTemplate(new MybatisSqlSessionFactoryBuilder().build(config));
		auth = mockStatic(AuthUtil.class);
		auth.when(AuthUtil::getTenantId).thenReturn("platform");
		auth.when(AuthUtil::getUserId).thenReturn(42L);
		auth.when(AuthUtil::isAdministrator).thenReturn(true);
		var manager = new DataSourceTransactionManager(db);
		var locks = mock(RedisLockClient.class);
		when(locks.tryLock(anyString(), any(), anyLong(), anyLong(), any())).thenReturn(true);
		var properties = new Mt5HistoryProperties();
		var route = new Mt5HistoryProperties.Route();
		route.setSymbol("TEST");
		route.setSourceSymbol("TEST.m");
		route.setQuoteSourceCode("feed");
		route.setTimestampZone("UTC");
		route.setCalendarZone("UTC");
		route.setFrom("1970-01-01T00:00:00Z");
		properties.setEnabled(true);
		properties.setRoutes(List.of(route));
		properties.setWindowMinutes(1);
		when(source.identity(route)).thenReturn("verified");
		when(source.fetch(eq(route), anyLong(), anyLong(), anyInt())).thenAnswer(call -> {
			long from = call.getArgument(1);
			return new Mt5HistorySource.Result(from, from + 60000, "verified", List.of(bar(from, 21)));
		});
		bars = session.getMapper(SymbolKlineMapper.class);
		writer = new KlineWriter(bars, mock(BladeRedis.class, RETURNS_DEEP_STUBS), manager, locks);
		writer.configureHistory(properties, session.getMapper(KlineHistoryMapper.class));
		service = new SyncHistoryParityService(session.getMapper(QuoteSyncTaskMapper.class),
			session.getMapper(QuoteSyncLogMapper.class), properties, source, writer, locks, manager, queue::add, "platform");
		var symbol = new QuoteSyncSymbolRow();
		symbol.setSourcePattern("TEST.m");
		symbol.setTargetTransform("TEST");
		request.setSourceCode("feed");
		request.setMode("MERGE");
		request.setDataType("M1");
		request.setFromTime("1970-01-01 00:00:00");
		request.setToTime("1970-01-01 00:02:00");
		request.setSymbols(List.of(symbol));
	}

	private static SaveKlineVO bar(long time, int price) {
		var value = BigDecimal.valueOf(price);
		return new SaveKlineVO(time, value, value, value, value);
	}

	@AfterEach
	void close() {
		if (auth != null) auth.close();
		jdbc.execute("SHUTDOWN");
	}

	@Test
	void mergePreservesValidMinutesReplaceCorrectsParentsAndNoCursorMoves() {
		jdbc.update("INSERT INTO market_kline_history_progress VALUES('TEST','verified','UTC',0,0,0,300000)");
		jdbc.update("""
			INSERT INTO market_symbol_kline(symbol,kline_type,kline_time,`open`,high,low,`close`,history_source_identity)
			VALUES('TEST','1min',0,10,10,10,10,'verified'), ('TEST','1min',120000,13,13,13,13,'verified')
			""");
		assertEquals(1, service.routes().size());
		var task = service.startTask(request);
		assertEquals("WAITING", task.getStatus());
		assertThrows(ServiceException.class, () -> service.startTask(request));
		queue.remove().run();
		var result = service.list(null).getRecords().get(0);
		assertEquals("SUCCESS", result.getStatus(), () -> service.logs(task.getId(), false).toString());
		assertEquals(100, result.getProgressPercent());
		assertEquals(1, result.getSuccessSymbols());
		assertTrue(service.logs(task.getId(), false).stream().anyMatch(row -> row.getMessage().contains("保留 1")));
		assertEquals(10, bars.latestBar("TEST", "5min").getOpen().intValueExact());
		request.setMode("REPLACE");
		service.startTask(request);
		queue.remove().run();
		assertEquals(21, bars.latestBar("TEST", "5min").getOpen().intValueExact());
		assertEquals(13, bars.latestBar("TEST", "5min").getClose().intValueExact());
		assertEquals(300000L, jdbc.queryForObject("SELECT forward_cursor FROM market_kline_history_progress", Long.class));
		assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM market_symbol_kline WHERE kline_type='1min'", Integer.class));
	}

	@Test
	void isolatedVerifiedMinuteIsReadableWhileUnconfirmedLocalMinuteRemainsHidden() {
		request.setToTime("1970-01-01 00:01:00");
		service.startTask(request);
		queue.remove().run();
		writer.write("TEST", List.of(bar(0, 99), bar(60000, 99)), false);
		var query = new SymbolKlineSearchVO();
		query.setSymbol("TEST");
		query.setKlineType("1min");
		query.setBrokerConfirmed(true);
		query.setSize(10);
		var rows = bars.symbolKlineHistory(query);
		assertEquals(1, rows.size());
		assertTrue(rows.get(0).startsWith("0,") && rows.get(0).endsWith(",60000"));
		assertEquals(21, jdbc.queryForObject(
			"SELECT `close` FROM market_symbol_kline WHERE kline_type='1min' AND kline_time=0", Integer.class));
	}

	@Test
	void stopDuringReadRollsBackSecondWindowAndNeverRestarts() throws Exception {
		var task = service.startTask(request);
		when(source.fetch(any(), eq(60000L), anyLong(), anyInt())).thenAnswer(call -> {
			assertEquals(50, service.list(null).getRecords().get(0).getProgressPercent());
			service.stopTask(task.getId());
			return new Mt5HistorySource.Result(60000, 120000, "verified", List.of(bar(60000, 30)));
		});
		queue.remove().run();
		assertThrows(ServiceException.class, () -> service.stopTask(task.getId()));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM market_symbol_kline WHERE kline_type='1min'", Integer.class));
		assertEquals("STOP", service.logs(task.getId(), true).get(0).getTag());
	}

	@Test
	void emptyReplyCannotReportSuccessOrDeletePriorMinutes() throws Exception {
		writer.write("TEST", List.of(bar(0, 13)), false);
		request.setMode("REPLACE");
		when(source.fetch(any(), anyLong(), anyLong(), anyInt())).thenAnswer(call ->
			new Mt5HistorySource.Result(call.getArgument(1), call.getArgument(2), "verified", List.of()));
		service.startTask(request);
		queue.remove().run();
		assertEquals("FAILED", service.list(null).getRecords().get(0).getStatus());
		assertEquals(13, bars.latestBar("TEST", "1min").getOpen().intValueExact());
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM market_kline_history_progress", Integer.class));
	}

	@Test
	void failedWindowLogRollsBackPriceAndCoverage() {
		jdbc.execute("ALTER TABLE trade_quote_sync_log ADD CONSTRAINT reject_window CHECK(tag <> 'M1')");
		var task = service.startTask(request);
		queue.remove().run();
		assertEquals("FAILED", service.list(null).getRecords().get(0).getStatus());
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM market_symbol_kline", Integer.class));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM market_kline_history_progress", Integer.class));
		assertTrue(service.logs(task.getId(), true).stream().anyMatch(row -> row.getTag().equals("SYMBOL")));
	}

	@Test
	void rejectsCrossTenantUntrustedMappingsAndTicksAndSanitizesSourceFailure() throws Exception {
		auth.when(AuthUtil::getTenantId).thenReturn("other");
		assertThrows(ServiceException.class, () -> service.startTask(request));
		auth.when(AuthUtil::getTenantId).thenReturn("platform");
		auth.when(AuthUtil::isAdministrator).thenReturn(false);
		assertThrows(ServiceException.class, () -> service.startTask(request));
		auth.when(AuthUtil::isAdministrator).thenReturn(true);
		request.setSourceCode("other");
		assertThrows(ServiceException.class, () -> service.startTask(request));
		request.setSourceCode("feed");
		request.setDataType("TICKS");
		assertThrows(ServiceException.class, () -> service.startTask(request));
		request.setDataType("M1");
		when(source.fetch(any(), anyLong(), anyLong(), anyInt())).thenThrow(new IllegalArgumentException("untrusted upstream detail"));
		var task = service.startTask(request);
		queue.remove().run();
		assertEquals("FAILED", service.list(null).getRecords().get(0).getStatus());
		assertFalse(service.logs(task.getId(), false).toString().contains("untrusted"));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM market_symbol_kline", Integer.class));
		auth.when(AuthUtil::getTenantId).thenReturn("other");
		assertTrue(service.logs(task.getId(), false).isEmpty());
		assertTrue(service.list(null).getRecords().isEmpty());
	}
}
