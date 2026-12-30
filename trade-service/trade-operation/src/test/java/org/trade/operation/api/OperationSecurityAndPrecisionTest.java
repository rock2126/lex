package org.trade.operation.api;

import org.junit.jupiter.api.Test;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tool.constant.RoleConstant;
import org.trade.operation.vo.StatChannelVO;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class OperationSecurityAndPrecisionTest {

	@Test
	void allOperationAdminControllersEnforcePreAuth() {
		PreAuth jobAuth = JobController.class.getAnnotation(PreAuth.class);
		assertNotNull(jobAuth);
		assertEquals(RoleConstant.HAS_ROLE_ADMIN, jobAuth.value());

		for (Class<?> controller : List.of(
			ClientStatApiController.class,
			ExcelExportController.class,
			LpReportApiController.class,
			PaymentOrderApiController.class,
			ProfitApiController.class,
			TradeDataCountApiController.class,
			TradingApiController.class
		)) {
			PreAuth preAuth = controller.getAnnotation(PreAuth.class);
			assertNotNull(preAuth, controller.getSimpleName() + " must declare @PreAuth");
			assertTrue(preAuth.value().contains("!hasAnyRole('client', 'agent')"));
		}
	}

	@Test
	void statChannelCustomerPriceHandlesNonTerminatingDecimalsAndNulls() {
		var vo = new StatChannelVO();
		assertEquals(BigDecimal.ZERO, vo.GustomerPrice());

		vo.setTotalFirstAMoney(new BigDecimal("10"));
		vo.setRegUserCount(0);
		assertEquals(BigDecimal.ZERO, vo.GustomerPrice());

		vo.setRegUserCount(3);
		assertEquals(new BigDecimal("3.3333"), vo.GustomerPrice());
	}
}
