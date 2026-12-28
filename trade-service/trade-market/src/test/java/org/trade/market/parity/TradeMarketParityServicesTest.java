package org.trade.market.parity;

import com.baomidou.mybatisplus.annotation.TableField;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.MockedStatic;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayAlertRuleConfig;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayFixParams;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayRecord;
import org.trade.market.parity.dto.PriceStatsDTOs.DailyBar;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncHistoryItem;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncSymbolRow;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncTaskConfig;
import org.trade.market.parity.entity.LpGatewayEntity;
import org.trade.market.parity.entity.PriceStatsEntity;
import org.trade.market.parity.entity.QuoteSyncTaskEntity;
import org.trade.market.parity.mapper.LpGatewayAlertConfigMapper;
import org.trade.market.parity.mapper.LpGatewayHistoryMapper;
import org.trade.market.parity.mapper.LpGatewayLogMapper;
import org.trade.market.parity.mapper.LpGatewayMapper;
import org.trade.market.parity.mapper.LpGatewayPositionMapper;
import org.trade.market.parity.mapper.LpGatewaySymbolTaskMapper;
import org.trade.market.parity.mapper.QuoteSyncLogMapper;
import org.trade.market.parity.mapper.QuoteSyncTaskMapper;
import org.trade.market.parity.service.GatewayManagerParityService;
import org.trade.market.parity.service.PriceStatsCalculator;
import org.trade.market.parity.service.SyncHistoryParityService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.Executor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TradeMarketParityServicesTest {

	private MockedStatic<AuthUtil> auth;

	@BeforeEach
	void setUp() {
		auth = mockStatic(AuthUtil.class);
		auth.when(AuthUtil::getTenantId).thenReturn("000000");
		auth.when(AuthUtil::getUserId).thenReturn(2001L);
		auth.when(AuthUtil::getUserName).thenReturn("market_ops");
	}

	@AfterEach
	void tearDown() {
		auth.close();
	}

	// ---- WS-15: Quote Sync Concurrency = 1 Guard ----

	@Test
	void syncHistoryEnforcesConcurrencyOnePerTenantAndReleasesOnStop() {
		QuoteSyncTaskMapper taskMapper = mock(QuoteSyncTaskMapper.class);
		QuoteSyncLogMapper logMapper = mock(QuoteSyncLogMapper.class);
		// No-op executor keeps task in SYNCING state so we can deterministically test concurrency=1
		Executor holdExecutor = runnable -> {};
		SyncHistoryParityService service = new SyncHistoryParityService(taskMapper, logMapper, holdExecutor);

		when(taskMapper.selectCount(any())).thenReturn(0L);
		when(taskMapper.insert(any(QuoteSyncTaskEntity.class))).thenReturn(1);

		QuoteSyncTaskConfig cfg = sampleSyncConfig();
		QuoteSyncHistoryItem started = service.startTask(cfg);
		assertEquals("SYNCING", started.getStatus());
		assertTrue(service.isTenantSyncRunning("000000"));

		// Second concurrent start for same tenant MUST fail
		assertThrows(ServiceException.class, () -> service.startTask(cfg));

		// Stopping releases guard
		QuoteSyncTaskEntity runningEntity = new QuoteSyncTaskEntity();
		runningEntity.setId(Long.parseLong(started.getId()));
		runningEntity.setTenantId("000000");
		runningEntity.setStatus("SYNCING");
		runningEntity.setSuccessSymbols(0);
		runningEntity.setIsDeleted(0);
		when(taskMapper.selectOne(any())).thenReturn(runningEntity);
		when(taskMapper.updateById(any(QuoteSyncTaskEntity.class))).thenReturn(1);

		QuoteSyncHistoryItem stopped = service.stopTask(started.getId());
		assertEquals("FAILED", stopped.getStatus());
		assertFalse(service.isTenantSyncRunning("000000"));

		// After stopping, a new task can start
		QuoteSyncHistoryItem restarted = service.startTask(cfg);
		assertEquals("SYNCING", restarted.getStatus());
	}

	@Test
	void syncHistoryRejectsStartWhenDbHasActiveTask() {
		QuoteSyncTaskMapper taskMapper = mock(QuoteSyncTaskMapper.class);
		QuoteSyncLogMapper logMapper = mock(QuoteSyncLogMapper.class);
		SyncHistoryParityService service = new SyncHistoryParityService(taskMapper, logMapper, runnable -> {});
		when(taskMapper.selectCount(any())).thenReturn(1L);

		assertThrows(ServiceException.class, () -> service.startTask(sampleSyncConfig()));
	}

	// ---- WS-15: Price Stats BigDecimal Return & Max Drawdown Calculation ----

	@Test
	void priceStatsCalculatorComputesExactBigDecimalReturns52WAndMaxDrawdown() {
		List<DailyBar> bars = List.of(
			// Earlier than 52W ago: sets all-time high 250.00 (outside 52W window)
			new DailyBar(LocalDate.of(2024, 6, 1), bd("200"), bd("250"), bd("190"), bd("200")),
			// Prior year end (YTD base = 100.00)
			new DailyBar(LocalDate.of(2025, 12, 31), bd("105"), bd("110"), bd("95"), bd("100")),
			// Peak inside 52W = 200.00 -> drop to 120.00 = -40% from 200, or from ATH 250 -> 95 = -62%
			new DailyBar(LocalDate.of(2026, 6, 15), bd("150"), bd("200"), bd("140"), bd("180")),
			new DailyBar(LocalDate.of(2026, 11, 20), bd("140"), bd("150"), bd("120"), bd("125")),
			new DailyBar(LocalDate.of(2026, 12, 20), bd("125"), bd("135"), bd("120"), bd("130")),
			new DailyBar(LocalDate.of(2026, 12, 27), bd("130"), bd("145"), bd("128"), bd("140")),
			new DailyBar(LocalDate.of(2026, 12, 28), bd("142"), bd("154"), bd("140"), bd("150"))
		);

		PriceStatsEntity stats = PriceStatsCalculator.compute("XAUUSD", 2, "UNADJUSTED", bars);

		assertEquals(bd("150.00"), stats.getLastPrice());
		assertEquals(bd("140.00"), stats.getPrevClose());
		assertEquals(bd("10.00"), stats.getTodayChange());
		// (150 - 140) / 140 * 100 = 7.1429
		assertEquals(bd("7.1429"), stats.getTodayChangePct());
		// (154 - 140) / 140 * 100 = 10.0000
		assertEquals(bd("10.0000"), stats.getTodayAmplitudePct());

		// ATH = 250.00 (2024-06-01), 52W High = 200.00 (2026-06-15), 52W Low = 95.00 (2025-12-31)
		assertEquals(bd("250.00"), stats.getAllTimeHigh());
		assertEquals(bd("95.00"), stats.getAllTimeLow());
		assertEquals(bd("200.00"), stats.getHigh52w());
		assertEquals(bd("95.00"), stats.getLow52w());

		// YTD: (150 - 100) / 100 * 100 = 50.0000
		assertEquals(bd("50.0000"), stats.getReturnYtd());
		// SinceListing: (150 - 200) / 200 * 100 = -25.0000
		assertEquals(bd("-25.0000"), stats.getReturnSinceListing());
		// 5D base (<= 2026-12-23 -> 2026-12-20 close 130): (150 - 130) / 130 * 100 = 15.3846
		assertEquals(bd("15.3846"), stats.getReturn5d());

		// Max drawdown: peak 250.00 (2024-06-01) -> trough 95.00 (2025-12-31) = (95 - 250)/250 * 100 = -62.0000%
		assertEquals(bd("-62.0000"), stats.getMaxDrawdownPct());
		assertEquals("2024-06-01", stats.getMaxDrawdownPeakDate());
		assertEquals("2025-12-31", stats.getMaxDrawdownTroughDate());
	}

	// ---- WS-16: Gateway Manager validation ----

	@Test
	void gatewayManagerValidatesAlertConfigAndDisabledReconnect() {
		LpGatewayMapper gwMapper = mock(LpGatewayMapper.class);
		GatewayManagerParityService service = new GatewayManagerParityService(
			gwMapper,
			mock(LpGatewaySymbolTaskMapper.class),
			mock(LpGatewayPositionMapper.class),
			mock(LpGatewayHistoryMapper.class),
			mock(LpGatewayAlertConfigMapper.class),
			mock(LpGatewayLogMapper.class)
		);

		GatewayAlertRuleConfig badAlert = new GatewayAlertRuleConfig();
		badAlert.setWindowSize(5);
		badAlert.setMinSuccessRatePercent("105.5");
		assertThrows(ServiceException.class, () -> service.saveAlertConfig(badAlert));

		LpGatewayEntity disabledGw = new LpGatewayEntity();
		disabledGw.setId(7001L);
		disabledGw.setTenantId("000000");
		disabledGw.setEnabled(0);
		disabledGw.setIsDeleted(0);
		when(gwMapper.selectOne(any())).thenReturn(disabledGw);
		assertThrows(ServiceException.class, () -> service.reconnect("7001"));
	}

	@Test
	void gatewaySaveEncryptsFixPasswordNeverPersistsPlaintextAndPreservesOnBlankUpdate() {
		LpGatewayMapper gwMapper = mock(LpGatewayMapper.class);
		LpGatewayLogMapper logMapper = mock(LpGatewayLogMapper.class);
		GatewayManagerParityService service = new GatewayManagerParityService(
			gwMapper,
			mock(LpGatewaySymbolTaskMapper.class),
			mock(LpGatewayPositionMapper.class),
			mock(LpGatewayHistoryMapper.class),
			mock(LpGatewayAlertConfigMapper.class),
			logMapper
		);
		when(gwMapper.selectCount(any())).thenReturn(0L);
		when(gwMapper.insert(any(LpGatewayEntity.class))).thenAnswer(inv -> {
			LpGatewayEntity e = inv.getArgument(0);
			e.setId(8001L);
			return 1;
		});

		GatewayFixParams fix = new GatewayFixParams();
		fix.setHost("fix.onezero.example.com");
		fix.setPort(443);
		fix.setSenderCompId("VTS_SENDER");
		fix.setTargetCompId("OZ_TARGET");
		fix.setPassword("SuperSecretFixPass!2026");

		GatewayRecord payload = new GatewayRecord();
		payload.setName("OneZero Primary");
		payload.setCode("OZ_PRI");
		payload.setGatewayType("TRADE_QUOTE");
		payload.setProviderType("ONEZERO");
		payload.setEnabled(true);
		payload.setFixParams(fix);

		GatewayRecord saved = service.save(payload);

		// Incoming DTO was NOT mutated in place
		assertEquals("SuperSecretFixPass!2026", fix.getPassword());
		// Read DTO NEVER exposes stored secret
		assertNull(saved.getFixParams().getPassword());

		// Persisted entity JSON contains encrypted token and NEVER plaintext
		ArgumentCaptor<LpGatewayEntity> insertCaptor = ArgumentCaptor.forClass(LpGatewayEntity.class);
		verify(gwMapper).insert(insertCaptor.capture());
		LpGatewayEntity persisted = insertCaptor.getValue();
		assertNotNull(persisted.getFixParamsJson());
		assertFalse(persisted.getFixParamsJson().contains("SuperSecretFixPass!2026"));
		assertTrue(persisted.getFixParamsJson().contains("enc:v1:"));

		// Updating with blank password preserves existing encrypted secret
		when(gwMapper.selectOne(any())).thenReturn(persisted);
		when(gwMapper.updateById(any(LpGatewayEntity.class))).thenReturn(1);
		String previousEncryptedJson = persisted.getFixParamsJson();

		GatewayFixParams blankFix = new GatewayFixParams();
		blankFix.setHost("fix.onezero.example.com");
		blankFix.setPort(443);
		blankFix.setSenderCompId("VTS_SENDER");
		blankFix.setTargetCompId("OZ_TARGET");
		blankFix.setPassword("");
		payload.setId("8001");
		payload.setFixParams(blankFix);

		GatewayRecord updated = service.save(payload);
		assertNull(updated.getFixParams().getPassword());
		assertEquals("", blankFix.getPassword());
		assertEquals(previousEncryptedJson, persisted.getFixParamsJson());
	}

	@Test
	void priceStatsEntityColumnMappingsMatchSqlSchema() throws Exception {
		assertEquals("high_52w", PriceStatsEntity.class.getDeclaredField("high52w").getAnnotation(TableField.class).value());
		assertEquals("low_52w", PriceStatsEntity.class.getDeclaredField("low52w").getAnnotation(TableField.class).value());
		assertEquals("return_5d", PriceStatsEntity.class.getDeclaredField("return5d").getAnnotation(TableField.class).value());
		assertEquals("return_1m", PriceStatsEntity.class.getDeclaredField("return1m").getAnnotation(TableField.class).value());
		assertEquals("return_6m", PriceStatsEntity.class.getDeclaredField("return6m").getAnnotation(TableField.class).value());
		assertEquals("return_1y", PriceStatsEntity.class.getDeclaredField("return1y").getAnnotation(TableField.class).value());
		assertEquals("return_5y", PriceStatsEntity.class.getDeclaredField("return5y").getAnnotation(TableField.class).value());
	}

	private QuoteSyncTaskConfig sampleSyncConfig() {
		QuoteSyncSymbolRow row = new QuoteSyncSymbolRow();
		row.setSourcePattern("EURUSD*");
		QuoteSyncTaskConfig cfg = new QuoteSyncTaskConfig();
		cfg.setServer("mt5.example.com:443");
		cfg.setAccount("10001");
		cfg.setPassword("secret-not-logged");
		cfg.setDataType("M1");
		cfg.setMode("MERGE");
		cfg.setOnlyQuoteSession(true);
		cfg.setSymbols(List.of(row));
		return cfg;
	}

	private static BigDecimal bd(String v) {
		return new BigDecimal(v);
	}
}
