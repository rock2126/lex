package org.trade.core.api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springblade.common.utils.I18nUtil;
import org.trade.core.entity.BagOrderEntity;
import org.trade.core.entity.OrdersEntity;
import org.trade.core.enums.OrderStatus;
import org.trade.core.enums.OrderType;
import org.trade.core.service.IBagOrderService;
import org.trade.core.service.IOrdersService;
import org.trade.core.serviceUtils.ICommonService;
import org.trade.core.vo.save.OrderEditVO;
import org.trade.core.vo.save.StopProfitLossVO;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class OrderEditAndStopProfitLossAuthTest {

	private final IBagOrderService bagOrders = mock(IBagOrderService.class);
	private final IOrdersService orders = mock(IOrdersService.class);
	private final ICommonService permissions = mock(ICommonService.class);
	private final OrdersApiController api =
		new OrdersApiController(bagOrders, orders, null, permissions, null, null, null);

	private OrdersEntity entrustOrder(OrderType type) {
		OrdersEntity order = new OrdersEntity();
		order.setId(101L);
		order.setTradeAccountId(42L);
		order.setStatus(OrderStatus.ENTRUST);
		order.setType(type);
		when(orders.getById(101L)).thenReturn(order);
		return order;
	}

	private OrderEditVO editRequest() {
		OrderEditVO vo = new OrderEditVO();
		vo.setOrderId(101L);
		vo.setLimitPrice(new BigDecimal("1.1000"));
		vo.setOrderVolume(new BigDecimal("0.01"));
		return vo;
	}

	@Test
	void orderEditDeniesForeignAccountBeforeCallingOrderEditLock() {
		entrustOrder(OrderType.LIMIT_BUY_ORDER);
		when(permissions.operateAccountAuth(42L)).thenReturn(false);

		try (var i18n = mockStatic(I18nUtil.class)) {
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("no_permission");
			assertThrows(IllegalArgumentException.class, () -> api.orderEdit(editRequest()));
		}
		verify(permissions).operateAccountAuth(42L);
		verify(orders).getById(101L);
		verifyNoMoreInteractions(orders);
	}

	@ParameterizedTest
	@EnumSource(value = OrderType.class, names = {"MARKET_ORDER", "STOP_LOSS_ORDER", "TAKE_PROFIT_ORDER"})
	void orderEditRejectsDisallowedOrderTypesEvenWhenEntrustAndAuthorized(OrderType disallowedType) {
		entrustOrder(disallowedType);
		when(permissions.operateAccountAuth(42L)).thenReturn(true);

		try (var i18n = mockStatic(I18nUtil.class)) {
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("only_update_entrust_limit_order");
			assertThrows(IllegalArgumentException.class, () -> api.orderEdit(editRequest()));
		}
		verify(permissions).operateAccountAuth(42L);
		verify(orders).getById(101L);
		verifyNoMoreInteractions(orders);
	}

	@Test
	void orderEditAllowsAuthorizedEntrustLimitOrder() {
		entrustOrder(OrderType.LIMIT_BUY_ORDER);
		OrderEditVO req = editRequest();
		when(permissions.operateAccountAuth(42L)).thenReturn(true);
		when(orders.orderEditLock(req, 42L)).thenReturn(true);

		try (var i18n = mockStatic(I18nUtil.class)) {
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("msg");
			assertTrue(api.orderEdit(req).isSuccess());
		}
		var sequence = inOrder(permissions, orders);
		sequence.verify(permissions).operateAccountAuth(42L);
		sequence.verify(orders).orderEditLock(req, 42L);
		sequence.verifyNoMoreInteractions();
	}

	@Test
	void stopProfitLossDeniesForeignAccountBeforeCallingEditStopProfitLossLock() {
		BagOrderEntity bagOrder = new BagOrderEntity();
		bagOrder.setId(202L);
		bagOrder.setTradeAccountId(88L);
		when(bagOrders.getById(202L)).thenReturn(bagOrder);
		when(permissions.operateAccountAuth(88L)).thenReturn(false);

		StopProfitLossVO req = new StopProfitLossVO();
		req.setBagOrderId(202L);
		req.setTakeProfit(new BigDecimal("1.2000"));

		try (var i18n = mockStatic(I18nUtil.class)) {
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("no_permission");
			assertThrows(IllegalArgumentException.class, () -> api.stopProfitLoss(req));
		}
		verify(permissions).operateAccountAuth(88L);
		verify(bagOrders).getById(202L);
		verifyNoInteractions(orders);
	}

	@Test
	void stopProfitLossAllowsAuthorizedPosition() {
		BagOrderEntity bagOrder = new BagOrderEntity();
		bagOrder.setId(202L);
		bagOrder.setTradeAccountId(88L);
		when(bagOrders.getById(202L)).thenReturn(bagOrder);
		when(permissions.operateAccountAuth(88L)).thenReturn(true);

		StopProfitLossVO req = new StopProfitLossVO();
		req.setBagOrderId(202L);
		req.setTakeProfit(new BigDecimal("1.2000"));
		when(orders.editStopProfitLossLock(req, 88L)).thenReturn(true);

		try (var i18n = mockStatic(I18nUtil.class)) {
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("msg");
			assertTrue(api.stopProfitLoss(req).isSuccess());
		}
		var sequence = inOrder(permissions, orders);
		sequence.verify(permissions).operateAccountAuth(88L);
		sequence.verify(orders).editStopProfitLossLock(req, 88L);
		sequence.verifyNoMoreInteractions();
	}
}
