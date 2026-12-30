package org.springblade.plugin.email.controller;

import org.junit.jupiter.api.Test;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tool.constant.RoleConstant;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class LegacyEmailControllersSecurityTest {

	@Test
	void allLegacyEmailControllersRequireAdminRole() {
		for (Class<?> controller : List.of(
			EmailConfigController.class,
			EmailInboxController.class,
			EmailOutboxController.class,
			EmailPlatAddressController.class,
			EmailPlatFromController.class,
			EmailStrategyController.class,
			EmailTemplateController.class
		)) {
			PreAuth preAuth = controller.getAnnotation(PreAuth.class);
			assertNotNull(preAuth, controller.getSimpleName() + " must declare @PreAuth");
			assertEquals(RoleConstant.HAS_ROLE_ADMIN, preAuth.value(), controller.getSimpleName() + " must require admin role");
		}
	}
}
