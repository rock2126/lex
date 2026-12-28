package org.trade.payment.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.trade.payment.dto.FundingQuery;
import org.trade.payment.mapper.FundingMapper;
import org.trade.payment.mapper.FundingMapper.Scope;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

public class FundingReportTest {
	public static int findInSet(String value, String list) {
		return List.of(list.split(",")).indexOf(value) + 1;
	}

	private final FundingQuery query = new FundingQuery();
	private final Scope scope = new Scope(9L, "A", false);
	private SqlSession session;
	private FundingMapper mapper;

	@BeforeEach
	void setup() throws Exception {
		var source = new JdbcDataSource();
		source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL");
		var config = new MybatisConfiguration();
		config.setEnvironment(new Environment("fixture", new JdbcTransactionFactory(), source));
		String resource = "org/trade/payment/mapper/FundingMapper.xml";
		try (var xml = getClass().getClassLoader().getResourceAsStream(resource)) {
			new XMLMapperBuilder(xml, config, resource, config.getSqlFragments()).parse();
		}
		session = new SqlSessionFactoryBuilder().build(config).openSession();
		mapper = session.getMapper(FundingMapper.class);
		try (var sql = session.getConnection().createStatement()) {
			sql.execute("""
				CREATE ALIAS FIND_IN_SET FOR "org.trade.payment.service.FundingReportTest.findInSet";
				CREATE TABLE blade_user (id BIGINT, tenant_id VARCHAR, is_deleted INT, status INT, account VARCHAR);
				CREATE TABLE crm_manager (id BIGINT, client_group VARCHAR);
				CREATE TABLE crm_client (id BIGINT, client_group_id BIGINT);
				CREATE TABLE trade_account_group (id BIGINT, group_name VARCHAR, is_deleted INT);
				CREATE TABLE trade_account (id BIGINT, client_id BIGINT, account_group_id BIGINT, currency_unit VARCHAR, is_deleted INT);
				CREATE TABLE payment_deposit_order (trade_account_id BIGINT, user_id BIGINT, order_no VARCHAR, base_currency VARCHAR,
					receipt_time TIMESTAMP, base_receipt_amount DECIMAL(24,8), status INT, is_deleted INT);
				CREATE TABLE payment_withdrawal_order (trade_account_id BIGINT, user_id BIGINT, order_no VARCHAR, base_currency VARCHAR,
					receipt_time TIMESTAMP, base_order_amount DECIMAL(24,8), status INT, is_deleted INT, funds_status INT);
				CREATE TABLE trade_money_records (id BIGINT, account_id BIGINT, user_id BIGINT, type VARCHAR, money DECIMAL(24,8),
					new_balance DECIMAL(24,8), operation_user VARCHAR, order_no VARCHAR, create_time TIMESTAMP);
				INSERT INTO blade_user VALUES (9,'A',0,1,'manager'),(1,'A',0,1,'a'),(2,'A',0,1,'b'),(3,'B',0,1,'c');
				INSERT INTO crm_manager VALUES (9,'7,8');
				INSERT INTO crm_client VALUES (1,8),(2,9),(3,8);
				INSERT INTO trade_account_group VALUES (10,'one',0),(20,'two',0),(30,'three',0);
				INSERT INTO trade_account VALUES (100,1,10,'USD',0),(101,1,10,'USD',0),(200,2,20,'USD',0),(300,3,30,'USD',0);
				INSERT INTO payment_deposit_order VALUES
				(100,1,'a','USD','2026-01-04',600.00000001,2,0),(100,1,'b','USD','2026-01-05',400,2,0),
				(101,1,'c','USD','2026-01-05 23:59:59.987',10,2,0),(101,1,'d','USD','2026-01-06',11,2,0),
				(101,1,'e','EUR','2026-01-05',12,2,0),(101,2,'f','USD','2026-01-05',99,2,0),
				(200,2,'g','USD','2026-01-05',99,2,0),(300,3,'h','USD','2026-01-05',99,2,0),
				(100,1,'i','USD','2026-01-05',99,1,0),(100,1,'j','USD','2026-01-05',99,2,1);
				INSERT INTO payment_withdrawal_order VALUES
				(100,1,'k','USD','2026-01-04',5,3,0,1),(100,1,'l','USD','2026-01-04',99,3,0,0),
				(100,1,'m','USD','2026-01-04',99,4,0,1);
				INSERT INTO trade_money_records VALUES
				(9007199254740993,100,1,'20',-5,595.00000001,'system','k','2026-01-04'),
				(2,101,1,'10',10,20,'a','c','2026-01-05'),(3,300,3,'10',99,99,'c','h','2026-01-04'),
				(4,200,2,'10',99,99,'b','g','2026-01-04'),(5,101,2,'10',99,99,'b','g','2026-01-04'),
				(6,101,null,'999',3,0,'system',null,'2026-01-04'),(7,101,null,'10',99,99,'system',null,'2026-01-04');
				""");
		}
		query.setStart(LocalDate.parse("2026-01-04"));
		query.setEnd(LocalDate.parse("2026-01-05"));
	}

	@AfterEach
	void close() {
		session.close();
	}

	@Test
	void scopesByManagerAndTenantAndRejectsMissingIdentity() {
		assertThrows(ServiceException.class, () -> FundingService.scope(null));
		var client = new BladeUser();
		client.setTenantId("A");
		client.setUserId(9L);
		client.setRoleName("client,admin");
		assertThrows(ServiceException.class, () -> FundingService.scope(client));
		assertEquals(1, mapper.groups(scope).size());
		assertEquals(2, mapper.groups(new Scope(9L, "A", true)).size());
		assertTrue(mapper.groups(new Scope(9L, "B", true)).isEmpty());
		assertTrue(mapper.groups(new Scope(10L, "A", false)).isEmpty());
	}

	@Test
	void countsOnlyCompletedOwnedPaymentsAndKeepsCurrenciesSeparate() throws Exception {
		var totals = mapper.totals(scope, query);
		assertEquals(3, totals.size());
		assertEquals("EUR", totals.get(0).getCurrency());
		var usd = totals.get(1);
		assertEquals("1010.00000001", usd.getAmount().toPlainString());
		assertEquals("1021.00000001", usd.getLifetime().toPlainString());
		assertEquals(3, usd.getOrders());
		assertEquals(1, usd.getCustomers());
		assertEquals("5.00000000", totals.get(2).getAmount().toPlainString());
		assertTrue(new ObjectMapper().valueToTree(usd).get("amount").isTextual());
		query.setCurrency("USD");
		query.setGroups(List.of(10L));
		var distribution = mapper.distribution(scope, query);
		assertEquals(3, distribution.size());
		assertEquals(1, distribution.get(1).getAccounts());
		assertEquals(1, distribution.get(1).getBand());
		assertEquals("1000.00000001", distribution.get(1).getAmount().toPlainString());
		query.setGroups(List.of(20L));
		assertTrue(mapper.totals(scope, query).isEmpty());
	}

	@Test
	void naturalPeriodsCountOneCustomerAcrossMultipleAccounts() {
		query.setCurrency("USD");
		for (var period : FundingQuery.Period.values()) {
			query.setPeriod(period);
			var trend = mapper.trend(scope, query);
			assertEquals(period == FundingQuery.Period.DAY ? 3 : 2, trend.size(), period.name());
			trend.forEach(row -> assertEquals(1, row.getCustomers()));
		}
		query.setStart(query.getEnd().plusDays(1));
		assertFalse(query.isRangeValid());
	}

	@Test
	void filtersScopedLedgerByTypeAndExactStringId() {
		var entries = mapper.entries(new Page<>(), scope, query);
		assertEquals(3, entries.size());
		assertTrue(entries.stream().anyMatch(e -> "6".equals(e.getId())));
		assertEquals("customer", entries.get(0).getActor());
		query.setType("20");
		query.setKeyword("9007199254740993");
		var filtered = mapper.entries(new Page<>(), scope, query);
		assertEquals(1, filtered.size());
		assertEquals("9007199254740993", filtered.get(0).getId());
		assertEquals("595.00000001", filtered.get(0).getBalance().toPlainString());
		query.setKeyword("9007199254740992");
		assertTrue(mapper.entries(new Page<>(), scope, query).isEmpty());
	}
}
