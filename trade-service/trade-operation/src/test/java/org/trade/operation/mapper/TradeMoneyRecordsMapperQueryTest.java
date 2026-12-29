package org.trade.operation.mapper;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.MybatisSqlSessionFactoryBuilder;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.trade.operation.dto.DepositOrderDetailReqDTO;
import org.trade.operation.dto.DepositOrderReqDTO;
import org.trade.operation.dto.WithdrawalOrderDetailReqDTO;
import org.trade.operation.dto.WithdrawalOrderReqDTO;
import org.trade.operation.vo.DepositOrderCPageVO;
import org.trade.operation.vo.WithdrawalOrderCPageVO;
import org.trade.payment.enums.DOrdrderSatusEnum;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TradeMoneyRecordsMapperQueryTest {
	private SqlSession session;
	private TradeMoneyRecordsMapper mapper;

	@BeforeEach
	void setup() throws Exception {
		var dataSource = new UnpooledDataSource("org.h2.Driver", "jdbc:h2:mem:;MODE=MySQL", "sa", "");
		var config = new MybatisConfiguration();
		config.setEnvironment(new Environment("test", new JdbcTransactionFactory(), dataSource));
		config.addMapper(TradeMoneyRecordsMapper.class);
		session = new MybatisSqlSessionFactoryBuilder().build(config).openSession();
		mapper = session.getMapper(TradeMoneyRecordsMapper.class);
		try (var sql = session.getConnection().createStatement()) {
			sql.execute("""
				CREATE TABLE blade_user (id BIGINT PRIMARY KEY, account VARCHAR);
				INSERT INTO blade_user VALUES (1,'A'), (2,'B');
				CREATE TABLE crm_client (id BIGINT, first_name VARCHAR, last_name VARCHAR);
				CREATE TABLE operation_channel_relayion (client_id BIGINT, channel_id BIGINT);
				INSERT INTO operation_channel_relayion VALUES (1,11), (1,11), (2,22);
				CREATE TABLE payment_deposit_order (
					id BIGINT, user_id BIGINT, account VARCHAR, trade_account_id BIGINT, order_no VARCHAR,
					status INT, base_order_amount DECIMAL, base_receipt_amount DECIMAL, is_deleted INT,
					channel_type VARCHAR DEFAULT 'bank', channel_name VARCHAR DEFAULT 'bank', channel_no VARCHAR,
					channel_no_value VARCHAR, base_currency VARCHAR, create_time TIMESTAMP DEFAULT '2026-01-01',
					receipt_time TIMESTAMP DEFAULT '2026-01-01');
				INSERT INTO payment_deposit_order
					(id,user_id,account,trade_account_id,order_no,status,base_order_amount,base_receipt_amount,is_deleted)
					VALUES (1,1,'A',10,'pay-205',2,100,99,0), (2,1,'A',10,'206',1,100,0,0),
					       (3,2,'B',20,'207',3,100,0,0), (4,2,'B',20,'208',2,120,120,1);
				CREATE TABLE trade_money_records (
					id BIGINT, user_id BIGINT, account_id BIGINT, order_no VARCHAR, type INT, money DECIMAL,
					operation_user VARCHAR, new_balance DECIMAL, create_time TIMESTAMP DEFAULT '2026-01-02');
				INSERT INTO trade_money_records (id,user_id,account_id,order_no,type,money,operation_user)
					VALUES (101,1,10,'pay-205',10,99,'payment'), (102,2,20,NULL,10,80,'admin'),
					       (103,1,10,NULL,20,-20,'admin'), (104,2,20,NULL,20,-60,'admin');
				CREATE TABLE payment_withdrawal_order (
					id BIGINT, user_id BIGINT, account VARCHAR, trade_account_id BIGINT, order_no VARCHAR,
					status INT, base_order_amount DECIMAL, is_deleted INT DEFAULT 0, channel_id BIGINT DEFAULT 99,
					channel_type VARCHAR DEFAULT 'bank', channel_name VARCHAR DEFAULT 'bank', channel_no VARCHAR,
					channel_order_no VARCHAR, base_currency VARCHAR, address VARCHAR, balance DECIMAL,
					base_handling_fee DECIMAL, base_receipt_amount DECIMAL, order_amount DECIMAL,
					create_time TIMESTAMP DEFAULT '2026-01-01', receipt_time TIMESTAMP);
				INSERT INTO payment_withdrawal_order (id,user_id,account,trade_account_id,order_no,status,base_order_amount)
					VALUES (1,1,'A',10,'301',3,100), (2,2,'B',20,'302',3,200), (3,2,'B',20,'303',4,50);
				""");
		}
	}

	@AfterEach
	void close() {
		session.close();
	}

	@Test
	void depositFiltersApplyToBusinessOrdersIncludingStandaloneBalances() {
		var dto = new DepositOrderReqDTO();
		assertEquals(4, mapper.selectDepositUerOrderPage(null, dto).size());
		dto.setStatus(DOrdrderSatusEnum.SUCCESS);
		assertEquals(List.of("102", "pay-205"), mapper.selectDepositUerOrderPage(null, dto).stream()
			.map(DepositOrderCPageVO::getOrderNo).toList());
		dto.setStatus(DOrdrderSatusEnum.WAIT);
		assertEquals(List.of("206"), mapper.selectDepositUerOrderPage(null, dto).stream()
			.map(DepositOrderCPageVO::getOrderNo).toList());
		dto.setStatus(DOrdrderSatusEnum.FAIL);
		dto.setChannelType("balance");
		assertTrue(mapper.selectDepositUerOrderPage(null, dto).isEmpty());
	}

	@Test
	void userChannelFiltersBothDepositSourcesWithoutMultiplyingOrders() {
		var dto = new DepositOrderDetailReqDTO();
		dto.setChannelId("11");
		var details = mapper.selectDepositOrderUserDetailPage(null, dto);
		assertEquals(1, details.size());
		assertEquals(2, details.get(0).getOrderQuantity());
		assertEquals(1, details.get(0).getSuccessOrderQuantity());
		assertEquals(new BigDecimal("99"), details.get(0).getMoney());
		dto.setChannelId("22");
		assertEquals(2, mapper.selectDepositOrderUserDetailPage(null, dto).size());
		dto.setChannelType("balance");
		var balances = mapper.selectDepositOrderUserDetailPage(null, dto);
		assertEquals(1, balances.size());
		assertEquals(new BigDecimal("80"), balances.get(0).getMoney());
		dto.setChannelType(null);
		dto.setChannelId("-1");
		assertTrue(mapper.selectDepositOrderUserDetailPage(null, dto).isEmpty());
	}

	@Test
	void onlyMatchingPaymentPostingsAreExcludedFromBalanceOrders() throws Exception {
		try (var sql = session.getConnection().createStatement()) {
			sql.execute("""
				INSERT INTO trade_money_records (id,user_id,account_id,order_no,type,money,operation_user)
					VALUES (105,2,10,'pay-205',10,50,'payment'), (106,1,11,'pay-205',10,50,'payment'),
					       (107,1,10,'pay-205',10,50,'admin'), (108,2,20,'208',10,120,'payment')
				""");
		}
		var dto = new DepositOrderReqDTO();
		dto.setChannelType("balance");
		assertEquals(List.of("102", "105", "106", "107", "108"), mapper.selectDepositUerOrderPage(null, dto)
			.stream().map(DepositOrderCPageVO::getOrderNo).sorted().toList());
		dto.setUserId(1L);
		dto.setIsFirst(1);
		assertTrue(mapper.selectDepositUerOrderPage(null, dto).isEmpty());
	}

	@Test
	void withdrawalTotalsBelongToTheOuterUser() {
		var dto = new WithdrawalOrderDetailReqDTO();
		dto.setChannelType("bank");
		var rows = mapper.selectWithdrawalOrderDetailPage(null, dto);
		assertEquals(2, rows.size());
		for (var row : rows) {
			assertEquals(row.getUserId() == 1 ? 1L : 2L, row.getOrderQuantity());
			assertEquals(1, row.getSuccessOrderQuantity());
			assertEquals(row.getUserId() == 1 ? new BigDecimal("100") : new BigDecimal("200"), row.getTotalWithdrawalAmount());
		}
	}

	@Test
	void withdrawalFilterUsesRegistrationChannelForPaymentsAndBalances() {
		var dto = new WithdrawalOrderDetailReqDTO();
		dto.setChannelId(11L);
		var rows = mapper.selectWithdrawalOrderDetailPage(null, dto);
		assertEquals(2, rows.size());
		assertTrue(rows.stream().allMatch(r -> r.getUserId() == 1));
		dto.setChannelId(-1L);
		assertTrue(mapper.selectWithdrawalOrderDetailPage(null, dto).isEmpty());
	}

	@Test
	void withdrawalOrdersReturnTheirOwnUsersAndAccounts() {
		var dto = new WithdrawalOrderReqDTO();
		dto.setChannelType("balance");
		var orders = mapper.selectWithdrawalOrderCPage(null, dto);
		assertEquals(Map.of(1L, "A", 2L, "B"), orders.stream().collect(Collectors.toMap(
			WithdrawalOrderCPageVO::getUserId, WithdrawalOrderCPageVO::getAccount)));
		dto.setChannelId(11L);
		assertEquals(List.of("A"), mapper.selectWithdrawalOrderCPage(null, dto).stream()
			.map(WithdrawalOrderCPageVO::getAccount).toList());
		dto.setChannelId(null);
		dto.setChannelType("bank");
		dto.setUserId(2L);
		assertEquals(2L, mapper.selectWithdrawalOrderCPage(null, dto).get(0).getUserId());
	}
}
