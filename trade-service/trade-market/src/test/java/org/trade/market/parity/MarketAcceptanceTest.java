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
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayAlertRuleConfig;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayHistoryQuery;
import org.trade.market.parity.mapper.LpGatewayAlertConfigMapper;
import org.trade.market.parity.mapper.LpGatewayHistoryMapper;
import org.trade.market.parity.mapper.PriceStatsMapper;
import org.trade.market.parity.service.GatewayManagerParityService;
import org.trade.market.parity.service.PriceStatsParityService;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mockStatic;

class MarketAcceptanceTest {
	private JdbcTemplate jdbc;
	private SqlSessionTemplate session;
	private MockedStatic<AuthUtil> auth;

	@BeforeEach
	void setUp() {
		var db = new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
		jdbc = new JdbcTemplate(db);
		var config = new MybatisConfiguration(new Environment("test", new SpringManagedTransactionFactory(), db));
		config.addMapper(PriceStatsMapper.class);
		config.addMapper(LpGatewayAlertConfigMapper.class);
		config.addMapper(LpGatewayHistoryMapper.class);
		session = new SqlSessionTemplate(new MybatisSqlSessionFactoryBuilder().build(config));
		auth = mockStatic(AuthUtil.class);
		auth.when(AuthUtil::getTenantId).thenReturn("A");
		auth.when(AuthUtil::getUserId).thenReturn(42L);
	}

	@AfterEach
	void tearDown() {
		auth.close();
		jdbc.execute("SHUTDOWN");
	}

	@Test
	void recalculationRequiresBarsAndUpsertsOneUnadjustedRecordPerTenant() {
		jdbc.execute("CREATE TABLE trade_symbols(symbol VARCHAR, symbol_decimal INT, classify VARCHAR, symbol_group_id BIGINT, is_deleted INT)");
		jdbc.execute("CREATE TABLE trade_symbol_group(id BIGINT, group_name VARCHAR)");
		jdbc.execute("CREATE TABLE market_kline_history_progress(symbol VARCHAR, calendar_zone VARCHAR)");
		jdbc.execute("CREATE TABLE market_symbol_kline(symbol VARCHAR, kline_type VARCHAR, kline_time BIGINT, `open` INT, high INT, low INT, `close` INT)");
		jdbc.execute("""
			CREATE TABLE trade_price_stats(id BIGINT PRIMARY KEY, tenant_id VARCHAR, symbol VARCHAR, symbol_group VARCHAR,
			asset_class VARCHAR, digits INT, adjustment_basis VARCHAR, today_open INT, prev_close INT, last_price DECIMAL(24,8),
			today_high INT, today_low INT, today_volume INT, today_ticks BIGINT, today_change INT, today_change_pct DECIMAL(16,4),
			today_amplitude_pct DECIMAL(16,4), prev_settlement INT, high_52w INT, low_52w INT, all_time_high INT, all_time_low INT,
			return_5d INT, return_1m INT, return_6m INT, return_1y INT, return_5y INT, return_since_listing INT, return_ytd INT,
			max_drawdown_pct INT, max_drawdown_peak_date VARCHAR, max_drawdown_trough_date VARCHAR, create_user BIGINT,
			update_user BIGINT, create_time TIMESTAMP, update_time TIMESTAMP, is_deleted INT)
			""");
		jdbc.update("INSERT INTO trade_symbols VALUES('TEST', 2, 'stock', 1, 0)");
		jdbc.update("INSERT INTO trade_symbol_group VALUES(1, 'Synthetic')");
		jdbc.update("INSERT INTO market_kline_history_progress VALUES('TEST', '+08:00')");
		var service = new PriceStatsParityService(session.getMapper(PriceStatsMapper.class));
		assertThrows(ServiceException.class, () -> service.recalculate(null));
		jdbc.update("""
			INSERT INTO market_symbol_kline VALUES ('TEST', '1day', 1704038400000, 10, 12, 9, 10),
			('TEST', '1day', 1704124800000, 10, 15, 8, 13), ('TEST', '1min', 1704124800000, 10, 99, 9, 99)
			""");
		assertEquals(1, service.recalculate(null));
		var stats = service.list(null).getRecords().get(0);
		assertEquals("13.00", stats.getLastPrice());
		assertEquals("30.0000", stats.getTodayChangePct());
		assertEquals("2024-01-02", stats.getMaxDrawdownTroughDate());
		assertEquals("Synthetic", stats.getSymbolGroup());
		jdbc.update("UPDATE market_symbol_kline SET `close`=12 WHERE `close`=13");
		assertEquals(1, service.recalculate(List.of("TEST")));
		assertEquals("12.00", service.list(null).getRecords().get(0).getLastPrice());
		assertThrows(ServiceException.class, () -> service.recalculate(List.of("OTHER")));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM trade_price_stats", Integer.class));
		auth.when(AuthUtil::getTenantId).thenReturn("B");
		assertEquals(1, service.recalculate(null));
		assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM trade_price_stats", Integer.class));
	}

	@Test
	void alertReadbackUsesTenantAndRequestWindowIndependentOfPageOrStatusFilter() {
		jdbc.execute("""
			CREATE TABLE trade_lp_gateway_alert_config(id BIGINT PRIMARY KEY, tenant_id VARCHAR, monitor_timeout INT,
			monitor_reject_rate INT, window_type VARCHAR, window_size INT, min_success_rate_percent DECIMAL(10,4),
			create_time TIMESTAMP, update_time TIMESTAMP, create_user BIGINT, update_user BIGINT, is_deleted INT)
			""");
		jdbc.execute("""
			CREATE TABLE trade_lp_gateway_history(id BIGINT PRIMARY KEY, tenant_id VARCHAR, symbol VARCHAR,
			request_time TIMESTAMP, status VARCHAR, is_deleted INT)
			""");
		jdbc.update("""
			INSERT INTO trade_lp_gateway_history VALUES
			(1,'A','TEST',CURRENT_TIMESTAMP,'timeout',0),(2,'A','TEST',CURRENT_TIMESTAMP,'filled',0),
			(3,'A','TEST',CURRENT_TIMESTAMP,'rejected',0),(4,'A','TEST',CURRENT_TIMESTAMP,'timeout',1),
			(5,'B','TEST',CURRENT_TIMESTAMP,'timeout',0)
			""");
		var service = new GatewayManagerParityService(null, null, null, session.getMapper(LpGatewayHistoryMapper.class),
			session.getMapper(LpGatewayAlertConfigMapper.class), null, null);
		var query = new GatewayHistoryQuery();
		query.setSize(1);
		query.setStatus("rejected");
		GatewayAlertRuleConfig config = service.historyAlerts(query).config();
		config.setWindowType("REQUESTS");
		config.setWindowSize(2);
		config.setMinSuccessRatePercent("80.25");
		assertTrue(service.saveAlertConfig(config));
		var result = service.historyAlerts(query);
		assertEquals(config, result.config());
		assertEquals(1, result.timeoutCount());
		assertEquals("50.00", result.breachedSymbols().get(0).successRatePercent());
		config.setMonitorTimeout(false);
		assertTrue(service.saveAlertConfig(config));
		assertEquals(0, service.historyAlerts(query).timeoutCount());
		auth.when(AuthUtil::getTenantId).thenReturn("B");
		assertEquals("MINUTES", service.historyAlerts(query).config().getWindowType());
	}
}
