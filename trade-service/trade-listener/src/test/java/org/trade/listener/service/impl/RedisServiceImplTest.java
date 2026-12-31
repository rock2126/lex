package org.trade.listener.service.impl;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springblade.core.redis.cache.BladeRedis;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.connection.RedisKeyCommands;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ScanOptions;

import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class RedisServiceImplTest {

	@Test
	@SuppressWarnings("unchecked")
	void getKeysUsesBoundedScanCountAndClosesCursor() throws Exception {
		BladeRedis bladeRedis = mock(BladeRedis.class);
		RedisTemplate<String, Object> redisTemplate = mock(RedisTemplate.class);
		RedisConnection connection = mock(RedisConnection.class);
		RedisKeyCommands keyCommands = mock(RedisKeyCommands.class);
		Cursor<byte[]> cursor = mock(Cursor.class);

		when(bladeRedis.getRedisTemplate()).thenReturn(redisTemplate);
		when(connection.keyCommands()).thenReturn(keyCommands);
		when(keyCommands.scan(any(ScanOptions.class))).thenReturn(cursor);
		when(cursor.hasNext()).thenReturn(true, true, false);
		when(cursor.next()).thenReturn(
			"trade:order:limit:EURUSD:1:buy".getBytes(StandardCharsets.UTF_8),
			"trade:order:limit:EURUSD:1:sell".getBytes(StandardCharsets.UTF_8)
		);
		when(redisTemplate.execute(any(RedisCallback.class))).thenAnswer(inv -> {
			RedisCallback<List<String>> cb = inv.getArgument(0);
			return cb.doInRedis(connection);
		});

		RedisServiceImpl service = new RedisServiceImpl();
		Field field = RedisServiceImpl.class.getDeclaredField("bladeRedis");
		field.setAccessible(true);
		field.set(service, bladeRedis);

		List<String> keys = service.getKeys("trade:order");

		assertEquals(List.of("trade:order:limit:EURUSD:1:buy", "trade:order:limit:EURUSD:1:sell"), keys);
		ArgumentCaptor<ScanOptions> optionsCap = ArgumentCaptor.forClass(ScanOptions.class);
		verify(keyCommands).scan(optionsCap.capture());
		assertEquals(200L, optionsCap.getValue().getCount());
		assertEquals("trade:order:*", optionsCap.getValue().getPattern());
		verify(cursor, times(1)).close();
	}
}
