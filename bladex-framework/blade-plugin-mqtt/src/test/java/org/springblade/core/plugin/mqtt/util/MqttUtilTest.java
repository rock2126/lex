package org.springblade.core.plugin.mqtt.util;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springblade.core.plugin.mqtt.config.MqttConfiguration;
import org.springblade.core.tool.utils.SpringUtil;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.support.GenericApplicationContext;
import org.springframework.integration.mqtt.inbound.MqttPahoMessageDrivenChannelAdapter;
import org.springframework.mock.env.MockEnvironment;

import java.lang.reflect.Field;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(OutputCaptureExtension.class)
class MqttUtilTest {

	private GenericApplicationContext context;
	private MqttConfiguration mqttConfiguration;
	private MqttPahoMessageDrivenChannelAdapter adapter;

	@BeforeEach
	void setUp() throws Exception {
		resetStaticCache();
		mqttConfiguration = mock(MqttConfiguration.class);
		adapter = mock(MqttPahoMessageDrivenChannelAdapter.class);
		when(mqttConfiguration.getClientId()).thenReturn("test-client");
		when(mqttConfiguration.getAdapter()).thenReturn(adapter);

		context = new GenericApplicationContext();
		context.setEnvironment(new MockEnvironment().withProperty("blade.plugin.mqtt.enabled", "true"));
		context.registerBean(MqttConfiguration.class, () -> mqttConfiguration);
		context.refresh();
		new SpringUtil().setApplicationContext(context);
	}

	@AfterEach
	void tearDown() throws Exception {
		resetStaticCache();
		if (context != null) {
			context.close();
		}
		new SpringUtil().setApplicationContext(null);
	}

	private static void resetStaticCache() throws Exception {
		Field configField = MqttUtil.class.getDeclaredField("mqttConfiguration");
		configField.setAccessible(true);
		configField.set(null, null);
		Field propsField = MqttUtil.class.getDeclaredField("properties");
		propsField.setAccessible(true);
		propsField.set(null, null);
	}

	@Test
	void removeListenTopicDoesNotWarnWhenAllTopicsWereSubscribed(CapturedOutput output) {
		when(adapter.getTopic()).thenReturn(new String[]{"dev@@p2p@@user1", "dev@@p2p@@user2"});

		assertTrue(MqttUtil.removeListenTopic("dev@@p2p@@user1"));

		verify(adapter).removeTopic("dev@@p2p@@user1");
		assertTrue(output.getAll().contains("移除主题[[dev@@p2p@@user1]]"));
		assertFalse(output.getAll().contains("未订阅主题"));
	}

	@Test
	void removeListenTopicLogsOnlyActuallyUnsubscribedTopics(CapturedOutput output) {
		when(adapter.getTopic()).thenReturn(new String[]{"dev@@p2p@@user1"});

		assertTrue(MqttUtil.removeListenTopic(List.of("dev@@p2p@@user1", "dev@@p2p@@missing")));

		verify(adapter).removeTopic("dev@@p2p@@user1");
		verify(adapter, never()).removeTopic("dev@@p2p@@missing");
		assertTrue(output.getAll().contains("移除主题[[dev@@p2p@@user1]]"));
		assertTrue(output.getAll().contains("未订阅主题[[dev@@p2p@@missing]]"));
	}

	@Test
	void removeListenTopicWarnsWithoutCallingRemoveWhenTopicNotSubscribed(CapturedOutput output) {
		when(adapter.getTopic()).thenReturn(new String[]{"dev@@p2p@@other"});

		assertTrue(MqttUtil.removeListenTopic("dev@@p2p@@missing"));

		verify(adapter, never()).removeTopic("dev@@p2p@@missing");
		assertFalse(output.getAll().contains("移除主题"));
		assertTrue(output.getAll().contains("未订阅主题[[dev@@p2p@@missing]]"));
	}
}
