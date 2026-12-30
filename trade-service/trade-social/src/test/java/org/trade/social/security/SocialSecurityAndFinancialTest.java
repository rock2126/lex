package org.trade.social.security;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.MockedStatic;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.RoleConstant;
import org.springframework.data.redis.core.HashOperations;
import org.trade.core.entity.BagOrderEntity;
import org.trade.core.entity.OrdersEntity;
import org.trade.core.enums.BagOrderStatus;
import org.trade.core.enums.TradeDirection;
import org.trade.core.enums.TradeType;
import org.trade.core.feign.IAccountClient;
import org.trade.core.feign.ITradeClient;
import org.trade.core.vo.SocialProfitVO;
import org.trade.core.vo.save.OrderCreateVO;
import org.trade.social.api.AdminApiController;
import org.trade.social.api.FollowerApiController;
import org.trade.social.api.LeadApiController;
import org.trade.social.constants.FlagEnum;
import org.trade.social.constants.LeadAuditStatusEnum;
import org.trade.social.controller.*;
import org.trade.social.entity.FollowerEntity;
import org.trade.social.entity.FollowerOrdersEntity;
import org.trade.social.entity.LeadEntity;
import org.trade.social.entity.LeadOrdersEntity;
import org.trade.social.exception.BizException;
import org.trade.social.mapper.OtherMapper;
import org.trade.social.service.*;
import org.trade.social.service.impl.ApplicationServiceImpl;
import org.trade.social.vo.save.LeadSettingVO;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class SocialSecurityAndFinancialTest {

	private static void setField(Object target, String name, Object value) throws Exception {
		Field f = target.getClass().getDeclaredField(name);
		f.setAccessible(true);
		f.set(target, value);
	}

	@Test
	void adminAndRawCrudControllersRequireAdminRole() {
		Class<?>[] protectedControllers = new Class<?>[]{
			AdminApiController.class,
			LeadController.class,
			FollowerController.class,
			FollowerConfigController.class,
			FollowerOrdersController.class,
			LeadOrdersController.class,
			LeadProfitDistributionController.class,
			TradeAccountEarningController.class
		};
		for (Class<?> cls : protectedControllers) {
			PreAuth preAuth = cls.getAnnotation(PreAuth.class);
			assertNotNull(preAuth, cls.getSimpleName() + " must declare @PreAuth");
			assertEquals(RoleConstant.HAS_ROLE_ADMIN, preAuth.value());
		}
	}

	@Test
	void leadAndFollowerApiRejectCrossUserIdor() {
		ILeadService leadService = mock(ILeadService.class);
		IFollowerService followerService = mock(IFollowerService.class);
		IApplicationService applicationService = mock(IApplicationService.class);
		ILeadOrdersService leadOrdersService = mock(ILeadOrdersService.class);
		IFollowerOrdersService followerOrdersService = mock(IFollowerOrdersService.class);

		LeadApiController leadController = new LeadApiController(
			leadService, followerService, applicationService, leadOrdersService, null, null);
		FollowerApiController followerController = new FollowerApiController(
			followerService, applicationService, followerOrdersService);

		LeadEntity victimLead = new LeadEntity();
		victimLead.setId(10L);
		victimLead.setClientId(999L);
		when(leadService.getById(10L)).thenReturn(victimLead);

		FollowerEntity victimFollower = new FollowerEntity();
		victimFollower.setId(20L);
		victimFollower.setClientId(999L);
		when(followerService.getById(20L)).thenReturn(victimFollower);

		try (MockedStatic<AuthUtil> auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(100L);

			assertThrows(BizException.class, () -> leadController.close(10L));
			assertThrows(BizException.class, () -> leadController.autoClosePosition(10L));
			LeadSettingVO settingVO = new LeadSettingVO();
			settingVO.setLeadId(10L);
			assertThrows(BizException.class, () -> leadController.editSettings(settingVO));
			assertThrows(BizException.class, () -> followerController.close(20L));
			assertThrows(BizException.class, () -> followerController.getDetail(20L));

			verify(applicationService, never()).closeLeadOrder(any());
			verify(leadService, never()).autoClosePosition(any());
			verify(followerService, never()).close(any());
		}
	}

	@Test
	@SuppressWarnings("unchecked")
	void followProfitFailureThrowsAndPreventsSuccessRecord() throws Exception {
		ApplicationServiceImpl app = new ApplicationServiceImpl();
		ILeadService leadService = mock(ILeadService.class);
		IFollowerService followerService = mock(IFollowerService.class);
		ILeadOrdersService leadOrdersService = mock(ILeadOrdersService.class);
		IFollowerOrdersService followerOrdersService = mock(IFollowerOrdersService.class);
		IProfitSharingRecordService profitSharingRecordService = mock(IProfitSharingRecordService.class);
		IAccountClient accountClient = mock(IAccountClient.class);
		BladeRedis bladeRedis = mock(BladeRedis.class);
		when(bladeRedis.getHashOps()).thenReturn(mock(HashOperations.class));

		setField(app, "leadService", leadService);
		setField(app, "followerService", followerService);
		setField(app, "leadOrdersService", leadOrdersService);
		setField(app, "followerOrdersService", followerOrdersService);
		setField(app, "profitSharingRecordService", profitSharingRecordService);
		setField(app, "accountClient", accountClient);
		setField(app, "bladeRedis", bladeRedis);

		LeadEntity lead = new LeadEntity();
		lead.setId(1L);
		lead.setTradeAccountId(1001L);
		lead.setProfitSharingRatio(new BigDecimal("20"));
		FollowerEntity follower = new FollowerEntity();
		follower.setId(2L);
		follower.setLeadId(1L);
		follower.setTradeAccountId(2002L);
		follower.setStartTime(LocalDateTime.now().minusDays(1));
		FollowerOrdersEntity inOrder = new FollowerOrdersEntity();
		inOrder.setId(3L);
		inOrder.setLeadId(1L);
		inOrder.setFollowerId(2L);
		inOrder.setTradeAccountId(2002L);
		inOrder.setBagOrderId(55L);
		OrdersEntity outOrder = new OrdersEntity();
		outOrder.setId(88L);
		outOrder.setTradeAccountId(2002L);
		outOrder.setBuySell(TradeDirection.SELL);
		outOrder.setBagOrderIds("55");
		outOrder.setInOut(TradeType.OUT);
		outOrder.setProfit(new BigDecimal("100"));
		outOrder.setTradingVolume(new BigDecimal("1.00"));

		when(leadOrdersService.getOne(any())).thenReturn(null);
		when(followerOrdersService.getOne(any())).thenReturn(inOrder).thenReturn(null);
		when(followerService.getById(2L)).thenReturn(follower);
		when(leadService.getById(1L)).thenReturn(lead);
		when(followerOrdersService.getProfitByLeadIdAndFollowerId(eq(1L), eq(2L), any(), any())).thenReturn(BigDecimal.ZERO);
		when(followerOrdersService.getProfitSharingTotal(2L, 1L)).thenReturn(BigDecimal.ZERO);
		when(accountClient.followProfit(any(SocialProfitVO.class))).thenReturn(R.fail("insufficient"));

		assertThrows(BizException.class, () -> app.outOrderHandler(outOrder));
		verify(profitSharingRecordService, never()).save(any());
	}

	@Test
	void leadOutConsecutivePartialCloseUsesRemainingBeforeCloseDenominator() throws Exception {
		ApplicationServiceImpl app = new ApplicationServiceImpl();
		ILeadService leadService = mock(ILeadService.class);
		ILeadOrdersService leadOrdersService = mock(ILeadOrdersService.class);
		IFollowerOrdersService followerOrdersService = mock(IFollowerOrdersService.class);
		ITradeClient tradeClient = mock(ITradeClient.class);
		OtherMapper otherMapper = mock(OtherMapper.class);

		setField(app, "leadService", leadService);
		setField(app, "leadOrdersService", leadOrdersService);
		setField(app, "followerOrdersService", followerOrdersService);
		setField(app, "tradeClient", tradeClient);
		setField(app, "otherMapper", otherMapper);

		LeadEntity lead = new LeadEntity();
		lead.setId(10L);
		lead.setAuditStatus(LeadAuditStatusEnum.APPROVED.getValue());
		lead.setOpenFlag(FlagEnum.TRUE.getValue());

		// Lead opened 10.0 lots; after a previous 5.0 partial close and THIS 2.5 partial close,
		// remaining leadBag volume is 2.5, so remainingBeforeClose = 2.5 + 2.5 = 5.0 -> ratio = 0.50 (not 2.5/10 = 0.25).
		LeadOrdersEntity inLead = new LeadOrdersEntity();
		inLead.setId(100L);
		inLead.setLeadId(10L);
		inLead.setBagOrderId(500L);
		inLead.setTradingVolume(new BigDecimal("10.00"));

		BagOrderEntity leadBag = new BagOrderEntity();
		leadBag.setId(500L);
		leadBag.setStatus(BagOrderStatus.BAG);
		leadBag.setOrderVolume(new BigDecimal("2.50"));

		FollowerOrdersEntity followerIn = new FollowerOrdersEntity();
		followerIn.setId(200L);
		followerIn.setLeadId(10L);
		followerIn.setFollowerId(300L);
		followerIn.setBagOrderId(600L);

		BagOrderEntity followerBag = new BagOrderEntity();
		followerBag.setId(600L);
		followerBag.setTradeAccountId(3001L);
		followerBag.setSymbol("XAUUSD");
		followerBag.setBuySell(TradeDirection.BUY);
		followerBag.setStatus(BagOrderStatus.BAG);
		followerBag.setOrderVolume(new BigDecimal("5.00"));

		OrdersEntity leadPartialOut = new OrdersEntity();
		leadPartialOut.setId(901L);
		leadPartialOut.setTradeAccountId(1001L);
		leadPartialOut.setBuySell(TradeDirection.SELL);
		leadPartialOut.setBagOrderIds("500");
		leadPartialOut.setInOut(TradeType.OUT);
		leadPartialOut.setTradingVolume(new BigDecimal("2.50"));

		OrdersEntity mirroredOut = new OrdersEntity();
		mirroredOut.setId(902L);

		when(leadOrdersService.getOne(any())).thenReturn(inLead).thenReturn(null);
		when(leadService.getById(10L)).thenReturn(lead);
		when(followerOrdersService.list(any(Wrapper.class))).thenReturn(Collections.singletonList(followerIn));
		when(otherMapper.getBagOrderById(500L)).thenReturn(leadBag);
		when(otherMapper.getBagOrderById(600L)).thenReturn(followerBag);
		when(tradeClient.createOrder(any(OrderCreateVO.class))).thenReturn(R.data(mirroredOut));

		app.outOrderHandler(leadPartialOut);

		ArgumentCaptor<OrderCreateVO> cap = ArgumentCaptor.forClass(OrderCreateVO.class);
		verify(tradeClient).createOrder(cap.capture());
		assertEquals(0, new BigDecimal("2.50").compareTo(cap.getValue().getOrderVolume()),
			"Second partial close of 50% of remaining position must close 2.50 lots of follower's 5.00 remaining lots");
	}
}
