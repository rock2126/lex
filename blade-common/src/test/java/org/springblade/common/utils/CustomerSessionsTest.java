package org.springblade.common.utils;

import org.junit.jupiter.api.Test;
import java.util.Date;
import static org.junit.jupiter.api.Assertions.*;

class CustomerSessionsTest {
	@Test
	void honorsBothRevocationCutoffsDuringTheRename() {
		var cutoffs = java.util.Map.of("vts:crm:revoked-through:t:42", "2000", "lex:crm:revoked-through:t:42", "1000");
		assertEquals("lex:crm:revoked-through:t:42", CustomerSessions.key("t", 42));
		assertTrue(CustomerSessions.isRevoked(cutoffs::get, "t", 42, new Date(1500)));
		assertFalse(CustomerSessions.isRevoked(cutoffs::get, "t", 42, new Date(2001)));
		assertFalse(CustomerSessions.isRevoked(cutoffs::get, "other", 42, new Date(1000)));
		assertTrue(CustomerSessions.isRevoked(java.util.Map.of("lex:crm:revoked-through:t:42", "2000")::get,
			"t", 42, new Date(1500)));
	}

	@Test
	void revokesOnlyTokensAtOrBeforeTheCutoffIncludingOlderUndatedTokens() {
		assertFalse(CustomerSessions.revoked(null, null));
		assertTrue(CustomerSessions.revoked("1000", null));
		assertTrue(CustomerSessions.revoked("1000", new Date(1000)));
		assertFalse(CustomerSessions.revoked("1000", new Date(2000)));
		assertNotEquals(CustomerSessions.key("a", 42), CustomerSessions.key("b", 42));
	}
}
