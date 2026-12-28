package org.springblade.system.parity;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.system.parity.dto.ManagerApiKeyRequest;
import org.springblade.system.parity.entity.ManagerApiKeyEntity;
import org.springblade.system.parity.mapper.ManagerApiKeyMapper;
import org.springblade.system.parity.service.ManagerApiKeyParityService;
import org.springblade.system.parity.support.ManagerApiKeyValidator;
import org.springblade.system.parity.vo.ManagerApiKeyCreateResultVO;
import org.springblade.system.parity.vo.ManagerApiKeyVO;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ManagerApiKeyParityTest {

	private final ManagerApiKeyMapper mapper = mock(ManagerApiKeyMapper.class);
	private final ManagerApiKeyParityService service = new ManagerApiKeyParityService(mapper);

	@Test
	void createPersistsOnlySha256HashAndMaskedKeyNeverPlaintextSecret() {
		try (var auth = mockStatic(AuthUtil.class)) {
			BladeUser user = new BladeUser();
			user.setUserId(42L);
			user.setNickName("SecAdmin");
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-sec");
			auth.when(AuthUtil::getUserId).thenReturn(42L);
			auth.when(AuthUtil::getUser).thenReturn(user);

			when(mapper.insert(any(ManagerApiKeyEntity.class))).thenAnswer(inv -> {
				ManagerApiKeyEntity entity = inv.getArgument(0);
				entity.setId(5001L);
				return 1;
			});

			ManagerApiKeyRequest req = validRequest();
			req.setActionPermissions(Map.of(
				"customer", List.of("EDIT"),          // EDIT should imply VIEW
				"security", List.of("VIEW", "EDIT")   // read-only module must strip EDIT
			));

			ManagerApiKeyCreateResultVO created = service.create(req);
			String secret = created.getApiKeySecret();
			assertNotNull(secret);
			assertTrue(secret.startsWith("vts_mk_"));
			assertTrue(secret.length() >= 40);

			ArgumentCaptor<ManagerApiKeyEntity> captor = ArgumentCaptor.forClass(ManagerApiKeyEntity.class);
			verify(mapper).insert(captor.capture());
			ManagerApiKeyEntity persisted = captor.getValue();

			assertEquals("tenant-sec", persisted.getTenantId());
			assertNotEquals(secret, persisted.getSecretHash());
			assertEquals(ManagerApiKeyValidator.sha256Hex(secret), persisted.getSecretHash());
			assertEquals(64, persisted.getSecretHash().length());
			assertFalse(persisted.getMaskedKey().contains(secret));
			assertTrue(persisted.getMaskedKey().contains("****"));

			// Verify action permission normalization
			assertEquals(List.of("VIEW", "EDIT"), created.getRecord().getActionPermissions().get("customer"));
			assertEquals(List.of("VIEW"), created.getRecord().getActionPermissions().get("security"));

			// Detail & list must NEVER return plaintext secret (VO has no secret field)
			when(mapper.selectOne(any())).thenReturn(persisted);
			ManagerApiKeyVO detail = service.detail("5001");
			assertEquals(persisted.getMaskedKey(), detail.getMaskedKey());
			assertFalse(detail.toString().contains(secret));
		}
	}

	@Test
	void rotateReplacesSecretHashAndReturnsNewOneTimeSecret() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("000000");
			auth.when(AuthUtil::getUserId).thenReturn(1L);

			ManagerApiKeyEntity existing = new ManagerApiKeyEntity();
			existing.setId(6001L);
			existing.setTenantId("000000");
			existing.setName("OpsKey");
			existing.setKeyType("MANAGER");
			existing.setKeyStatus("ENABLED");
			existing.setSecretHash("0000000000000000000000000000000000000000000000000000000000000000");
			existing.setMaskedKey("vts_mk_old_****0000");
			existing.setAccountGroupScope("*");
			existing.setSymbolGroupScope("*");
			when(mapper.selectOne(any())).thenReturn(existing);

			ManagerApiKeyCreateResultVO rotated = service.rotateSecret("6001");
			assertNotNull(rotated.getApiKeySecret());
			assertEquals(ManagerApiKeyValidator.sha256Hex(rotated.getApiKeySecret()), existing.getSecretHash());
			assertNotEquals("vts_mk_old_****0000", existing.getMaskedKey());
			verify(mapper).updateById(existing);
		}
	}

	@Test
	void rejectsInvalidCidrWildcardAndLoopbackWebhookUrls() {
		ManagerApiKeyRequest badCidr = validRequest();
		badCidr.setIpWhitelist(List.of("192.168.1.0/33"));
		assertThrows(ServiceException.class, () -> service.create(badCidr));

		ManagerApiKeyRequest badWildcard = validRequest();
		badWildcard.setAccountGroupScope("!!vip/*");
		assertThrows(ServiceException.class, () -> service.create(badWildcard));

		ManagerApiKeyRequest loopbackWebhook = validRequest();
		loopbackWebhook.setWebhookUrl("http://127.0.0.1:8080/hook");
		assertThrows(ServiceException.class, () -> service.create(loopbackWebhook));

		ManagerApiKeyRequest localhostWebhook = validRequest();
		localhostWebhook.setWebhookUrl("https://localhost/hook");
		assertThrows(ServiceException.class, () -> service.create(localhostWebhook));

		ManagerApiKeyRequest metadataWebhook = validRequest();
		metadataWebhook.setWebhookUrl("http://169.254.169.254/latest/meta-data");
		assertThrows(ServiceException.class, () -> service.create(metadataWebhook));
	}

	@Test
	void failsClosedWhenTenantContextIsMissing() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn(null);
			ServiceException ex = assertThrows(ServiceException.class, () -> service.list(1, 20, null, null));
			assertEquals("缺少租户上下文", ex.getMessage());
			verifyNoInteractions(mapper);
		}
	}

	private static ManagerApiKeyRequest validRequest() {
		ManagerApiKeyRequest req = new ManagerApiKeyRequest();
		req.setName("Integration Key");
		req.setType("MANAGER");
		req.setStatus("ENABLED");
		req.setAccountGroupScope("real/*, !real/test");
		req.setSymbolGroupScope("forex/*");
		req.setIpWhitelist(List.of("203.0.113.10", "198.51.100.0/24"));
		req.setWebhookUrl("https://hooks.example.com/vts/events");
		return req;
	}
}
