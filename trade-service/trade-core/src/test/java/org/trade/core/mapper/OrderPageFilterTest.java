package org.trade.core.mapper;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.BeanWrapperImpl;
import org.springframework.beans.MutablePropertyValues;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.validation.DataBinder;
import org.trade.core.vo.search.BagOrderSearchVO;
import org.trade.core.vo.search.OrdersSearchVO;
import org.trade.core.vo.search.TradeRecordsSearchVO;

import java.beans.Introspector;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class OrderPageFilterTest {
	@ParameterizedTest
	@ValueSource(classes = {OrdersSearchVO.class, BagOrderSearchVO.class, TradeRecordsSearchVO.class})
	void filtersByGroupAndContactAndReturnsGroupLabels(Class<?> searchType) throws Exception {
		String kind = searchType.getSimpleName().replace("SearchVO", "");
		var config = new MybatisConfiguration();
		var source = new DriverManagerDataSource("jdbc:h2:mem:;MODE=MySQL", "sa", "");
		config.setEnvironment(new Environment("test", new JdbcTransactionFactory(), source));
		String resource = "org/trade/core/mapper/" + kind + "Mapper.xml";
		try (var xml = getClass().getClassLoader().getResourceAsStream(resource)) {
			assertNotNull(xml);
			new XMLMapperBuilder(xml, config, resource, config.getSqlFragments()).parse();
		}
		try (var session = new SqlSessionFactoryBuilder().build(config).openSession();
			 var sql = session.getConnection().createStatement()) {
			sql.execute("""
				CREATE TABLE trade_account_group (id BIGINT, group_name VARCHAR, group_code VARCHAR, is_simulate BOOLEAN,
					add_advance_charge INT, compel_close_ratio INT);
				INSERT INTO trade_account_group VALUES (9007199254740992, 'Alpha', 'A', TRUE, 1, 2),
					(9007199254740993, 'Beta', 'B', TRUE, 1, 2);
				CREATE TABLE trade_account (id BIGINT, name VARCHAR, client_id BIGINT, account_group_id BIGINT);
				INSERT INTO trade_account VALUES (1, 'one', 1, 9007199254740992), (2, 'two', 2, 9007199254740993);
				CREATE TABLE blade_user (id BIGINT, account VARCHAR, name VARCHAR, email VARCHAR, phone VARCHAR);
				INSERT INTO blade_user VALUES (1, 'a', 'A', 'a@example.test', '100'), (2, 'b', 'B', 'b@example.test', '200');
				CREATE TABLE crm_client (id BIGINT);
				CREATE TABLE trade_symbols (symbol VARCHAR, sub_symbol VARCHAR, symbol_decimal INT, img_url VARCHAR, alias VARCHAR);
				CREATE TABLE trade_bag_order (id BIGINT, trade_account_id BIGINT, symbol VARCHAR, create_time TIMESTAMP, margin_type INT);
				INSERT INTO trade_bag_order VALUES (1, 1, 'USD', NOW(), NULL), (2, 2, 'USD', NOW(), NULL);
				CREATE TABLE trade_orders AS SELECT * FROM trade_bag_order;
				CREATE TABLE trade_records AS SELECT id, trade_account_id, symbol, create_time, id AS bag_order_id FROM trade_bag_order;
				""");

			String statement = "org.trade.core.mapper." + kind + "Mapper.select" + kind + "Page";
			Object search = searchType.getConstructor().newInstance();
			var params = Map.of(Introspector.decapitalize(kind) + "Search", search);
			assertEquals(2, session.selectList(statement, params).size());

			var binder = new DataBinder(search);
			binder.bind(new MutablePropertyValues(Map.of("accountGroupId", "9007199254740993", "isSimulate", "true")));
			var rows = session.selectList(statement, params);
			assertEquals(1, rows.size());
			var row = new BeanWrapperImpl(rows.get(0));
			assertEquals(2L, row.getPropertyValue("accountId"));
			assertEquals("Beta", row.getPropertyValue("groupName"));
			assertEquals("B", row.getPropertyValue("groupCode"));

			binder.bind(new MutablePropertyValues(Map.of("emailOrPhone", "a@example.test")));
			assertEquals(0, session.selectList(statement, params).size());
			binder.bind(new MutablePropertyValues(Map.of("emailOrPhone", "200")));
			assertEquals(1, session.selectList(statement, params).size());
			binder.bind(new MutablePropertyValues(Map.of("isSimulate", "false")));
			assertEquals(0, session.selectList(statement, params).size());
		}
	}
}
