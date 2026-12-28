package org.springblade.common.utils;

import org.junit.jupiter.api.Test;
import java.util.Date;
import static org.junit.jupiter.api.Assertions.*;

class CustomerSessionsTest {
	@Test
	void revokesOnlyTokensAtOrBeforeTheCutoffIncludingOlderUndatedTokens() {
		assertFalse(CustomerSessions.revoked(null, null));
		assertTrue(CustomerSessions.revoked("1000", null));
		assertTrue(CustomerSessions.revoked("1000", new Date(1000)));
		assertFalse(CustomerSessions.revoked("1000", new Date(2000)));
		assertNotEquals(CustomerSessions.key("a", 42), CustomerSessions.key("b", 42));
	}
}
