package org.springblade.core.redis.pubsub;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.redis.config.RedisPubSubConfiguration;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.core.ResolvableType;
import org.springframework.data.redis.connection.DefaultMessage;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.data.redis.listener.Topic;
import org.springframework.data.redis.serializer.RedisSerializer;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(OutputCaptureExtension.class)
public class RPubSubListenerDetectorTest {

	@Configuration
	static class BaseRedisTestConfig {
		static final AtomicBoolean CONTAINER_SEEN_BY_PEER_BPP = new AtomicBoolean(false);

		@Bean
		public static BeanPostProcessor peerPostProcessor() {
			return new BeanPostProcessor() {
				@Override
				public Object postProcessAfterInitialization(Object bean, String beanName) throws BeansException {
					if ("redisMessageListenerContainer".equals(beanName)) {
						CONTAINER_SEEN_BY_PEER_BPP.set(true);
					}
					return bean;
				}
			};
		}

		@Bean
		public BladeRedis bladeRedis() {
			return mock(BladeRedis.class);
		}

		@Bean
		public RedisConnectionFactory redisConnectionFactory() {
			return mock(RedisConnectionFactory.class);
		}

		@Bean
		public RedisMessageListenerContainer redisMessageListenerContainer() {
			return mock(RedisMessageListenerContainer.class);
		}

		@Bean
		@SuppressWarnings("unchecked")
		public RedisSerializer<Object> redisSerializer() {
			RedisSerializer<Object> serializer = mock(RedisSerializer.class);
			when(serializer.deserialize("hello".getBytes(StandardCharsets.UTF_8))).thenReturn("decoded-hello");
			return serializer;
		}
	}

	@Configuration
	static class LazyRedisTestConfig {
		static final AtomicBoolean CONTAINER_CREATED = new AtomicBoolean(false);
		static final AtomicBoolean SERIALIZER_CREATED = new AtomicBoolean(false);

		@Bean
		@Lazy
		public BladeRedis bladeRedis() {
			return mock(BladeRedis.class);
		}

		@Bean
		@Lazy
		public RedisConnectionFactory redisConnectionFactory() {
			return mock(RedisConnectionFactory.class);
		}

		@Bean
		@Lazy
		public RedisMessageListenerContainer redisMessageListenerContainer() {
			CONTAINER_CREATED.set(true);
			return mock(RedisMessageListenerContainer.class);
		}

		@Bean
		@Lazy
		@SuppressWarnings("unchecked")
		public RedisSerializer<Object> redisSerializer() {
			SERIALIZER_CREATED.set(true);
			return mock(RedisSerializer.class);
		}

		@Bean
		@Lazy
		public RPubSubPublisher topicEventPublisher() {
			return mock(RPubSubPublisher.class);
		}

		@Bean
		public String regularBean() {
			return "plain";
		}
	}

	@Configuration
	static class NoListenerBeanConfig {
		@Bean
		public String regularBean() {
			return "plain";
		}
	}

	public static class SampleListener {
		final AtomicReference<RPubSubEvent<Object>> received = new AtomicReference<>();

		@RPubSubListener("orders:events")
		public void onEvent(RPubSubEvent<Object> event) {
			received.set(event);
		}
	}

	@Configuration
	static class WithListenerBeanConfig {
		@Bean
		public SampleListener sampleListener() {
			return new SampleListener();
		}
	}

	@Test
	void detectorDoesNotTriggerPrematureInitOrBppCheckerWarningsWhenNoListenersExist(CapturedOutput output) {
		BaseRedisTestConfig.CONTAINER_SEEN_BY_PEER_BPP.set(false);

		try (AnnotationConfigApplicationContext ctx = new AnnotationConfigApplicationContext()) {
			ctx.register(BaseRedisTestConfig.class, NoListenerBeanConfig.class, RedisPubSubConfiguration.class);
			ctx.refresh();

			assertTrue(BaseRedisTestConfig.CONTAINER_SEEN_BY_PEER_BPP.get());
		}

		assertFalse(output.getAll().contains("is not eligible for getting processed by all BeanPostProcessors"));
	}

	@Test
	void detectorDoesNotPullLazyRedisBeansWhenNoListenersExist() {
		LazyRedisTestConfig.CONTAINER_CREATED.set(false);
		LazyRedisTestConfig.SERIALIZER_CREATED.set(false);
		AtomicBoolean containerRequestedByDetector = new AtomicBoolean(false);
		AtomicBoolean serializerRequestedByDetector = new AtomicBoolean(false);

		try (AnnotationConfigApplicationContext ctx = new AnnotationConfigApplicationContext()) {
			ctx.register(LazyRedisTestConfig.class);
			ObjectProvider<RedisMessageListenerContainer> containerProvider = new ObjectProvider<>() {
				@Override
				public RedisMessageListenerContainer getObject() {
					containerRequestedByDetector.set(true);
					return ctx.getBean(RedisMessageListenerContainer.class);
				}

				@Override
				public RedisMessageListenerContainer getObject(Object... args) {
					return getObject();
				}

				@Override
				public RedisMessageListenerContainer getIfAvailable() {
					return getObject();
				}

				@Override
				public RedisMessageListenerContainer getIfUnique() {
					return getObject();
				}
			};
			ObjectProvider<RedisSerializer<Object>> serializerProvider = new ObjectProvider<>() {
				@Override
				public RedisSerializer<Object> getObject() {
					serializerRequestedByDetector.set(true);
					return ctx.<RedisSerializer<Object>>getBeanProvider(ResolvableType.forClassWithGenerics(RedisSerializer.class, Object.class)).getObject();
				}

				@Override
				public RedisSerializer<Object> getObject(Object... args) {
					return getObject();
				}

				@Override
				public RedisSerializer<Object> getIfAvailable() {
					return getObject();
				}

				@Override
				public RedisSerializer<Object> getIfUnique() {
					return getObject();
				}
			};
			ctx.registerBean("topicListenerDetector", RPubSubListenerDetector.class,
				() -> RedisPubSubConfiguration.topicListenerDetector(containerProvider, serializerProvider));
			ctx.refresh();

			assertFalse(containerRequestedByDetector.get());
			assertFalse(serializerRequestedByDetector.get());
			assertFalse(LazyRedisTestConfig.SERIALIZER_CREATED.get());
		}
	}

	@Test
	void detectorLazilyResolvesRedisBeansAndInvokesAnnotatedListener() {
		try (AnnotationConfigApplicationContext ctx = new AnnotationConfigApplicationContext()) {
			ctx.register(BaseRedisTestConfig.class, WithListenerBeanConfig.class, RedisPubSubConfiguration.class);
			ctx.refresh();

			RedisMessageListenerContainer container = ctx.getBean(RedisMessageListenerContainer.class);
			SampleListener sampleListener = ctx.getBean(SampleListener.class);

			ArgumentCaptor<MessageListener> listenerCaptor = ArgumentCaptor.forClass(MessageListener.class);
			ArgumentCaptor<Topic> topicCaptor = ArgumentCaptor.forClass(Topic.class);
			verify(container).addMessageListener(listenerCaptor.capture(), topicCaptor.capture());

			assertEquals(ChannelTopic.of("orders:events"), topicCaptor.getValue());
			DefaultMessage message = new DefaultMessage(
				"orders:events".getBytes(StandardCharsets.UTF_8),
				"hello".getBytes(StandardCharsets.UTF_8)
			);
			listenerCaptor.getValue().onMessage(message, null);

			RPubSubEvent<Object> event = sampleListener.received.get();
			assertNotNull(event);
			assertEquals("orders:events", event.getChannel());
			assertEquals("decoded-hello", event.getMsg());
		}
	}
}
