package org.trade.social.handler;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.rabbitmq.client.Channel;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.trade.core.feign.IAccountClient;
import org.trade.social.entity.FollowerEntity;
import org.trade.social.entity.FollowerRecordEntity;
import org.trade.social.service.IFollowerRecordService;
import org.trade.social.service.IFollowerService;

import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class StopProfitLossQueueHandlerTest {

	@Test
	void rabbitListenerDeclaresManualAckMode() {
		RabbitListener listener = StopProfitLossQueueHandler.class.getAnnotation(RabbitListener.class);
		assertNotNull(listener);
		assertEquals("MANUAL", listener.ackMode());
	}

	@Test
	@SuppressWarnings("unchecked")
	void acksOnceOnSuccessAndNacksSafelyOnExceptionOrMalformedPayload() throws Exception {
		IFollowerService followerService = mock(IFollowerService.class);
		IAccountClient accountClient = mock(IAccountClient.class);
		IFollowerRecordService followerRecordService = mock(IFollowerRecordService.class);

		FollowerEntity follower = new FollowerEntity();
		follower.setId(50L);
		follower.setTradeAccountId(9001L);
		when(followerService.getOne(any(Wrapper.class))).thenReturn(follower);
		when(followerService.getById(50L)).thenReturn(follower);

		StopProfitLossQueueHandler handler = new StopProfitLossQueueHandler();
		inject(handler, "followerService", followerService);
		inject(handler, "accountClient", accountClient);
		inject(handler, "followerRecordService", followerRecordService);

		String payload = "{\"accountId\":9001,\"profit\":\"12.50\"}";
		Channel okChannel = mock(Channel.class);
		handler.stopProfitLossHandlerManualAck(payload, message(payload, 1L, false), okChannel);
		verify(followerService).autoClosePosition(50L);
		verify(accountClient).closeFollow(9001L);
		verify(followerRecordService).save(any(FollowerRecordEntity.class));
		verify(okChannel, times(1)).basicAck(1L, false);
		verifyNoMoreInteractions(okChannel);

		// Unexpected runtime error -> first delivery requeues, redelivered rejects without requeue
		when(followerService.getOne(any(Wrapper.class))).thenThrow(new IllegalStateException("db timeout"));
		Channel firstErrChannel = mock(Channel.class);
		handler.stopProfitLossHandlerManualAck(payload, message(payload, 2L, false), firstErrChannel);
		verify(firstErrChannel, times(1)).basicNack(2L, false, true);
		verifyNoMoreInteractions(firstErrChannel);

		Channel secondErrChannel = mock(Channel.class);
		handler.stopProfitLossHandlerManualAck(payload, message(payload, 3L, true), secondErrChannel);
		verify(secondErrChannel, times(1)).basicNack(3L, false, false);
		verifyNoMoreInteractions(secondErrChannel);

		// Malformed JSON -> reject without requeue
		Channel malformedChannel = mock(Channel.class);
		handler.stopProfitLossHandlerManualAck("{bad", message("{bad", 4L, false), malformedChannel);
		verify(malformedChannel, times(1)).basicNack(4L, false, false);
		verifyNoMoreInteractions(malformedChannel);

		// Null JSON -> ack cleanly
		Channel nullChannel = mock(Channel.class);
		handler.stopProfitLossHandlerManualAck("null", message("null", 5L, false), nullChannel);
		verify(nullChannel, times(1)).basicAck(5L, false);
		verifyNoMoreInteractions(nullChannel);
	}

	private static void inject(Object target, String fieldName, Object value) throws Exception {
		Field field = target.getClass().getDeclaredField(fieldName);
		field.setAccessible(true);
		field.set(target, value);
	}

	private static Message message(String body, long deliveryTag, boolean redelivered) {
		MessageProperties props = new MessageProperties();
		props.setDeliveryTag(deliveryTag);
		props.setRedelivered(redelivered);
		return new Message(body.getBytes(StandardCharsets.UTF_8), props);
	}
}
