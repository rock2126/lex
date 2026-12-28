package org.springblade.common.utils;

import java.util.Date;

/** Tenant-scoped revocation cutoff for previously issued customer logins, including stateless sessions. */
public final class CustomerSessions {
	private CustomerSessions() {}

	public static String key(Object tenant, Object user) {
		return "vts:crm:revoked-through:" + tenant + ":" + user;
	}

	public static boolean revoked(Object cutoff, Date issuedAt) {
		if (cutoff == null) return false;
		if (issuedAt == null) return true;
		return issuedAt.getTime() <= Long.parseLong(cutoff.toString());
	}
}
