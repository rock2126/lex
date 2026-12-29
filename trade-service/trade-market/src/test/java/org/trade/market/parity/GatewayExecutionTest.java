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
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.trade.market.conf.StaticCacheInfo;
import org.trade.market.entity.QuoteSourceEntity;
import org.trade.market.onezero.conf.OnezeroConnectStart;
import org.trade.market.onezero.market.Stream;
import org.trade.market.onezero.service.impl.OnezeroMarketServiceImpl;
import quickfix.Initiator;
import org.trade.market.enums.QuoteSourceType;
import org.trade.market.enums.UsableStatus;
import org.trade.market.parity.controller.GatewayManagerApiController;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewaySymbolSyncRequest;
import org.trade.market.parity.mapper.LpGatewayLogMapper;
import org.trade.market.parity.mapper.LpGatewayMapper;
import org.trade.market.parity.mapper.LpGatewaySymbolTaskMapper;
import org.trade.market.parity.service.GatewayManagerParityService;
import org.trade.market.parity.service.GatewaySessions;
import org.trade.market.service.IQuoteSourceMarketService;
import org.trade.market.service.IQuoteSourceService;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GatewayExecutionTest {
	private final IQuoteSourceMarketService adapter = mock(IQuoteSourceMarketService.class);
	private final IQuoteSourceService sources = mock(IQuoteSourceService.class);
	private final QuoteSourceEntity source = new QuoteSourceEntity();
	private final GatewaySymbolSyncRequest request = new GatewaySymbolSyncRequest();
	private MockedStatic<AuthUtil> auth;
	private JdbcTemplate jdbc;
	private TransactionTemplate tx;
	private GatewayManagerApiController api;

	@BeforeEach
	void setup() {
		var db = new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
		jdbc = new JdbcTemplate(db);
		tx = new TransactionTemplate(new DataSourceTransactionManager(db));
		var config = new MybatisConfiguration(new Environment("test", new SpringManagedTransactionFactory(), db));
		config.addMapper(LpGatewayMapper.class);
		config.addMapper(LpGatewayLogMapper.class);
		config.addMapper(LpGatewaySymbolTaskMapper.class);
		var session = new SqlSessionTemplate(new MybatisSqlSessionFactoryBuilder().build(config));
		auth = mockStatic(AuthUtil.class);
		auth.when(AuthUtil::getTenantId).thenReturn("000000");
		auth.when(AuthUtil::getUserId).thenReturn(42L);
		auth.when(AuthUtil::getUserRole).thenReturn("admin");
		jdbc.execute("""
			CREATE TABLE trade_lp_gateway(id BIGINT PRIMARY KEY, tenant_id VARCHAR, name VARCHAR, code VARCHAR,
				gateway_type VARCHAR, provider_type VARCHAR, enabled INT, priority INT, connection_status VARCHAR,
				trade_context_busy INT, reconnect_latency_ms INT, quote_latency_ms INT, last_connected_at TIMESTAMP,
				last_disconnected_at TIMESTAMP, order_types_json VARCHAR, account_group_wildcard VARCHAR, symbol_wildcard VARCHAR,
				fix_params_json VARCHAR, symbol_mappings_json VARCHAR, reconnect_config_json VARCHAR, auto_sync_config_json VARCHAR,
				update_symbol_info_json VARCHAR, remark VARCHAR, create_user BIGINT, create_time TIMESTAMP, update_user BIGINT,
				update_time TIMESTAMP, is_deleted INT)
			""");
		jdbc.execute("""
			CREATE TABLE trade_lp_gateway_log(id BIGINT PRIMARY KEY, tenant_id VARCHAR, gateway_id VARCHAR,
				gateway_name VARCHAR, level VARCHAR, event_type VARCHAR, message VARCHAR, latency_ms INT,
				create_user BIGINT, create_time TIMESTAMP, update_user BIGINT, update_time TIMESTAMP, is_deleted INT)
			""");
		jdbc.execute("""
			CREATE TABLE trade_lp_gateway_symbol_task(id BIGINT PRIMARY KEY, tenant_id VARCHAR, gateway_id VARCHAR,
				gateway_name VARCHAR, status VARCHAR, progress_percent INT, total_count INT, imported_new_count INT,
				updated_count INT, failed_count INT, message VARCHAR, create_user BIGINT, create_time TIMESTAMP,
				update_user BIGINT, update_time TIMESTAMP, is_deleted INT)
			""");
		jdbc.execute("""
			CREATE TABLE trade_symbols(id BIGINT PRIMARY KEY, symbol VARCHAR UNIQUE, alias VARCHAR, symbol_conf_id BIGINT,
				symbol_group_id BIGINT, symbol_decimal INT, classify VARCHAR, sub_symbol VARCHAR, quote_source_code VARCHAR,
				quote_source_symbol VARCHAR, status VARCHAR, is_deleted INT)
			""");
		jdbc.execute("""
			CREATE TABLE trade_symbol_conf(id BIGINT PRIMARY KEY, depth_of_market INT, spread_conf VARCHAR,
				base_currency VARCHAR, base_currency_decimal INT, profit_currency VARCHAR, profit_currency_decimal INT,
				prepayment_currency VARCHAR, prepayment_currency_decimal INT, contract_size INT, calculation_type VARCHAR,
				quotation_size DECIMAL(24,8), trade_license VARCHAR, order_type VARCHAR, gtc VARCHAR, limit_stop_level INT,
				quotation_delay INT, min_trade DECIMAL(24,8), max_trade DECIMAL(24,8), trade_step DECIMAL(24,8),
				trade_limit DECIMAL(24,8), nominal_value DECIMAL(24,8), prepayment_conf VARCHAR, enable_holding_cost INT,
				holding_cost_conf VARCHAR, trade_time_conf VARCHAR, quotation_conf VARCHAR, transaction_fee_conf VARCHAR)
			""");
		jdbc.update("""
			INSERT INTO trade_lp_gateway(id, tenant_id, name, code, gateway_type, provider_type, enabled, symbol_mappings_json, is_deleted)
			VALUES(7, '000000', 'LP', 'onezero1', 'QUOTE', 'ONEZERO', 1,
				'[{"sourceSymbol":"GBPUSD","sourceSuffix":".raw","targetSymbol":"GBPUSD","targetSuffix":".m"}]', 0)
			""");
		jdbc.update("INSERT INTO trade_symbols VALUES(1, 'EURUSD', 'Original', 2, 3, 5, 'fx', NULL, NULL, NULL, '1', 0)");
		jdbc.update("INSERT INTO trade_symbol_conf(id, order_type, min_trade) VALUES(2, '10', 0.00125)");
		source.setCode("onezero1");
		source.setQuoteSourceType(QuoteSourceType.ONEZERO);
		source.setStatus(UsableStatus.ENABLE);
		when(sources.getOne(any())).thenReturn(source);
		when(sources.getQuoteSourceMarketService(QuoteSourceType.ONEZERO)).thenReturn(adapter);
		when(adapter.isConnect("onezero1")).thenReturn(true);
		when(adapter.querySymbols("onezero1")).thenReturn(List.of("GBPUSD.raw", "EURUSD", "AUDUSD"));
		api = new GatewayManagerApiController(new GatewayManagerParityService(session.getMapper(LpGatewayMapper.class),
			session.getMapper(LpGatewaySymbolTaskMapper.class), null, null, null, session.getMapper(LpGatewayLogMapper.class),
			new GatewaySessions(sources)));
		request.setGatewayId("7");
		request.setTemplateSymbol("EURUSD");
		request.setSymbols(List.of("GBPUSD.raw", "EURUSD", "GBPUSD.raw", "AUDUSD"));
	}

	@AfterEach
	void close() {
		auth.close();
		jdbc.execute("SHUTDOWN");
	}

	@Test
	void managedOneZeroSessionDisconnectsReconnectsAndReadsItsOwnCatalog() {
		String code = "gatewayTestSession";
		source.setCode(code);
		jdbc.update("UPDATE trade_lp_gateway SET code=?", code);
		when(sources.getQuoteSourceMarketService(QuoteSourceType.ONEZERO)).thenReturn(new OnezeroMarketServiceImpl());
		Stream stream = mock(Stream.class);
		stream.session = mock(Initiator.class);
		when(stream.connect()).thenReturn(true);
		when(stream.session.isLoggedOn()).thenReturn(true);
		OnezeroConnectStart.marketMap.put(code, stream);
		try {
			assertTrue(tx.execute(status -> api.reconnect(Map.of("id", "7"))).isSuccess());
			verify(stream).disconnect();
			verify(stream).connect();
			assertThrows(ServiceException.class, () -> api.browseSymbols("7", null));
			StaticCacheInfo.quoteSourceSymbolsMap.put(code, List.of("AUDUSD"));
			assertEquals("AUDUSD", api.browseSymbols("7", null).getData().get(0).getSourceSymbol());
		} finally {
			OnezeroConnectStart.marketMap.remove(code);
			StaticCacheInfo.quoteSourceSymbolsMap.remove(code);
		}
	}

	@Test
	void onlyConfirmedLoginSucceedsAndAdapterFailuresAreSanitized() {
		assertTrue(tx.execute(status -> api.reconnect(Map.of("id", "7"))).getData().connected());
		verify(adapter).reConnect("onezero1");
		assertEquals("CONNECTED", jdbc.queryForObject("SELECT connection_status FROM trade_lp_gateway", String.class));
		when(adapter.isConnect("onezero1")).thenReturn(false);
		assertEquals("DISCONNECTED", api.list(null, null, null).getData().get(0).getConnectionStatus());
		assertFalse(tx.execute(status -> api.reconnect(Map.of("id", "7"))).isSuccess());
		doThrow(new IllegalStateException("private details")).when(adapter).reConnect("onezero1");
		var response = tx.execute(status -> api.reconnect(Map.of("id", "7")));
		assertFalse(response.isSuccess());
		assertFalse(response.getMsg().contains("private details"));
		assertEquals("DISCONNECTED", jdbc.queryForObject("SELECT connection_status FROM trade_lp_gateway", String.class));
		assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM trade_lp_gateway_log WHERE level='ERROR' AND message NOT LIKE '%private%'", Integer.class));
	}

	@Test
	void copiesIndependentDisabledDraftsWithoutOverwritingExistingSymbols() {
		assertEquals("GBPUSD.m", api.browseSymbols("7", "gbp").getData().get(0).getMappedSymbol());
		var result = tx.execute(status -> api.startSymbolSync(request)).getData();
		assertEquals(3, result.getTotalCount());
		assertEquals(2, result.getImportedNewCount());
		assertEquals("COMPLETED", api.getSymbolSyncStatus("7", result.getTaskId()).getData().getStatus());
		assertEquals(1, jdbc.queryForObject("""
			SELECT COUNT(*) FROM trade_symbols s JOIN trade_symbol_conf c ON c.id=s.symbol_conf_id
			WHERE s.symbol='GBPUSD.m' AND s.sub_symbol='GBPUSD.raw' AND s.quote_source_code='onezero1'
			AND s.status='0' AND c.id<>2 AND c.min_trade=0.00125 AND s.symbol_decimal=5
			""", Integer.class));
		assertEquals("Original", jdbc.queryForObject("SELECT alias FROM trade_symbols WHERE id=1", String.class));
		assertEquals(0, tx.execute(status -> api.startSymbolSync(request)).getData().getImportedNewCount());
		assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM trade_symbol_conf", Integer.class));
	}

	@Test
	void rejectsForeignGatewaysUnapprovedSessionsAndUnlistedSymbols() {
		auth.when(AuthUtil::getTenantId).thenReturn("foreign");
		assertThrows(ServiceException.class, () -> api.reconnect(Map.of("id", "7")));
		auth.when(AuthUtil::getTenantId).thenReturn("000000");
		auth.when(AuthUtil::getUserRole).thenReturn("client");
		assertThrows(ServiceException.class, () -> api.startSymbolSync(request));
		auth.when(AuthUtil::getUserRole).thenReturn("admin");
		source.setQuoteSourceType(QuoteSourceType.PRIMEXM);
		assertThrows(ServiceException.class, () -> api.reconnect(Map.of("id", "7")));
		verify(adapter, never()).reConnect(anyString());
		source.setQuoteSourceType(QuoteSourceType.ONEZERO);
		request.setSymbols(List.of("UNKNOWN"));
		assertThrows(ServiceException.class, () -> api.startSymbolSync(request));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM trade_lp_gateway_symbol_task", Integer.class));
	}

	@Test
	void failedResultWriteRollsBackSymbolsAndConfigs() {
		jdbc.execute("ALTER TABLE trade_lp_gateway_symbol_task ADD CHECK (imported_new_count = 0)");
		assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
			() -> tx.execute(status -> api.startSymbolSync(request)));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM trade_symbols", Integer.class));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM trade_symbol_conf", Integer.class));
	}
}
