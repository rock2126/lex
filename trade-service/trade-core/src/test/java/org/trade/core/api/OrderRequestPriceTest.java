package org.trade.core.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.springframework.beans.BeanUtils;
import org.trade.core.entity.OrdersEntity;
import org.trade.core.vo.detail.OrdersDetailVO;
import org.trade.core.vo.page.OrdersPageVO;
import org.trade.core.vo.save.OrderCreateVO;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class OrderRequestPriceTest {
	@Test
	void preservesQuoteIndependentlyOfFillAndLimitInBothHistoryResponses() throws Exception {
		var json = new ObjectMapper();
		var input = json.readValue("{\"requestPrice\":\"1.1234567891\"}", OrderCreateVO.class);
		var order = new OrdersEntity();
		BeanUtils.copyProperties(input, order);
		order.setTradePrice(new BigDecimal("1.12349"));
		for (OrdersEntity response : new OrdersEntity[]{new OrdersPageVO(), new OrdersDetailVO()}) {
			BeanUtils.copyProperties(order, response);
			var data = json.valueToTree(response);
			assertEquals("1.1234567891", data.path("requestPrice").textValue());
			assertEquals("1.12349", data.path("tradePrice").textValue());
			assertNull(response.getLimitPrice());
		}
	}

	@Test
	void acceptsOlderClientsAndRejectsNonPositiveOrUnrepresentablePrices() {
		try (var factory = Validation.buildDefaultValidatorFactory()) {
			var validator = factory.getValidator();
			var request = new OrderCreateVO();
			assertTrue(validator.validateProperty(request, "requestPrice").isEmpty());
			request.setRequestPrice(new BigDecimal("1549.97"));
			assertTrue(validator.validateProperty(request, "requestPrice").isEmpty());
			for (String price : new String[]{"-1", "0", "0.00000000001", "10000000000000000"}) {
				request.setRequestPrice(new BigDecimal(price));
				assertFalse(validator.validateProperty(request, "requestPrice").isEmpty());
			}
		}
	}
}
