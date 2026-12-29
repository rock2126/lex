package org.trade.core.job;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.trade.core.entity.BagOrderEntity;
import org.trade.core.entity.SymbolsEntity;
import org.trade.core.enums.TradeDirection;
import org.trade.core.parity.service.HoldingFeeExecutionService;
import org.trade.core.parity.service.HoldingFeeExecutionService.Result;
import org.trade.core.service.IBagOrderService;
import org.trade.core.service.ISymbolsService;
import org.trade.core.service.InventoryFeeSettlementService;
import org.trade.core.serviceUtils.impl.ExchangeSettlementServiceImpl;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class HoldingFeeExecutionTest {
	private JdbcTemplate jdbc;
	private TransactionTemplate tx;
	private HoldingFeeExecutionService service;
	private final BagOrderEntity position = new BagOrderEntity();
	private final Instant cutoff = Instant.parse("2026-12-02T02:00:00Z");

	@BeforeEach
	void setup() {
		var ds = new JdbcDataSource();
		ds.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE");
		jdbc = new JdbcTemplate(ds);
		tx = new TransactionTemplate(new DataSourceTransactionManager(ds));
		jdbc.execute("CREATE TABLE blade_user(id bigint, tenant_id varchar(12), is_deleted int)");
		jdbc.execute("INSERT INTO blade_user VALUES(3,'A',0),(4,'B',0)");
		jdbc.execute("CREATE TABLE trade_account_group(id bigint,group_code varchar(32),is_simulate int,is_deleted int)");
		jdbc.execute("INSERT INTO trade_account_group VALUES (1,'Raw',0,0)");
		jdbc.execute("CREATE TABLE trade_account(id bigint,client_id bigint,account_group_id bigint,currency_unit varchar(8),money decimal,margin decimal,isolated_margin decimal,is_deleted int)");
		jdbc.execute("INSERT INTO trade_account VALUES(2,3,1,'USD',100,40,10,0)");
		jdbc.execute("CREATE TABLE trade_bag_order(id bigint PRIMARY KEY,trade_account_id bigint,user_id bigint,status varchar(8),order_volume decimal(24,8),start_price decimal(24,8),interest_fees decimal(24,8))");
		jdbc.execute("INSERT INTO trade_bag_order VALUES(1,2,3,'10',0.01,1.4,0)");
		jdbc.execute("CREATE TABLE trade_inventory_fee_settlement(bag_order_id bigint,settlement_date date,currency varchar(32),native_fees decimal(24,8),usd_fees decimal(24,8),PRIMARY KEY(bag_order_id,settlement_date))");
		jdbc.execute("CREATE TABLE trade_holding_fee_charge(id bigint PRIMARY KEY,tenant_id varchar(12),rule_id bigint,order_id varchar(32),charge_date varchar(32),amount decimal(20,8),currency varchar(8),remark varchar(255))");
		jdbc.execute("""
			CREATE TABLE trade_holding_fee_rule(id bigint,tenant_id varchar(12),name varchar(32),status varchar(16),sort_order int,
			account_group_expression varchar(64),include_accounts varchar(64),exclude_accounts varchar(64),charge_mode varchar(32),
			charge_time varchar(16),server_time_zone varchar(32),weekday_coefficients_json varchar(128),symbols_json varchar(256),
			exemption_days int,charge_frequency_days int,cumulative int,skip_balance_check int,is_deleted int)
			""");
		jdbc.execute("""
			INSERT INTO trade_holding_fee_rule VALUES
			(1,'A','first','ENABLED',1,'*','','','POINTS','10:00','Asia/Shanghai','{"3":"1"}','[{"symbol":"EURUSD","buyFee":"-500","sellFee":"1"}]',0,1,0,0,0),
			(2,'A','last','ENABLED',2,'/Real/*,!Real/VIP','','','POINTS','10:00','Asia/Shanghai','{"1":"1","3":"3","4":"0","5":"2"}','[{"symbol":"EURUSD","buyFee":"-1.123456","sellFee":"2"}]',1,2,1,0,0),
			(3,'B','foreign','ENABLED',3,'*','','','POINTS','10:00','Asia/Shanghai','{"3":"1"}','[{"symbol":"EURUSD","buyFee":"-700","sellFee":"1"}]',0,1,0,0,0)
			""");
		position.setId(1L);
		position.setTradeAccountId(2L);
		position.setUserId(3L);
		position.setSymbol("EURUSD");
		position.setOrderVolume(new BigDecimal("0.01"));
		position.setStartPrice(new BigDecimal("1.4"));
		position.setBuySell(TradeDirection.BUY);
		position.setCreateTime(Date.from(Instant.parse("2026-11-30T01:00:00Z")));
		position.setConf("{\"contractSize\":100000,\"profitCurrency\":\"USD\"}");
		var symbols = mock(ISymbolsService.class);
		var symbol = new SymbolsEntity();
		symbol.setSymbolDecimal(5);
		when(symbols.getSymbol("EURUSD")).thenReturn(symbol);
		service = new HoldingFeeExecutionService(jdbc, new InventoryFeeSettlementService(jdbc), symbols, new ExchangeSettlementServiceImpl());
	}

	private Result run(Instant now) {
		return tx.execute(status -> service.accrue(position, now));
	}

	@Test
	void scheduledLegacyRowAccruesOnceAtConfiguredTimeInTenantPriorityOrder() {
		var orders = mock(IBagOrderService.class);
		doAnswer(call -> run(call.getArgument(2))).when(orders).recordHoldingFeesLock(eq(1L), eq(2L), any());
		var job = new HoldingFeeJob(jdbc, orders);
		job.scan(cutoff.minusSeconds(1));
		verifyNoInteractions(orders);
		assertEquals(Result.SKIPPED, run(cutoff.minusSeconds(1)));
		job.scan(cutoff);
		job.scan(cutoff.plusSeconds(60));
		assertEquals(2L, jdbc.queryForObject("SELECT rule_id FROM trade_holding_fee_charge WHERE tenant_id='A'", Long.class));
		assertEquals(new BigDecimal("-0.04493824"), jdbc.queryForObject("SELECT interest_fees FROM trade_bag_order", BigDecimal.class));
		assertEquals(Result.SKIPPED, run(cutoff.plusSeconds(86400)));
		assertEquals(Result.SETTLED, run(cutoff.plusSeconds(172800)));
		assertEquals(new BigDecimal("-0.06740736"), jdbc.queryForObject("SELECT SUM(amount) FROM trade_holding_fee_charge", BigDecimal.class));
	}

	@Test
	void balanceAndAccountScopeAndDirection() {
		jdbc.update("UPDATE trade_account SET money=50");
		assertEquals(Result.SKIPPED, run(cutoff));
		jdbc.update("UPDATE trade_holding_fee_rule SET exclude_accounts='2',include_accounts='2'");
		assertEquals(Result.UNMATCHED, run(cutoff));
		jdbc.update("UPDATE trade_holding_fee_rule SET exclude_accounts='',account_group_expression='Demo/*',charge_mode='DEPOSIT_CURRENCY'");
		position.setBuySell(TradeDirection.SELL);
		assertEquals(Result.SETTLED, run(cutoff));
		assertEquals(new BigDecimal("0.08000000"), jdbc.queryForObject("SELECT amount FROM trade_holding_fee_charge", BigDecimal.class));
	}

	@Test
	void retryAcrossMidnightUsesOriginalDateAndDoesNotDoubleChargeLegacySettlement() {
		jdbc.update("UPDATE trade_holding_fee_rule SET charge_time='23:59'");
		Instant retry = Instant.parse("2026-12-02T16:01:00Z");
		assertEquals(Result.SETTLED, run(retry));
		assertEquals("2026-12-02", jdbc.queryForObject("SELECT charge_date FROM trade_holding_fee_charge", String.class));
		jdbc.update("INSERT INTO trade_inventory_fee_settlement VALUES (1,'2026-12-04','USD',-1,-1)");
		run(retry.plusSeconds(172800));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM trade_holding_fee_charge", Integer.class));
	}

	@Test
	void failedChargeRollsBackAccrualAndDailyKey() {
		jdbc.execute("ALTER TABLE trade_holding_fee_charge ADD CONSTRAINT fail_charge CHECK(amount>=0)");
		assertThrows(DataAccessException.class, () -> run(cutoff));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM trade_inventory_fee_settlement", Integer.class));
		assertEquals(0, jdbc.queryForObject("SELECT interest_fees FROM trade_bag_order", BigDecimal.class).signum());
	}
}
