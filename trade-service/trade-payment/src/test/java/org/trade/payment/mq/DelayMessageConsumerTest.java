package org.trade.payment.mq;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.rabbitmq.client.Channel;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.dao.OptimisticLockingFailureException;
import org.trade.payment.entity.DepositOrderEntity;
import org.trade.payment.entity.RechargeAddressEntity;
import org.trade.payment.enums.ChanelPaymentTypeEnum;
import org.trade.payment.enums.DOrdrderSatusEnum;
import org.trade.payment.service.IDepositOrderService;
import org.trade.payment.service.IRechargeAddressService;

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

class DelayMessageConsumerTest {

	@Test
	void rabbitListenerDeclaresManualAckMode() {
		RabbitListener listener = DelayMessageConsumer.class.getAnnotation(RabbitListener.class);
		assertNotNull(listener);
		assertEquals("MANUAL", listener.ackMode());
	}

	@Test
	@SuppressWarnings("unchecked")
	void acksOnceWhenOrderMissingOrProcessedAndNacksCleanlyOnExceptions() throws Exception {
		IDepositOrderService depositOrderService = mock(IDepositOrderService.class);
		IRechargeAddressService rechargeAddressService = mock(IRechargeAddressService.class);
		BaseMapper<DepositOrderEntity> baseMapper = mock(BaseMapper.class);
		when(depositOrderService.getBaseMapper()).thenReturn(baseMapper);

		DelayMessageConsumer consumer = new DelayMessageConsumer();
		inject(consumer, "depositOrderService", depositOrderService);
		inject(consumer, "rechargeAddressService", rechargeAddressService);

		// Missing order -> ack once
		when(baseMapper.selectOne(any(Wrapper.class))).thenReturn(null);
		Channel missingChannel = mock(Channel.class);
		consumer.handleDelayedMessage("ORD-1", message("ORD-1", 1L), missingChannel);
		verify(missingChannel, times(1)).basicAck(1L, false);
		verifyNoMoreInteractions(missingChannel);

		// Chain order found -> release address, fail order, ack once
		DepositOrderEntity chainOrder = new DepositOrderEntity();
		chainOrder.setOrderNo("ORD-2");
		chainOrder.setPaymentType(ChanelPaymentTypeEnum.CHAIN);
		chainOrder.setAddress("0xabc");
		chainOrder.setChannelNo("CH1");
		RechargeAddressEntity addr = new RechargeAddressEntity();
		addr.setStatus(1);
		when(baseMapper.selectOne(any(Wrapper.class))).thenReturn(chainOrder);
		when(rechargeAddressService.getOne(any(Wrapper.class))).thenReturn(addr);
		Channel okChannel = mock(Channel.class);
		consumer.handleDelayedMessage("ORD-2", message("ORD-2", 2L), okChannel);
		assertEquals(0, addr.getStatus());
		assertEquals(DOrdrderSatusEnum.FAIL, chainOrder.getStatus());
		assertEquals(2, chainOrder.getReleaseStatus());
		verify(okChannel, times(1)).basicAck(2L, false);
		verifyNoMoreInteractions(okChannel);

		// OptimisticLockingFailureException -> nack with requeue=true
		when(baseMapper.selectOne(any(Wrapper.class))).thenThrow(new OptimisticLockingFailureException("lock conflict"));
		Channel retryChannel = mock(Channel.class);
		consumer.handleDelayedMessage("ORD-3", message("ORD-3", 3L), retryChannel);
		verify(retryChannel, times(1)).basicNack(3L, false, true);
		verifyNoMoreInteractions(retryChannel);

		// Other runtime exception -> nack with requeue=false
		when(baseMapper.selectOne(any(Wrapper.class))).thenThrow(new IllegalStateException("unexpected"));
		Channel failChannel = mock(Channel.class);
		consumer.handleDelayedMessage("ORD-4", message("ORD-4", 4L), failChannel);
		verify(failChannel, times(1)).basicNack(4L, false, false);
		verifyNoMoreInteractions(failChannel);
	}

	private static void inject(Object target, String fieldName, Object value) throws Exception {
		Field field = target.getClass().getDeclaredField(fieldName);
		field.setAccessible(true);
		field.set(target, value);
	}

	private static Message message(String body, long deliveryTag) {
		MessageProperties props = new MessageProperties();
		props.setDeliveryTag(deliveryTag);
		return new Message(body.getBytes(StandardCharsets.UTF_8), props);
	}
}
