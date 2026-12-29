package org.trade.core.api;

import com.alibaba.fastjson.JSON;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.*;
import org.springblade.common.constant.RabbitMqConstant;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.utils.SpringUtil;
import org.springblade.system.entity.User;
import org.springblade.system.feign.IUserClient;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.redis.core.RedisTemplate;
import org.trade.core.entity.AccountEntity;
import org.trade.core.entity.AccountGroupEntity;
import org.trade.core.entity.MoneyRecordsEntity;
import org.trade.core.enums.AccountStatus;
import org.trade.core.enums.MoneyRecordsType;
import org.trade.core.mapper.AccountMapper;
import org.trade.core.parity.service.AccountAutomation;
import org.trade.core.service.IAccountGroupService;
import org.trade.core.service.IAccountService;
import org.trade.core.service.IMoneyRecordsService;
import org.trade.core.service.impl.AccountServiceImpl;
import org.trade.core.serviceUtils.ICacheService;
import org.trade.core.serviceUtils.ICommonService;
import org.trade.core.vo.save.HandRechargeVO;
import org.trade.listener.feign.IOrderListenerClient;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ManualBalanceAdjustmentTest {
    private final AccountMapper mapper = mock(AccountMapper.class);
    @Mock IAccountGroupService groups;
    @Mock IMoneyRecordsService records;
    @Mock ICacheService cache;
    @Mock ICommonService scope;
    @Mock IOrderListenerClient listener;
    @Mock AccountAutomation automation;
    @Mock RabbitTemplate rabbit;
    @Mock IUserClient users;
    @Mock(answer = Answers.RETURNS_DEEP_STUBS) RedisTemplate redisTemplate;
    @Mock MockedStatic<I18nUtil> translations;
    @Mock MockedStatic<AuthUtil> auth;
    @Mock MockedStatic<SpringUtil> spring;
    @InjectMocks AccountServiceImpl service = new AccountServiceImpl() {{ baseMapper = mapper; }};
    private AutoCloseable mocks;
    private AccountApiController api;
    private final AccountEntity account = new AccountEntity();
    private final AccountGroupEntity group = new AccountGroupEntity();

    @BeforeEach void setup() throws Exception {
        mocks = MockitoAnnotations.openMocks(this);
        api = new AccountApiController(null, cache, service, groups, records, scope, null, listener);
        auth.when(AuthUtil::getUserRole).thenReturn("ordinary");
        auth.when(AuthUtil::getTenantId).thenReturn("test");
        auth.when(AuthUtil::getUserAccount).thenReturn("operator");
        spring.when(() -> SpringUtil.getBean(IAccountService.class)).thenReturn(mock(IAccountService.class));
        when(scope.operateClientAuth(7L)).thenReturn(true);
        account.setId(8L);
        account.setClientId(7L);
        account.setStatus(AccountStatus.ENABLE);
        account.setAccountGroupId(1L);
        when(cache.cacheAccount(8L)).thenReturn(JSON.toJSONString(account));
        account.setAccountGroupId(2L);
        account.setMoney(new BigDecimal("100.00"));
        account.setMargin(BigDecimal.TEN);
        account.setIsolatedMargin(BigDecimal.ONE);
        when(mapper.lockManagedAccount(8L, 7L, "test")).thenReturn(account);
        when(mapper.insertOrUpdate(account)).thenReturn(true);
        group.setIsSimulate(true);
        group.setCurrencyDecimal(2);
        when(groups.getById(2L)).thenReturn(group);
        when(records.save(any())).thenReturn(true);
        when(listener.accountProfit(8L)).thenReturn(R.data(new BigDecimal("-9.00")));
        var user = new User();
        user.setEmail("fixture@example.invalid");
        when(users.userInfoById(7L)).thenReturn(R.data(user));
        var smsOpen = AccountServiceImpl.class.getDeclaredField("smsOpen");
        smsOpen.setAccessible(true);
        smsOpen.set(service, true);
    }

    @AfterEach void close() throws Exception {
        mocks.close();
    }

    private void adjust(String amount) {
        var input = new HandRechargeVO();
        input.setAccountId(8L);
        input.setMoney(new BigDecimal(amount));
        input.setType(input.getMoney().signum() > 0 ? MoneyRecordsType.DEPOSIT : MoneyRecordsType.WITHDRAWAL);
        input.setRemark("test");
        assertTrue(api.recharge(input).isSuccess());
    }

    private MoneyRecordsEntity posting() {
        var row = ArgumentCaptor.forClass(MoneyRecordsEntity.class);
        verify(records).save(row.capture());
        return row.getValue();
    }

    @ParameterizedTest
    @CsvSource({"10.25,110.25", "-80.00,20.00"})
    void demoAdjustmentsOnlyChangeTheSignedBalance(String amount, String balance) {
        adjust(amount);
        var row = posting();
        assertAll(
            () -> assertEquals(MoneyRecordsType.BALANCE, row.getType()),
            () -> assertNull(row.getOrderNo()),
            () -> assertEquals(new BigDecimal(amount), row.getMoney()),
            () -> assertEquals(new BigDecimal("100.00"), row.getOldBalance()),
            () -> assertEquals(new BigDecimal(balance), row.getNewBalance()),
            () -> assertEquals(new BigDecimal(balance), account.getMoney()),
            () -> verifyNoInteractions(rabbit, users));
        verify(cache).clearAccount(8L);
    }

    @ParameterizedTest
    @CsvSource({"10.25,DEPOSIT", "-80.00,WITHDRAWAL"})
    void realAdjustmentsKeepNotificationsAndDepositReference(String amount, MoneyRecordsType type) {
        group.setIsSimulate(false);
        adjust(amount);
        var row = posting();
        assertEquals(type, row.getType());
        verify(rabbit).convertAndSend(eq(RabbitMqConstant.MESSAGE_SEND_TEMPLATE_QUEUE), anyString());
        verify(rabbit).convertAndSend(eq(RabbitMqConstant.EMAIL_SEND_EMAIL_QUEUE), anyString());
        if (type == MoneyRecordsType.DEPOSIT) {
            assertTrue(row.getOrderNo().startsWith("manual:"));
            var event = ArgumentCaptor.forClass(String.class);
            verify(rabbit).convertAndSend(eq(RabbitMqConstant.FIRST_DEPOSIT_ACTIVITY_QUEUE), event.capture());
            assertEquals(row.getOrderNo(), JSON.parseObject(event.getValue()).getString("orderNo"));
        } else {
            assertNull(row.getOrderNo());
        }
        verifyNoMoreInteractions(rabbit);
    }

    @Test void rejectsInsufficientFundsAndUnavailableProfitBeforePosting() {
        assertThrows(IllegalArgumentException.class, () -> adjust("-80.01"));
        when(listener.accountProfit(8L)).thenReturn(R.fail("unavailable"));
        assertThrows(IllegalArgumentException.class, () -> adjust("-1.00"));
        when(listener.accountProfit(8L)).thenReturn(null);
        assertThrows(IllegalArgumentException.class, () -> adjust("-1.00"));
        assertEquals(new BigDecimal("100.00"), account.getMoney());
        verifyNoInteractions(records, rabbit, users);
    }

    @Test void rejectsExcessPrecisionAndMissingGroupInformationBeforePosting() {
        assertThrows(IllegalArgumentException.class, () -> adjust("0.001"));
        group.setIsSimulate(null);
        assertThrows(IllegalArgumentException.class, () -> adjust("1.00"));
        when(groups.getById(2L)).thenReturn(null);
        assertThrows(IllegalArgumentException.class, () -> adjust("1.00"));
        assertEquals(new BigDecimal("100.00"), account.getMoney());
        verifyNoInteractions(records, rabbit, users);
    }
}
