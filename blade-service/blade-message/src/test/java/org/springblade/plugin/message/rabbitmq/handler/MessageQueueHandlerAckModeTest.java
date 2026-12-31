package org.springblade.plugin.message.rabbitmq.handler;

import org.junit.jupiter.api.Test;
import org.springframework.amqp.rabbit.annotation.RabbitListener;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class MessageQueueHandlerAckModeTest {

	@Test
	void allManualAckHandlersExplicitlyDeclareManualAckMode() {
		List<Class<?>> handlers = List.of(
			DirectNoticeQueueHandler.class,
			SendMessageQueueHandler.class,
			SendMqttQueueHandler.class,
			SendTemplateQueueHandler.class
		);
		for (Class<?> handler : handlers) {
			RabbitListener listener = handler.getAnnotation(RabbitListener.class);
			assertNotNull(listener, handler.getSimpleName() + " must be annotated with @RabbitListener");
			assertEquals("MANUAL", listener.ackMode(),
				handler.getSimpleName() + " must declare ackMode = \"MANUAL\"");
		}
	}
}
