package org.springblade.common.apikey;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ApiKeyCidrMatcherTest {

	@Test
	void emptyOrNullWhitelistAllowsAnyCaller() {
		assertTrue(ApiKeyCidrMatcher.isAllowed("203.0.113.10", null));
		assertTrue(ApiKeyCidrMatcher.isAllowed("203.0.113.10", List.of()));
		assertTrue(ApiKeyCidrMatcher.isAllowed("invalid-ip", List.of()));
	}

	@Test
	void matchesExactIpv4AndCidrRangesStrictly() {
		List<String> whitelist = List.of("203.0.113.10", "198.51.100.0/24", "10.0.0.0/8");
		assertTrue(ApiKeyCidrMatcher.isAllowed("203.0.113.10", whitelist));
		assertFalse(ApiKeyCidrMatcher.isAllowed("203.0.113.11", whitelist));
		assertTrue(ApiKeyCidrMatcher.isAllowed("198.51.100.255", whitelist));
		assertFalse(ApiKeyCidrMatcher.isAllowed("198.51.101.1", whitelist));
		assertTrue(ApiKeyCidrMatcher.isAllowed("10.254.1.9", whitelist));
		assertTrue(ApiKeyCidrMatcher.isAllowed("::ffff:203.0.113.10", whitelist));
	}

	@Test
	void handlesZeroAndThirtyTwoPrefixCidr() {
		assertTrue(ApiKeyCidrMatcher.isAllowed("8.8.8.8", List.of("0.0.0.0/0")));
		assertTrue(ApiKeyCidrMatcher.isAllowed("203.0.113.5", List.of("203.0.113.5/32")));
		assertFalse(ApiKeyCidrMatcher.isAllowed("203.0.113.6", List.of("203.0.113.5/32")));
	}

	@Test
	void failsClosedOnInvalidClientIpOrMalformedWhitelistEntries() {
		List<String> whitelist = List.of("203.0.113.10");
		assertFalse(ApiKeyCidrMatcher.isAllowed(null, whitelist));
		assertFalse(ApiKeyCidrMatcher.isAllowed("", whitelist));
		assertFalse(ApiKeyCidrMatcher.isAllowed("not-an-ip", whitelist));
		assertFalse(ApiKeyCidrMatcher.isAllowed("203.0.113.999", whitelist));
		assertFalse(ApiKeyCidrMatcher.isAllowed("203.0.113.010", whitelist));

		assertFalse(ApiKeyCidrMatcher.isAllowed("203.0.113.10", List.of("203.0.113.10/33")));
		assertFalse(ApiKeyCidrMatcher.isAllowed("203.0.113.10", List.of("203.0.113.10/-1")));
		assertFalse(ApiKeyCidrMatcher.isAllowed("203.0.113.10", List.of("203.0.113.10/08")));
		assertFalse(ApiKeyCidrMatcher.isValidCidrOrIpv4("192.168.1.1/33"));
		assertFalse(ApiKeyCidrMatcher.isValidCidrOrIpv4("01.2.3.4"));
		assertTrue(ApiKeyCidrMatcher.isValidCidrOrIpv4("192.168.1.0/24"));
	}
}
