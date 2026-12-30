package org.trade.crm.util;

import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.concurrent.TimeUnit;

/**
 * Enforces single-use OTP consumption and per-key failed-attempt lockout.
 */
public final class OtpGuard {

	public static final int MAX_FAILED_ATTEMPTS = 5;
	private static final long FAIL_WINDOW_SECONDS = 600L;

	private OtpGuard() {
	}

	public static String failKey(String dataKey) {
		return dataKey + ":fail";
	}

	public static void verifyAndConsume(RedisTemplate redisTemplate, String dataKey, Runnable verifier) {
		String failKey = dataKey != null ? failKey(dataKey) : null;
		try {
			verifier.run();
		} catch (RuntimeException ex) {
			recordFailure(redisTemplate, dataKey, failKey);
			throw ex;
		}
		if (redisTemplate != null && dataKey != null) {
			redisTemplate.delete(dataKey);
			redisTemplate.delete(failKey);
		}
	}

	private static void recordFailure(RedisTemplate redisTemplate, String dataKey, String failKey) {
		if (redisTemplate == null || dataKey == null || failKey == null) {
			return;
		}
		ValueOperations ops = redisTemplate.opsForValue();
		if (ops == null) {
			return;
		}
		Long attempts = ops.increment(failKey, 1L);
		if (attempts == null) {
			return;
		}
		if (attempts == 1L) {
			redisTemplate.expire(failKey, FAIL_WINDOW_SECONDS, TimeUnit.SECONDS);
		}
		if (attempts >= MAX_FAILED_ATTEMPTS) {
			redisTemplate.delete(dataKey);
			redisTemplate.delete(failKey);
		}
	}
}
