package org.trade.core.api;

import org.junit.jupiter.api.Test;
import com.baomidou.mybatisplus.core.MybatisConfiguration;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.springblade.core.secure.utils.AuthUtil;
import org.trade.core.mapper.AccountMapper;
import org.trade.core.service.impl.AccountServiceImpl;
import org.trade.core.vo.save.AccountUpdateVO;
import org.trade.core.vo.search.AccountSearchVO;

import java.util.List;
import org.springblade.common.utils.I18nUtil;
import org.trade.core.entity.AccountEntity;
import org.trade.core.entity.AccountGroupEntity;
import org.trade.core.enums.AccountStatus;
import org.trade.core.enums.MoneyRecordsType;
import org.trade.core.service.IAccountGroupService;
import org.trade.core.service.IAccountService;
import org.trade.core.serviceUtils.ICommonService;
import org.trade.core.vo.save.AccountCreateVO;
import org.trade.core.vo.save.HandRechargeVO;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

public class AccountManagementTest {
    public static int findInSet(String value, String csv) {
        return csv == null ? 0 : List.of(csv.split(",")).indexOf(value) + 1;
    }
    private final IAccountService accounts = mock(IAccountService.class);
    private final IAccountGroupService groups = mock(IAccountGroupService.class);
    private final ICommonService scope = mock(ICommonService.class);
    private final AccountApiController api = new AccountApiController(null, null, accounts, groups, null, scope, null, null);

    @Test void wrongOwnerCannotOpenAccount() {
        try (var ignored = mockStatic(I18nUtil.class)) {
            assertThrows(IllegalArgumentException.class, () -> api.save(new AccountCreateVO(7L, 2L, "Test", null)));
            verifyNoInteractions(accounts);
        }
    }

    @Test void successfulOpeningReturnsTheExactAccountId() {
        var input = new AccountCreateVO(7L, 2L, " Test ", null);
        var account = new AccountEntity();
        account.setId(9007199254740993L);
        when(scope.operateClientAuth(7L)).thenReturn(true);
        when(accounts.openAccount(input)).thenReturn(account);
        try (var ignored = mockStatic(I18nUtil.class)) {
            assertEquals("9007199254740993", api.save(input).getData());
            assertEquals("Test", input.getName());
        }
    }

    @Test void invalidAdjustmentsStopBeforePosting() {
        var row = new AccountEntity();
        row.setClientId(7L);
        row.setStatus(AccountStatus.DISABLED);
        when(accounts.getAccount(8L)).thenReturn(row);
        when(scope.operateClientAuth(7L)).thenReturn(true);
        var input = new HandRechargeVO();
        input.setAccountId(8L);
        input.setType(MoneyRecordsType.DEPOSIT);
        input.setMoney(BigDecimal.ONE);
        input.setRemark("test");
        try (var ignored = mockStatic(I18nUtil.class); var auth = mockStatic(AuthUtil.class)) {
            auth.when(AuthUtil::getUserRole).thenReturn("ordinary");
            assertThrows(IllegalArgumentException.class, () -> api.recharge(input));
            row.setStatus(AccountStatus.ENABLE);
            input.setMoney(BigDecimal.ONE.negate());
            assertThrows(IllegalArgumentException.class, () -> api.recharge(input));
            input.setType(MoneyRecordsType.PROFIT);
            assertThrows(IllegalArgumentException.class, () -> api.recharge(input));
            input.setType(MoneyRecordsType.WITHDRAWAL);
            input.setMoney(BigDecimal.ZERO);
            assertThrows(IllegalArgumentException.class, () -> api.recharge(input));
            input.setMoney(new BigDecimal("-0.01"));
            auth.when(AuthUtil::getUserRole).thenReturn("client");
            assertThrows(IllegalArgumentException.class, () -> api.recharge(input));
            verify(accounts, never()).adjustBalance(any(), any());
            auth.when(AuthUtil::getUserRole).thenReturn("ordinary");
            when(accounts.adjustBalance(input, 7L))
                .thenReturn(new IAccountService.BalanceAdjustment(MoneyRecordsType.WITHDRAWAL, null));
            assertTrue(api.recharge(input).isSuccess());
            verify(accounts).adjustBalance(input, 7L);
        }
    }

    @Test void accountScopeAndFiltersUseTheActualMapper() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver", "jdbc:h2:mem:crmAccounts;MODE=MySQL", "sa", "");
        var config = new MybatisConfiguration(new Environment("test", new JdbcTransactionFactory(), source));
        config.setMapUnderscoreToCamelCase(true);
        String resource = "org/trade/core/mapper/AccountMapper.xml";
        try (var stream = getClass().getClassLoader().getResourceAsStream(resource)) {
            new XMLMapperBuilder(stream, config, resource, config.getSqlFragments()).parse();
        }
        try (var session = new SqlSessionFactoryBuilder().build(config).openSession();
             var stmt = session.getConnection().createStatement();
             var auth = mockStatic(AuthUtil.class);
             var ignored = mockStatic(I18nUtil.class)) {
            auth.when(AuthUtil::getTenantId).thenReturn("test");
            stmt.execute("create table blade_user(id bigint, tenant_id varchar, user_type int, status int, is_deleted int, name varchar, real_name varchar, account varchar)");
            stmt.execute("insert into blade_user values (7,'test',3,1,0,'A','A','A'),(8,'test',3,0,0,'B','B','B'),(9,'other',3,1,0,'C','C','C')");
            stmt.execute("CREATE ALIAS FIND_IN_SET FOR \"org.trade.core.api.AccountManagementTest.findInSet\"");
            stmt.execute("create table crm_client(id bigint, client_group_id bigint)");
            stmt.execute("create table crm_client_group(id bigint,tenant_id varchar,is_deleted int,account_group_id varchar)");
            stmt.execute("insert into crm_client_group values(11,'test',0,'2,3')");
            stmt.execute("create table payment_deposit_order(trade_account_id bigint,is_deleted int,status int)");
            stmt.execute("create table payment_withdrawal_order(trade_account_id bigint,is_deleted int,status int)");
            stmt.execute("create table crm_client_closure(client_id bigint,tenant_id varchar,state varchar)");
            stmt.execute("insert into crm_client values (7,11),(8,11),(9,11)");
            stmt.execute("create table trade_account(id bigint, client_id bigint, account_group_id bigint, status varchar, is_deleted int, currency_unit varchar, money decimal(24,8), create_time timestamp)");
            stmt.execute("insert into trade_account values (101,7,2,'1',0,'USD',1.23,current_timestamp),(102,7,2,'2',0,'USD',1.23,current_timestamp),(103,9,2,'1',0,'USD',1.23,current_timestamp)");
            stmt.execute("create table trade_account_group(id bigint, is_deleted int,status varchar,currency_unit varchar, currency_decimal int, group_code varchar, group_name varchar, fund_transfer varchar, order_mode varchar, enable_isolated int, is_simulate int, add_advance_charge int, compel_close_ratio int, enable_connect int, enable_trade int)");
            stmt.execute("create table trade_orders(trade_account_id bigint, create_time timestamp, update_time timestamp, finish_time timestamp, create_reason varchar, status varchar)");
            stmt.execute("create table trade_bag_order(trade_account_id bigint, status varchar, profit decimal)");
            stmt.execute("insert into trade_account_group (id,is_deleted,status,currency_unit,is_simulate) values(2,0,'1','USD',0),(3,0,'0','USD',0),(4,0,'1','USD',0)");
            stmt.execute("alter table blade_user add (last_login_address varchar, phone_area_code varchar, phone varchar, email varchar)");
            stmt.execute("update blade_user set last_login_address = '日本 东京 运营商' where id = 7");
            stmt.execute("alter table crm_client add country varchar");
            stmt.execute("update crm_client set country = '中国' where id = 7");
            var mapper = session.getMapper(AccountMapper.class);
            assertFalse(mapper.closureBlocked(101L));
            stmt.execute("insert into payment_withdrawal_order values(101,0,5)");
            session.clearCache();
            assertTrue(mapper.closureBlocked(101L));
            assertFalse(mapper.closureBlocked(102L));
            assertEquals(2, mapper.openingGroups(7L,"test").get(0).getId());
            assertEquals(1, mapper.openingGroups(7L,"test").size());
            assertEquals(3, mapper.lockOpeningClient(7L, "test"));
            stmt.execute("insert into crm_client_closure values (7,'test','PENDING')");
            session.clearCache();
            assertNull(mapper.lockOpeningClient(7L, "test"));
            assertTrue(mapper.openingGroups(7L, "test").isEmpty());
            stmt.execute("update crm_client_closure set state='REVOKED'");
            session.clearCache();
            assertEquals(3, mapper.lockOpeningClient(7L, "test"));
            assertNull(mapper.lockOpeningClient(8L, "test"));
            assertNull(mapper.lockOpeningClient(9L, "test"));
            assertNull(mapper.lockManagedAccount(101L, 8L, "test"));
            assertNull(mapper.lockManagedAccount(103L, 9L, "test"));
            var service = new AccountServiceImpl() {{ baseMapper = mapper; }};
            assertThrows(IllegalArgumentException.class, () -> service.openAccount(new AccountCreateVO(8L, 2L, "Test", null)));
            var update = new AccountUpdateVO();
            update.setId(102L);
            update.setStatus(AccountStatus.ENABLE);
            assertThrows(IllegalArgumentException.class, () -> service.updateManagedAccount(update, 7L));
            var query = new AccountSearchVO();
            query.setNewestFirst(true);
            query.setCurrencies(List.of("USD", "GBP"));
            query.setStatuses(List.of(AccountStatus.ENABLE));
            query.setGroupIds(List.of(2L));
            query.setNoPositions(true);
            query.setMinBalance(new BigDecimal("1.23000000"));
            var rows = mapper.selectAccountPage(null, query, null, "test");
            assertEquals(List.of(101L), rows.stream().map(AccountEntity::getId).toList());
            assertEquals(rows.get(0).getCreateTime(), rows.get(0).getLastTradeTime());
            assertEquals("日本", rows.get(0).getLastLoginCountry());
            assertEquals("中国", rows.get(0).getCountry());
            var detail = service.getAccountDetail(101L);
            assertNull(detail.getLastLoginCountry());
            assertNull(detail.getCountry());

            auth.when(AuthUtil::getUserRole).thenReturn("administrator");
            auth.when(AuthUtil::getUserId).thenReturn(901L);
            var controller = new AccountApiController(null, null, service, groups, null, scope, null, null);
            when(scope.operateClientAuth(7L)).thenReturn(true);
            when(groups.getAccountGroup(2L)).thenReturn(new AccountGroupEntity());
            stmt.execute("update trade_account_group set is_simulate=1 where id=2");
            stmt.execute("update trade_account set create_time='2025-01-01 01:00:00' where id=101");
            stmt.execute("insert into trade_orders values "
                + "(101,'2025-01-01 02:00:00','2025-01-01 03:00:00',null,'10','30'),"
                + "(101,'2025-01-01 04:00:00',null,'2025-01-01 05:00:00','10','10'),"
                + "(101,'2025-01-01 06:00:00',null,null,'10','40'),"
                + "(102,'2025-01-01 07:00:00',null,null,'10','10')");
            session.clearCache();
            var overview = controller.detail(101L).getData();
            assertTrue(overview.getIsSimulate());
            assertEquals(java.sql.Timestamp.valueOf("2025-01-01 05:00:00").getTime(), overview.getLastTradeTime().getTime());
            assertEquals(overview.getLastTradeTime(), mapper.selectAccountPage(null, query, null, "test").get(0).getLastTradeTime());
            assertNull(overview.getUserEmail());
            assertNull(overview.getUserPhone());
            stmt.execute("update blade_user set last_login_address = '127.0.0.1' where id = 7");
            session.clearCache();
            var withoutLocation = mapper.selectAccountPage(null, query, null, "test").get(0);
            assertNull(withoutLocation.getLastLoginCountry());
            assertEquals("中国", withoutLocation.getCountry());
            stmt.execute("insert into trade_orders values (101,current_timestamp,current_timestamp,'2025-06-01 10:00:00','60','10'),(101,current_timestamp,current_timestamp,'2025-06-02 10:00:00','60','10')");
            query.setStoppedOut(true);
            var stopped = mapper.selectAccountPage(null, query, null, "test");
            assertEquals(1, stopped.size());
            assertEquals(java.sql.Timestamp.valueOf("2025-06-02 10:00:00").getTime(), stopped.get(0).getLastStopOutTime().getTime());
            stmt.execute("insert into trade_bag_order values(101,'10',0)");
            session.clearCache();
            assertTrue(mapper.selectAccountPage(null, query, null, "test").isEmpty());
        }
    }
}
