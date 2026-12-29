package org.trade.core.api;

import org.junit.jupiter.api.Test;
import org.springblade.common.utils.I18nUtil;
import org.trade.core.entity.SymbolsEntity;
import org.trade.core.service.IOrdersService;
import org.trade.core.service.ISymbolsService;
import org.trade.core.serviceUtils.ICommonService;
import org.trade.core.vo.detail.BagOrderDetailVO;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class OrderDetailPriceTest {
	private final IOrdersService orders = mock(IOrdersService.class);
	private final ICommonService scope = mock(ICommonService.class);
	private final ISymbolsService symbols = mock(ISymbolsService.class);
	private final OrdersApiController api = new OrdersApiController(null, orders, null, scope, null, symbols, null);

	private void position(boolean authorized) {
		var detail = new BagOrderDetailVO();
		detail.setTradeAccountId(21L);
		detail.setSymbol("TEST.fx");
		when(orders.allDetail(7L)).thenReturn(detail);
		when(scope.operateAccountAuth(21L)).thenReturn(authorized);
	}

	@Test
	void usesThePositionSymbolPrecisionForSlippage() {
		position(true);
		var symbol = new SymbolsEntity();
		symbol.setSymbolDecimal(5);
		when(symbols.getSymbol("TEST.fx")).thenReturn(symbol);
		try (var ignored = mockStatic(I18nUtil.class)) {
			assertEquals(5, api.allDetail(7L).getData().getSymbolDecimal());
		}
	}

	@Test
	void removedInstrumentStillHasHistoryButNoAssumedPrecision() {
		position(true);
		try (var ignored = mockStatic(I18nUtil.class)) {
			var detail = api.allDetail(7L).getData();
			assertEquals("TEST.fx", detail.getSymbol());
			assertNull(detail.getSymbolDecimal());
		}
	}

	@Test
	void rejectsOutOfScopePositionsBeforeReadingTheInstrument() {
		position(false);
		try (var ignored = mockStatic(I18nUtil.class)) {
			assertThrows(IllegalArgumentException.class, () -> api.allDetail(7L));
		}
		verifyNoInteractions(symbols);
	}
}
