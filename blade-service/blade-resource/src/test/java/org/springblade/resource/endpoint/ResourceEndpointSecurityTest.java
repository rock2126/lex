package org.springblade.resource.endpoint;

import org.junit.jupiter.api.Test;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tool.constant.RoleConstant;
import org.springblade.resource.controller.WebsiteController;
import org.springframework.web.multipart.MultipartFile;

import static org.junit.jupiter.api.Assertions.*;

class ResourceEndpointSecurityTest {

	@Test
	void ossAdminEndpointsRequireAdminRoleAndPublicPutFileRequiresAuth() throws Exception {
		assertEquals(RoleConstant.HAS_ROLE_ADMIN,
			OssEndpoint.class.getMethod("copyFile", String.class, String.class, String.class).getAnnotation(PreAuth.class).value());
		assertEquals(RoleConstant.HAS_ROLE_ADMIN,
			OssEndpoint.class.getMethod("statFile", String.class).getAnnotation(PreAuth.class).value());
		assertEquals(RoleConstant.HAS_ROLE_ADMIN,
			OssEndpoint.class.getMethod("filePath", String.class).getAnnotation(PreAuth.class).value());
		assertEquals(RoleConstant.HAS_ROLE_ADMIN,
			OssEndpoint.class.getMethod("fileLink", String.class).getAnnotation(PreAuth.class).value());
		assertEquals(RoleConstant.HAS_ROLE_ADMIN,
			OssEndpoint.class.getMethod("putFile", String.class, MultipartFile.class).getAnnotation(PreAuth.class).value());
		assertEquals(RoleConstant.HAS_ROLE_ADMIN,
			OssEndpoint.class.getMethod("putFileAttach", MultipartFile.class).getAnnotation(PreAuth.class).value());
		assertEquals(RoleConstant.HAS_ROLE_ADMIN,
			OssEndpoint.class.getMethod("putFileAttach", String.class, MultipartFile.class).getAnnotation(PreAuth.class).value());
		assertEquals("hasAuth()",
			OssEndpoint.class.getMethod("putFile", MultipartFile.class).getAnnotation(PreAuth.class).value());
	}

	@Test
	void smsAndWebsiteControllersDenyClientAndAgentRoles() {
		PreAuth smsAuth = SmsEndpoint.class.getAnnotation(PreAuth.class);
		PreAuth websiteAuth = WebsiteController.class.getAnnotation(PreAuth.class);
		assertNotNull(smsAuth);
		assertNotNull(websiteAuth);
		assertTrue(smsAuth.value().contains("!hasAnyRole('client', 'agent')"));
		assertTrue(websiteAuth.value().contains("!hasAnyRole('client', 'agent')"));
	}
}
