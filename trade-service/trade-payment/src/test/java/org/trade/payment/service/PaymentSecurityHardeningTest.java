package org.trade.payment.service;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.rabbitmq.client.Channel;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.system.entity.User;
import org.springblade.system.feign.ISysClient;
import org.springblade.system.feign.IUserClient;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.trade.core.entity.AccountEntity;
import org.trade.core.feign.IAccountClient;
import org.trade.core.feign.IAccountGroupClient;
import org.trade.crm.entity.ClientEntity;
import org.trade.crm.feign.IClient;
import org.trade.payment.api.*;
import org.trade.payment.dto.DepositFillOrderAddDTO;
import org.trade.payment.dto.DepositOrderAddDTO;
import org.trade.payment.dto.DepositOrderReviewDTO;
import org.trade.payment.dto.WithdrawalOrderAddDTO;
import org.trade.payment.entity.*;
import org.trade.payment.enums.*;
import org.trade.payment.mapper.DepositFillOrderMapper;
import org.trade.payment.mapper.DepositOrderMapper;
import org.trade.payment.mapper.WithdrawalOrderMapper;
import org.trade.payment.mq.DelayMessageConsumer;
import org.trade.payment.service.impl.DepositFillOrderServiceImpl;
import org.trade.payment.service.impl.DepositOrderServiceImpl;
import org.trade.payment.service.impl.WithdrawalOrderServiceImpl;
import org.trade.payment.util.IpUtils;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.*;

class PaymentSecurityHardeningTest {

	@Test
	void allAdminPaymentControllersRequireNonClientAuthWhileKeepingWebhooksPublic() throws Exception {
		List<Class<?>> adminControllers = List.of(
			DepositOrderApiController.class,
			WithdrawalOrderApiController.class,
			DepositFillOrderApiController.class,
			ChannelConfigApiController.class,
			ExchangeRateApiController.class,
			ExchangeRateLogApiController.class,
			ReceiveResourceApiController.class,
			PaymentReportApiController.class
		);
		for (Class<?> controller : adminControllers) {
			PreAuth preAuth = controller.getAnnotation(PreAuth.class);
			assertNotNull(preAuth, controller.getSimpleName() + " must declare @PreAuth");
			assertTrue(preAuth.value().contains("!hasAnyRole('client', 'agent')"),
				controller.getSimpleName() + " must deny client/agent roles");
		}

		// Cregis webhooks must stay public at controller level; debug endpoints must require admin
		assertNull(CallbackLogApiController.class.getAnnotation(PreAuth.class));
		assertNull(CallbackLogApiController.class.getMethod("withdrawal", java.util.Map.class, HttpServletRequest.class).getAnnotation(PreAuth.class));
		assertNull(CallbackLogApiController.class.getMethod("recharge", java.util.Map.class, HttpServletRequest.class).getAnnotation(PreAuth.class));
		assertNotNull(CallbackLogApiController.class.getMethod("test").getAnnotation(PreAuth.class));
		assertNotNull(CallbackLogApiController.class.getMethod("push", org.trade.payment.dto.PushDTO.class).getAnnotation(PreAuth.class));
	}

	@Test
	void ipUtilsPreventsXffLeftmostSpoofingAndPrefersTrustedRealIp() {
		// 1. Behind Nginx (172.36.0.10): attacker prepends spoofed whitelist IP in XFF; X-Real-IP holds real attacker IP
		HttpServletRequest behindProxy = mock(HttpServletRequest.class);
		when(behindProxy.getRemoteAddr()).thenReturn("172.36.0.10");
		when(behindProxy.getHeader("X-Real-IP")).thenReturn("198.51.100.99");
		when(behindProxy.getHeader("X-Forwarded-For")).thenReturn("203.0.113.5, 198.51.100.99");
		assertEquals("198.51.100.99", IpUtils.getClientIp(behindProxy));

		// 2. Direct public connection: ignore both X-Real-IP and XFF
		HttpServletRequest directPublic = mock(HttpServletRequest.class);
		when(directPublic.getRemoteAddr()).thenReturn("198.51.100.88");
		when(directPublic.getHeader("X-Real-IP")).thenReturn("203.0.113.5");
		when(directPublic.getHeader("X-Forwarded-For")).thenReturn("203.0.113.5");
		assertEquals("198.51.100.88", IpUtils.getClientIp(directPublic));

		// 3. Behind proxy with XFF only (no X-Real-IP): use rightmost non-proxy hop, not spoofed leftmost
		HttpServletRequest xffOnly = mock(HttpServletRequest.class);
		when(xffOnly.getRemoteAddr()).thenReturn("172.36.0.10");
		when(xffOnly.getHeader("X-Real-IP")).thenReturn(null);
		when(xffOnly.getHeader("X-Forwarded-For")).thenReturn("203.0.113.5, 198.51.100.77");
		assertEquals("198.51.100.77", IpUtils.getClientIp(xffOnly));
	}

	@Test
	void withdrawalOrderDetailBlocksIdorAndMissingOrder() throws Exception {
		var service = new WithdrawalOrderServiceImpl();
		var mapper = mock(WithdrawalOrderMapper.class);
		var otherUserOrder = new WithdrawalOrderEntity();
		otherUserOrder.setId(55L);
		otherUserOrder.setUserId(999L);
		when(mapper.selectById(55L)).thenReturn(otherUserOrder);
		when(mapper.selectById(99L)).thenReturn(null);
		PaymentSafetyTest.inject(service, "baseMapper", mapper);

		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(1L);
			assertThrows(IllegalArgumentException.class, () -> service.getOrderDetail(55L));
			assertThrows(IllegalArgumentException.class, () -> service.getOrderDetail(99L));

			otherUserOrder.setUserId(1L);
			otherUserOrder.setOrderNo("W-OK");
			var detail = service.getOrderDetail(55L);
			assertEquals("W-OK", detail.getOrderNo());
		}
	}

	@Test
	void depositAndWithdrawalRejectSimulatedAccountGroups() throws Exception {
		var depositService = new DepositOrderServiceImpl();
		var accounts = mock(IAccountClient.class);
		var account = new AccountEntity();
		account.setId(10L);
		account.setClientId(1L);
		account.setAccountGroupId(6L);
		account.setMoney(new BigDecimal("10000"));
		when(accounts.getAccount(10L)).thenReturn(R.data(account));

		var channels = mock(IChannelConfigService.class);
		var channel = PaymentSafetyTest.channel();
		channel.setPaymentType(ChanelPaymentTypeEnum.CHAIN);
		channel.setExchangeRateId(3L);
		channel.setSingleAmountMin(BigDecimal.ONE);
		channel.setSingleAmountMax(new BigDecimal("5000"));
		when(channels.getById(2L)).thenReturn(channel);
		when(channels.getById("2")).thenReturn(channel);

		var rates = mock(IExchangeRateService.class);
		var rate = new ExchangeRateEntity();
		rate.setExchangeRatio(BigDecimal.ONE);
		when(rates.getById(3L)).thenReturn(rate);

		var groups = mock(IAccountGroupClient.class);
		when(groups.getAccountGroup(6L)).thenReturn(R.data("{\"id\":6,\"groupCode\":\"demo\",\"groupName\":\"Demo\",\"isSimulate\":true}"));

		PaymentSafetyTest.inject(depositService, "accountClient", accounts);
		PaymentSafetyTest.inject(depositService, "channelConfigService", channels);
		PaymentSafetyTest.inject(depositService, "exchangeRateService", rates);
		PaymentSafetyTest.inject(depositService, "accountGroupClient", groups);

		try (var auth = mockStatic(AuthUtil.class);
			 var i18n = mockStatic(I18nUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(1L);
			var dto = new DepositOrderAddDTO();
			dto.setTradeAccountId(10L);
			dto.setChannelId(2L);
			dto.setBaseOrderAmount(new BigDecimal("100"));
			assertThrows(IllegalArgumentException.class, () -> depositService.createDepositOrder(dto));
		}

		// Withdrawal must also reject simulated account AND consume OTP once and reject non-numeric codes without NumberFormatException
		var withdrawalService = new WithdrawalOrderServiceImpl();
		var clients = mock(IClient.class);
		var client = new ClientEntity();
		client.setIsKycAuth(true);
		client.setIsBaseAuth(true);
		when(clients.getClientInfo(1L)).thenReturn(R.data(client));
		var users = mock(IUserClient.class);
		when(users.validatePassword(any())).thenReturn(R.data(true));
		var user = new User();
		user.setEmail("u@example.com");
		when(users.userInfoById(1L)).thenReturn(R.data(user));
		var sys = mock(ISysClient.class);
		when(sys.getParamValue("trade.recharge")).thenReturn(R.data("EMAIL"));
		@SuppressWarnings("unchecked")
		RedisTemplate<Object, Object> redis = mock(RedisTemplate.class);
		@SuppressWarnings("unchecked")
		ValueOperations<Object, Object> valueOps = mock(ValueOperations.class);
		when(redis.opsForValue()).thenReturn(valueOps);
		when(valueOps.get(any())).thenReturn(123456);

		PaymentSafetyTest.inject(withdrawalService, "accountClient", accounts);
		PaymentSafetyTest.inject(withdrawalService, "clientService", clients);
		PaymentSafetyTest.inject(withdrawalService, "userClient", users);
		PaymentSafetyTest.inject(withdrawalService, "channelConfigService", channels);
		PaymentSafetyTest.inject(withdrawalService, "sysClient", sys);
		PaymentSafetyTest.inject(withdrawalService, "redisTemplate", redis);
		PaymentSafetyTest.inject(withdrawalService, "exchangeRateService", rates);
		PaymentSafetyTest.inject(withdrawalService, "accountGroupClient", groups);
		PaymentSafetyTest.inject(withdrawalService, "smsOpen", true);

		try (var auth = mockStatic(AuthUtil.class);
			 var i18n = mockStatic(I18nUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(1L);
			auth.when(AuthUtil::getUserAccount).thenReturn("demo_user");

			// Non-numeric OTP must throw IllegalArgumentException (400), never NumberFormatException (500)
			var badOtp = new WithdrawalOrderAddDTO();
			badOtp.setTradeAccountId(10L);
			badOtp.setChannelId("2");
			badOtp.setBaseOrderAmount(new BigDecimal("100"));
			badOtp.setPhoneCode("not-a-number");
			IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> withdrawalService.createWithdrawalOrder(badOtp));
			assertFalse(ex instanceof NumberFormatException);

			// Valid OTP is consumed once and then simulated account group is rejected before any debit
			var simReq = new WithdrawalOrderAddDTO();
			simReq.setTradeAccountId(10L);
			simReq.setChannelId("2");
			simReq.setBaseOrderAmount(new BigDecimal("100"));
			simReq.setPhoneCode("123456");
			assertThrows(IllegalArgumentException.class, () -> withdrawalService.createWithdrawalOrder(simReq));
			verify(redis, times(1)).delete(any(Object.class));
			verify(accounts, never()).payAccountChange(any());
		}
	}

	@Test
	void depositApprovalRejectsFailedOrderAndFillOrderRejectsSuccessOrder() throws Exception {
		var depositService = new DepositOrderServiceImpl();
		var depositMapper = mock(DepositOrderMapper.class);
		var failedOrder = new DepositOrderEntity();
		failedOrder.setId(8L);
		failedOrder.setStatus(DOrdrderSatusEnum.FAIL);
		when(depositMapper.selectOne(any(), anyBoolean())).thenReturn(failedOrder);
		var accounts = mock(IAccountClient.class);
		PaymentSafetyTest.inject(depositService, "baseMapper", depositMapper);
		PaymentSafetyTest.inject(depositService, "accountClient", accounts);

		var review = new DepositOrderReviewDTO();
		review.setId(8L);
		review.setCertificateStatus(CertificateSatusEnum.PASS);
		review.setActualAmount(new BigDecimal("100"));
		assertThrows(IllegalArgumentException.class, () -> depositService.approval(review));
		verifyNoInteractions(accounts);

		// Fill order rejects already SUCCESS order & non-positive actualAmount
		var fillService = new DepositFillOrderServiceImpl();
		var fillMapper = mock(DepositFillOrderMapper.class);
		var depositSvc = mock(IDepositOrderService.class);
		var succeeded = new DepositOrderEntity();
		succeeded.setOrderNo("D-DONE");
		succeeded.setStatus(DOrdrderSatusEnum.SUCCESS);
		when(fillMapper.selectOne(any(), anyBoolean())).thenReturn(null);
		doReturn(succeeded).when(depositSvc).getOne(any(Wrapper.class));
		PaymentSafetyTest.inject(fillService, "baseMapper", fillMapper);
		PaymentSafetyTest.inject(fillService, "depositOrderService", depositSvc);

		try (var i18n = mockStatic(I18nUtil.class)) {
			var zeroFill = new DepositFillOrderAddDTO();
			zeroFill.setUserOrderNo("D-DONE");
			zeroFill.setActualAmount(BigDecimal.ZERO);
			assertThrows(IllegalArgumentException.class, () -> fillService.saveDepositFillOrder(zeroFill));

			var dupFill = new DepositFillOrderAddDTO();
			dupFill.setUserOrderNo("D-DONE");
			dupFill.setActualAmount(new BigDecimal("100"));
			assertThrows(IllegalArgumentException.class, () -> fillService.saveDepositFillOrder(dupFill));
		}
	}

	@Test
	void updateResourceStatusRestoresAutoStopAndDelayConsumerHandlesMissingResource() throws Exception {
		// 1. Verify ReceiveEnum.AUTOSTOP comparison works
		var depositService = new DepositOrderServiceImpl();
		var depositMapper = mock(DepositOrderMapper.class);
		var resources = mock(IReceiveResourceService.class);
		var resource = new ReceiveResource();
		resource.setId(77L);
		resource.setChannelId(2L);
		resource.setAccount("card-1");
		resource.setStatus(ReceiveEnum.AUTOSTOP);
		resource.setDayLimitAmount(new BigDecimal("1000"));
		when(resources.list(any(Wrapper.class))).thenReturn(List.of(resource));
		when(depositMapper.selectByTotalDepositOrderAmount(any())).thenReturn(new BigDecimal("100"));
		PaymentSafetyTest.inject(depositService, "baseMapper", depositMapper);
		PaymentSafetyTest.inject(depositService, "receiveResourceService", resources);

		depositService.updateResourceStatus(null);
		assertEquals(ReceiveEnum.IDLE, resource.getStatus());
		verify(resources, times(1)).saveOrUpdate(resource);

		// 2. Verify DelayMessageConsumer marks CHAIN order FAIL & acks even when rechargeAddress is already released (null)
		var consumer = new DelayMessageConsumer();
		var orderService = mock(IDepositOrderService.class);
		var orderMapper = mock(DepositOrderMapper.class);
		var addresses = mock(IRechargeAddressService.class);
		var chainOrder = new DepositOrderEntity();
		chainOrder.setId(88L);
		chainOrder.setOrderNo("D-EXPIRED");
		chainOrder.setStatus(DOrdrderSatusEnum.WAIT);
		chainOrder.setPaymentType(ChanelPaymentTypeEnum.CHAIN);
		chainOrder.setAddress("addr-1");
		chainOrder.setChannelNo("USDT");
		when(orderService.getBaseMapper()).thenReturn(orderMapper);
		when(orderMapper.selectOne(any())).thenReturn(chainOrder);
		when(addresses.getOne(any(Wrapper.class))).thenReturn(null);
		PaymentSafetyTest.inject(consumer, "depositOrderService", orderService);
		PaymentSafetyTest.inject(consumer, "rechargeAddressService", addresses);

		var props = new MessageProperties();
		props.setDeliveryTag(42L);
		var msg = new Message(new byte[0], props);
		var ch = mock(Channel.class);
		consumer.handleDelayedMessage("D-EXPIRED", msg, ch);

		assertEquals(DOrdrderSatusEnum.FAIL, chainOrder.getStatus());
		assertEquals(2, chainOrder.getReleaseStatus());
		verify(orderService).saveOrUpdate(chainOrder);
		verify(ch).basicAck(42L, false);
		verify(ch, never()).basicNack(anyLong(), anyBoolean(), anyBoolean());
	}
}
