package org.springblade.gateway.filter;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AuthFilterInternalOnlyTest {

	private final AuthFilter filter = new AuthFilter(null, null, null, null);

	@Test
	void blocksInternalAgentFeignEndpointsFromExternalAccess() {
		assertTrue(filter.isInternalOnly("/trade-agent/agent/getUserInfo/getUserAccount"));
		assertTrue(filter.isInternalOnly("/trade-agent/agent/getUserInfo/getUserInfo"));
		assertTrue(filter.isInternalOnly("/agent/getUserInfo/getUserAccount"));
		assertTrue(filter.isInternalOnly("/internal/manager-api-key/resolve"));
		assertTrue(filter.isInternalOnly("/blade-system/internal/manager-api-key/resolve"));
	}

	@Test
	void doesNotBlockPublicOrBusinessEndpoints() {
		assertFalse(filter.isInternalOnly("/trade-agent/agent/user/login"));
		assertFalse(filter.isInternalOnly("/trade-agent/agent/users/getUserInfo"));
		assertFalse(filter.isInternalOnly("/trade-agent/agentApi/users/page"));
		assertFalse(filter.isInternalOnly(null));
		assertFalse(filter.isInternalOnly(""));
	}
}
