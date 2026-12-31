package org.trade.core.mq;

import com.rabbitmq.client.Channel;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.trade.core.entity.OrdersEntity;
import org.trade.core.enums.OrderStatus;
import org.trade.core.enums.OrderType;
import org.trade.core.service.IOrdersService;
import org.trade.core.vo.save.OrderCreateVO;

import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class OrderQueueHandlerManualAckTest {

	@Test
	void rabbitListenersDeclareManualAckMode() {
		RabbitListener tradeListener = TradeOrderQueueHandler.class.getAnnotation(RabbitListener.class);
		RabbitListener createListener = CreateOrderQueueHandler.class.getAnnotation(RabbitListener.class);
		assertNotNull(tradeListener);
		assertNotNull(createListener);
		assertEquals("MANUAL", tradeListener.ackMode());
		assertEquals("MANUAL", createListener.ackMode());
	}

	@Test
	void tradeOrderHandlerAcksOnceOnSuccess() throws Exception {
		IOrdersService ordersService = mock(IOrdersService.class);
		Channel channel = mock(Channel.class);
		OrdersEntity order = new OrdersEntity();
		order.setId(101L);
		order.setTradeAccountId(202L);
		order.setStatus(OrderStatus.ENTRUST);
		when(ordersService.getById(101L)).thenReturn(order);

		TradeOrderQueueHandler handler = new TradeOrderQueueHandler();
		injectOrdersService(handler, ordersService);

		String payload = "{\"orderId\":101,\"priceData\":{\"bid\":1.1}}";
		handler.tradeOrderHandlerManualAck(payload, message(payload, 5L, false), channel);

		verify(ordersService).tradeOrderLock(eq(101L), eq(202L), any());
		verify(channel, times(1)).basicAck(5L, false);
		verifyNoMoreInteractions(channel);
	}

	@Test
	void tradeOrderHandlerNacksCleanlyOnUnexpectedRuntimeAndMalformedPayload() throws Exception {
		IOrdersService ordersService = mock(IOrdersService.class);
		when(ordersService.getById(101L)).thenThrow(new IllegalStateException("db unavailable"));

		TradeOrderQueueHandler handler = new TradeOrderQueueHandler();
		injectOrdersService(handler, ordersService);

		Channel firstChannel = mock(Channel.class);
		String payload = "{\"orderId\":101}";
		handler.tradeOrderHandlerManualAck(payload, message(payload, 6L, false), firstChannel);
		verify(firstChannel, times(1)).basicNack(6L, false, true);
		verifyNoMoreInteractions(firstChannel);

		Channel redeliveredChannel = mock(Channel.class);
		handler.tradeOrderHandlerManualAck(payload, message(payload, 7L, true), redeliveredChannel);
		verify(redeliveredChannel, times(1)).basicNack(7L, false, false);
		verifyNoMoreInteractions(redeliveredChannel);

		Channel malformedChannel = mock(Channel.class);
		handler.tradeOrderHandlerManualAck("{not-json", message("{not-json", 8L, false), malformedChannel);
		verify(malformedChannel, times(1)).basicNack(8L, false, false);
		verifyNoMoreInteractions(malformedChannel);

		Channel nullPayloadChannel = mock(Channel.class);
		handler.tradeOrderHandlerManualAck("null", message("null", 9L, false), nullPayloadChannel);
		verify(nullPayloadChannel, times(1)).basicAck(9L, false);
		verifyNoMoreInteractions(nullPayloadChannel);
	}

	@Test
	void createOrderHandlerAcksAndNacksSafelyAcrossSuccessValidationTransientAndMalformed() throws Exception {
		IOrdersService ordersService = mock(IOrdersService.class);
		OrdersEntity created = new OrdersEntity();
		created.setId(301L);
		created.setTradeAccountId(401L);
		created.setSymbol("BTC");
		when(ordersService.marketOrderLock(any(OrderCreateVO.class)))
			.thenReturn(created)
			.thenThrow(new IllegalArgumentException("insufficient margin"))
			.thenThrow(new IllegalStateException("transient lock error"))
			.thenThrow(new IllegalStateException("transient lock error"));

		CreateOrderQueueHandler handler = new CreateOrderQueueHandler();
		injectOrdersService(handler, ordersService);

		String payload = "{\"type\":\"" + OrderType.MARKET_ORDER.name() + "\",\"symbol\":\"BTC\"}";

		Channel okChannel = mock(Channel.class);
		handler.createOrderHandlerManualAck(payload, message(payload, 10L, false), okChannel);
		verify(okChannel, times(1)).basicAck(10L, false);
		verifyNoMoreInteractions(okChannel);

		Channel invalidArgChannel = mock(Channel.class);
		handler.createOrderHandlerManualAck(payload, message(payload, 11L, false), invalidArgChannel);
		verify(invalidArgChannel, times(1)).basicAck(11L, false);
		verifyNoMoreInteractions(invalidArgChannel);

		Channel firstTransientChannel = mock(Channel.class);
		handler.createOrderHandlerManualAck(payload, message(payload, 12L, false), firstTransientChannel);
		verify(firstTransientChannel, times(1)).basicNack(12L, false, true);
		verifyNoMoreInteractions(firstTransientChannel);

		Channel secondTransientChannel = mock(Channel.class);
		handler.createOrderHandlerManualAck(payload, message(payload, 13L, true), secondTransientChannel);
		verify(secondTransientChannel, times(1)).basicAck(13L, false);
		verifyNoMoreInteractions(secondTransientChannel);

		Channel malformedChannel = mock(Channel.class);
		handler.createOrderHandlerManualAck("{bad-json", message("{bad-json", 14L, false), malformedChannel);
		verify(malformedChannel, times(1)).basicNack(14L, false, false);
		verifyNoMoreInteractions(malformedChannel);
	}

	private static void injectOrdersService(Object target, IOrdersService ordersService) throws Exception {
		Field field = target.getClass().getDeclaredField("ordersService");
		field.setAccessible(true);
		field.set(target, ordersService);
	}

	private static Message message(String body, long deliveryTag, boolean redelivered) {
		MessageProperties props = new MessageProperties();
		props.setDeliveryTag(deliveryTag);
		props.setRedelivered(redelivered);
		return new Message(body.getBytes(StandardCharsets.UTF_8), props);
	}
}
