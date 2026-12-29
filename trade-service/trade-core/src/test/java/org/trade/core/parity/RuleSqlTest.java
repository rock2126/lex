package org.trade.core.parity;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.MybatisSqlSessionFactoryBuilder;

import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.Test;
import net.sf.jsqlparser.parser.CCJSqlParserUtil;
import org.trade.core.parity.mapper.AutomationRuleMapper;
import org.trade.core.parity.mapper.RoutingRuleMapper;
import org.trade.core.parity.mapper.LeverageRuleSetMapper;

class RuleSqlTest {
    @Test
    void ruleJoinsSurviveTheApplicationSqlParser() throws Exception {
        var config = new MybatisConfiguration();
        config.addMapper(RoutingRuleMapper.class);
        config.addMapper(AutomationRuleMapper.class);
        config.addMapper(LeverageRuleSetMapper.class);
        for (String name : java.util.List.of(
                RoutingRuleMapper.class.getName() + ".forClient",
                RoutingRuleMapper.class.getName() + ".gateway",
                AutomationRuleMapper.class.getName() + ".active",
                LeverageRuleSetMapper.class.getName() + ".forAccount")) {
            String sql = config.getMappedStatement(name).getBoundSql(null).getSql();
            assertNotNull(CCJSqlParserUtil.parse(sql));
        }
    }

    @Test
    void readsOnlyEnabledRulesInClientTenantAndRestrictsSource() throws Exception {
        String url = System.getenv("LEX_SQL_TEST_URL");
        assumeTrue(url != null);
        var db =
                new UnpooledDataSource(
                        "com.mysql.cj.jdbc.Driver",
                        url,
                        "root",
                        System.getenv("LEX_SQL_TEST_PASSWORD"));
        var config = new MybatisConfiguration();
        config.setEnvironment(new Environment("test", new JdbcTransactionFactory(), db));
        config.setMapUnderscoreToCamelCase(true);
        config.addMapper(RoutingRuleMapper.class);
        config.addMapper(AutomationRuleMapper.class);
        config.addMapper(LeverageRuleSetMapper.class);
        try (var session = new MybatisSqlSessionFactoryBuilder().build(config).openSession(false);
                var sql = session.getConnection().createStatement()) {
            try {
                sql.execute(
                        "INSERT INTO blade_user(id,tenant_id,is_deleted) VALUES"
                            + " (97001,'000000',0)");
                sql.execute(
                        """
INSERT INTO trade_routing_rule(id,tenant_id,name,enabled,action_type) VALUES
(71,'000000','off',0,'REJECT'), (72,'000000','on',1,'REJECT'), (73,'000001','other',1,'REJECT')
""");
                sql.execute(
                        """
INSERT INTO trade_automation_rule(id,tenant_id,name,enabled,trigger_event,condition_tree_json,actions_json)
SELECT id,tenant_id,name,enabled,'ACCOUNT_CREATED','{}','[]' FROM trade_routing_rule WHERE id IN (71,72,73)
""");
                sql.execute(
                        "INSERT INTO market_quote_source(name,code,quote_source_type,status)"
                            + " VALUES('fixture','fixture','onezero','1')");
                sql.execute(
                        """
INSERT INTO trade_lp_gateway(id,tenant_id,name,code,gateway_type,provider_type,order_types_json,account_group_wildcard,symbol_wildcard)
VALUES (77,'000000','fixture','fixture','TRADE','ONEZERO','["MARKET"]','Real/*','EUR*')
""");
                assertTrue(session.getMapper(LeverageRuleSetMapper.class).forAccount(97001L).isEmpty());
                var routes = session.getMapper(RoutingRuleMapper.class);
                var rules = session.getMapper(AutomationRuleMapper.class);
                var choices = routes.forClient(97001L);
                assertEquals(1, choices.size());
                assertEquals(72L, choices.get(0).getId());
                assertTrue(routes.forClient(97002L).isEmpty());
                var active = rules.active(97001L, "ACCOUNT_CREATED", "ACCOUNT_CREATED");
                assertEquals(1, active.size());
                assertEquals(72L, active.get(0).getId());
                assertEquals(
                        new RoutingRuleMapper.Gateway("fixture", "Real/*", "EUR*"),
                        routes.gateway("000000", "77"));
                assertNull(routes.gateway("000001", "77"));
                assertTrue(
                        rules.active(97001L, "ACCOUNT_DEPOSIT", "ACCOUNT_BALANCE_CHANGED")
                                .isEmpty());
            } finally {
                session.rollback(true);
            }
        }
    }
}
