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
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncLogEntry;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncSymbolRow;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncTaskConfig;
import org.trade.market.parity.mapper.QuoteSyncLogMapper;
import org.trade.market.parity.mapper.QuoteSyncTaskMapper;
import org.trade.market.parity.service.SyncHistoryParityService;
import org.trade.market.service.impl.KlineWriter;
import org.trade.market.vo.SaveKlineVO;
import org.trade.market.vo.SymbolKlineSearchVO;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.SocketTimeoutException;
import java.util.ArrayDeque;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ExecutionException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class QuoteSyncAcceptanceTest {
	private final ArrayDeque<Runnable> queue = new ArrayDeque<>();
	private final RedisLockClient locks = mock(RedisLockClient.class);
	private final Mt5HistorySource source = mock(Mt5HistorySource.class);
	private final QuoteSyncTaskConfig request = new QuoteSyncTaskConfig();
	private final Mt5HistoryProperties properties = new Mt5HistoryProperties();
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
			symbol_summary VARCHAR(512), symbols_json VARCHAR, total_symbols INT, success_symbols INT, failed_symbols INT,
			progress_percent INT, operator VARCHAR, error_summary VARCHAR, create_user BIGINT, update_user BIGINT,
			create_time TIMESTAMP, update_time TIMESTAMP, is_deleted INT)
			""");
		jdbc.execute("""
			CREATE TABLE trade_quote_sync_log(id BIGINT PRIMARY KEY, tenant_id VARCHAR, task_id VARCHAR,
			log_time TIMESTAMP, level VARCHAR, tag VARCHAR, message VARCHAR(1024), is_anomaly INT, create_user BIGINT,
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
		when(locks.tryLock(anyString(), any(), anyLong(), anyLong(), any())).thenReturn(true);
		properties.setEnabled(true);
		properties.setWindowMinutes(1);
		addSymbol("TEST.m", "TEST");
		when(source.fetch(any(), anyLong(), anyLong(), anyInt())).thenAnswer(call -> {
			long from = call.getArgument(1);
			return new Mt5HistorySource.Result(from, from + 60000, "verified", List.of(bar(from, 21)));
		});
		bars = session.getMapper(SymbolKlineMapper.class);
		writer = new KlineWriter(bars, mock(BladeRedis.class, RETURNS_DEEP_STUBS), manager, locks);
		writer.configureHistory(properties, session.getMapper(KlineHistoryMapper.class));
		service = new SyncHistoryParityService(session.getMapper(QuoteSyncTaskMapper.class),
			session.getMapper(QuoteSyncLogMapper.class), properties, source, writer, locks, manager, queue::add, "platform");
		request.setSourceCode("feed");
		request.setMode("REPLACE");
		request.setDataType("M1");
		request.setFromTime("1970-01-01 00:00:00");
		request.setToTime("1970-01-01 00:02:00");
	}

	private Mt5HistoryProperties.Route addSymbol(String sourceSymbol, String target) {
		var route = new Mt5HistoryProperties.Route();
		route.setSymbol(target);
		route.setSourceSymbol(sourceSymbol);
		route.setQuoteSourceCode("feed");
		route.setTimestampZone("UTC");
		route.setCalendarZone("UTC");
		route.setFrom("1970-01-01T00:00:00Z");
		properties.getRoutes().add(route);
		when(source.identity(route)).thenReturn("verified");
		var symbol = new QuoteSyncSymbolRow();
		symbol.setSourcePattern(sourceSymbol);
		symbol.setTargetTransform(target);
		request.getSymbols().add(symbol);
		return route;
	}

	private static SaveKlineVO bar(long time, int price) {
		var value = BigDecimal.valueOf(price);
		return new SaveKlineVO(time, value, value, value, value);
	}

	private static String message(List<QuoteSyncLogEntry> rows, String tag) {
		return rows.stream().filter(row -> tag.equals(row.getTag())).findFirst().orElseThrow().getMessage();
	}

	@AfterEach
	void close() {
		if (auth != null) auth.close();
		jdbc.execute("SHUTDOWN");
	}

	@Test
	void replaceOverwritesExistingFillsMissingAndRebuildsParentsWithoutMovingCursor() {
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
		var rows = service.logs(task.getId(), false);
		assertEquals(List.of("END", "SYMBOL_DONE", "M1", "M1", "SOURCE_READY", "SYMBOL_START", "START"),
			rows.stream().map(QuoteSyncLogEntry::getTag).toList());
		String start = message(rows, "START");
		assertTrue(start.contains(task.getId()) && start.contains("操作员 42") && start.contains("行情源 feed"));
		assertTrue(start.contains("替换模式") && start.contains("M1") && start.contains("时段过滤关闭"));
		assertTrue(start.contains("UTC [1970-01-01 00:00:00, 1970-01-01 00:02:00)") && start.contains("TEST"));
		assertTrue(message(rows, "SYMBOL_START").contains("TEST.m → TEST"));
		assertTrue(message(rows, "SOURCE_READY").contains("feed"));
		assertTrue(rows.get(3).getMessage().contains("返回 1，写入 1，进度 50%，累计写入 1"));
		assertTrue(rows.get(2).getMessage().contains("TEST.m → TEST"));
		assertTrue(rows.get(2).getMessage().contains("UTC [1970-01-01 00:01:00, 1970-01-01 00:02:00)"));
		assertTrue(rows.get(2).getMessage().contains("返回 1，写入 1，进度 99%，累计写入 2"));
		assertTrue(message(rows, "SYMBOL_DONE").contains("拉取 2，写入 2"));
		assertTrue(message(rows, "END").contains("拉取 2，写入 2"));
		assertEquals(List.of(21, 21, 13), jdbc.queryForList(
			"SELECT `close` FROM market_symbol_kline WHERE kline_type='1min' ORDER BY kline_time", Integer.class));
		assertEquals(21, bars.latestBar("TEST", "5min").getOpen().intValueExact());
		assertEquals(13, bars.latestBar("TEST", "5min").getClose().intValueExact());
		assertEquals(300000L, jdbc.queryForObject("SELECT forward_cursor FROM market_kline_history_progress", Long.class));
	}

	@Test
	void onlyNewTasksUseReplaceAndExplicitMergeIsRejected() {
		request.setMode("MERGE");
		assertThrows(ServiceException.class, () -> service.startTask(request));
		request.setMode(null);
		var task = service.startTask(request);
		assertEquals("REPLACE", task.getMode());
		queue.remove().run();
		assertEquals("REPLACE", service.list(null).getRecords().get(0).getMode());
		jdbc.update("UPDATE trade_quote_sync_task SET mode = 'MERGE'");
		assertEquals("MERGE", service.list(null).getRecords().get(0).getMode());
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
			auth.when(AuthUtil::getUserName).thenReturn("stopper");
			service.stopTask(task.getId());
			return new Mt5HistorySource.Result(60000, 120000, "verified", List.of(bar(60000, 30)));
		});
		queue.remove().run();
		assertThrows(ServiceException.class, () -> service.stopTask(task.getId()));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM market_symbol_kline WHERE kline_type='1min'", Integer.class));
		String stopped = message(service.logs(task.getId(), true), "STOP");
		assertTrue(stopped.contains("stopper") && stopped.contains("耗时") && stopped.contains("已写入的数据已保留"));
		assertTrue(stopped.contains("成功 0 个，失败 0 个，未完成 1 个"));
		assertEquals(List.of("STOP", "M1", "SOURCE_READY", "SYMBOL_START", "START"),
			service.logs(task.getId(), false).stream().map(QuoteSyncLogEntry::getTag).toList());
	}

	@Test
	void emptyReplyCannotReportSuccessOrDeletePriorMinutes() throws Exception {
		writer.write("TEST", List.of(bar(0, 13)), false);
		when(source.fetch(any(), anyLong(), anyLong(), anyInt())).thenAnswer(call ->
			new Mt5HistorySource.Result(call.getArgument(1), call.getArgument(2), "verified", List.of()));
		var task = service.startTask(request);
		queue.remove().run();
		assertEquals("FAILED", service.list(null).getRecords().get(0).getStatus());
		assertTrue(message(service.logs(task.getId(), true), "SYMBOL").contains("未返回任何 M1"));
		assertEquals(13, bars.latestBar("TEST", "1min").getOpen().intValueExact());
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM market_kline_history_progress", Integer.class));
	}

	@Test
	void upstreamCancellationEndsTheTaskWithoutClaimingAnOperatorStop() throws Exception {
		when(source.fetch(any(), anyLong(), anyLong(), anyInt())).thenThrow(new CancellationException("private"));
		var task = service.startTask(request);
		queue.remove().run();
		assertEquals("FAILED", service.list(null).getRecords().get(0).getStatus());
		var logs = service.logs(task.getId(), true);
		assertTrue(message(logs, "SYMBOL").contains("拉取已取消"));
		assertTrue(message(logs, "END").contains("写入 0"));
		assertFalse(logs.toString().contains("private"));
	}

	@Test
	void unlockFailureAfterCommitDoesNotClaimTheWindowFailedToWrite() {
		var task = service.startTask(request);
		doThrow(new IllegalStateException("private")).when(locks).unLock(anyString(), any());
		queue.remove().run();
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM market_symbol_kline WHERE kline_type='1min'", Integer.class));
		var logs = service.logs(task.getId(), true);
		assertTrue(message(logs, "SYMBOL").contains("写入后处理失败"));
		assertTrue(message(logs, "END").contains("写入 1"));
		assertFalse(logs.toString().contains("private"));
	}

	@Test
	void failedWindowLogRollsBackPriceAndCoverage() {
		jdbc.execute("ALTER TABLE trade_quote_sync_log ADD CONSTRAINT reject_window CHECK(tag <> 'M1')");
		var task = service.startTask(request);
		queue.remove().run();
		assertEquals("FAILED", service.list(null).getRecords().get(0).getStatus());
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM market_symbol_kline", Integer.class));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM market_kline_history_progress", Integer.class));
		var rows = service.logs(task.getId(), true);
		assertTrue(message(rows, "SYMBOL").contains("写入失败"));
		assertTrue(message(rows, "END").contains("拉取 1，写入 0"));
	}

	@Test
	void failedSecondProgressUpdateKeepsOnlyFirstWindowAndItsLog() {
		jdbc.execute("ALTER TABLE trade_quote_sync_task ADD CONSTRAINT reject_progress CHECK(progress_percent <> 99)");
		var task = service.startTask(request);
		queue.remove().run();
		assertEquals(List.of(0L), jdbc.queryForList(
			"SELECT kline_time FROM market_symbol_kline WHERE kline_type='1min'", Long.class));
		var rows = service.logs(task.getId(), false);
		assertEquals(1, rows.stream().filter(row -> row.getTag().equals("M1")).count());
		assertTrue(message(rows, "SYMBOL").contains("拉取 2，写入 1"));
		assertTrue(message(rows, "END").contains("拉取 2，写入 1"));
	}

	@Test
	void taskSummariesFitStorageWithFiftyLongTargetNames() throws Exception {
		request.setToTime("1970-01-01 00:01:00");
		for (int i = 1; i < 50; i++) {
			var route = addSymbol("S" + i, "X".repeat(62) + String.format("%02d", i));
			if (i >= 6) when(source.fetch(eq(route), anyLong(), anyLong(), anyInt())).thenThrow(new IOException());
		}
		var task = service.startTask(request);
		queue.remove().run();
		var rows = service.logs(task.getId(), false);
		assertTrue(message(rows, "START").contains("目标品种 50 个"));
		assertTrue(message(rows, "END").contains("成功 6 个"));
		assertTrue(message(rows, "END").contains("失败 44 个"));
		assertTrue(message(rows, "END").contains("拉取 6，写入 6"));
	}

	@Test
	void partialResultIncludesCommittedWindowsOfFailedSymbol() throws Exception {
		var second = addSymbol("OTHER.m", "OTHER");
		when(source.fetch(eq(second), eq(60000L), anyLong(), anyInt())).thenThrow(
			new ExecutionException(new SocketTimeoutException("private details")));
		var task = service.startTask(request);
		queue.remove().run();
		var result = service.list(null).getRecords().get(0);
		assertEquals("PARTIAL_SUCCESS", result.getStatus());
		assertFalse(result.getErrorSummary().contains("private"));
		assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM market_symbol_kline WHERE kline_type='1min'", Integer.class));
		var rows = service.logs(task.getId(), false);
		assertEquals(1, rows.stream().filter(row -> row.getTag().equals("SOURCE_READY")).count());
		assertFalse(rows.toString().contains("private"));
		assertTrue(message(rows, "SYMBOL").contains("拉取超时"));
		assertTrue(message(rows, "SYMBOL").contains("拉取 1，写入 1"));
		assertTrue(message(rows, "M1").contains("累计写入 3"));
		String end = message(service.logs(task.getId(), true), "END");
		assertTrue(end.startsWith("部分成功，") && end.contains("耗时"));
		assertTrue(end.contains("成功 1 个（TEST），失败 1 个（OTHER）"));
		assertTrue(end.contains("拉取 3，写入 3"));
	}

	@Test
	void staleTaskEndsWithoutClaimingManualStop() {
		var task = service.startTask(request);
		jdbc.update("UPDATE trade_quote_sync_task SET update_time = DATEADD('MINUTE', -20, CURRENT_TIMESTAMP)");
		service.startTask(request);
		queue.remove().run();
		var rows = service.logs(task.getId(), true);
		assertEquals(1, rows.size());
		assertTrue(message(rows, "END").contains("任务超时"));
	}

	@Test
	void reportsKnownAdapterFailuresWithoutExposingUpstreamDetails() throws Exception {
		when(source.fetch(any(), anyLong(), anyLong(), anyInt())).thenThrow(
			new IOException("MT5 account authentication rejected: status=1002"),
			new ExecutionException(new IllegalStateException("HISTORY_SERVER_STATUS_6001")),
			new java.net.ConnectException("private address"),
			new IOException("MT5 account authentication rejected: status=9999"),
			new IllegalStateException("HISTORY_SERVER_STATUS_9999"));
		for (String reason : List.of("账号已禁用", "源品种不存在", "连接失败", "认证失败", "历史数据请求失败")) {
			var task = service.startTask(request);
			queue.remove().run();
			var rows = service.logs(task.getId(), true);
			assertTrue(message(rows, "SYMBOL").contains(reason));
			assertFalse(rows.toString().contains("private"));
			assertFalse(rows.toString().contains("status="));
			assertFalse(rows.toString().contains("HISTORY_SERVER_STATUS"));
		}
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
		var rows = service.logs(task.getId(), false);
		assertFalse(rows.toString().contains("untrusted"));
		assertFalse(rows.stream().anyMatch(row -> row.getTag().equals("SOURCE_READY")));
		assertTrue(message(rows, "SYMBOL").contains("拉取失败"));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM market_symbol_kline", Integer.class));
		auth.when(AuthUtil::getTenantId).thenReturn("other");
		assertTrue(service.logs(task.getId(), false).isEmpty());
		assertTrue(service.list(null).getRecords().isEmpty());
	}
}
