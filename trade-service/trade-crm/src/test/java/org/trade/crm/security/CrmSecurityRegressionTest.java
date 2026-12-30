package org.trade.crm.security;

import com.tencentcloudapi.faceid.v20180301.models.DetectInfoBestFrame;
import com.tencentcloudapi.faceid.v20180301.models.DetectInfoText;
import com.tencentcloudapi.faceid.v20180301.models.GetDetectInfoEnhancedResponse;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.system.entity.User;
import org.springblade.system.feign.ISysClient;
import org.springblade.system.feign.IUserClient;
import org.springblade.system.feign.IUserSearchClient;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;
import org.trade.crm.client.ClientRegisterApiController;
import org.trade.crm.client.ParamPublicApiController;
import org.trade.crm.constant.KeyConstant;
import org.trade.crm.dto.FaceAuthUpdateDTO;
import org.trade.crm.entity.ClientEntity;
import org.trade.crm.feign.ClientImpl;
import org.trade.crm.mapper.KycAuthMapper;
import org.trade.crm.service.IClientGroupService;
import org.trade.crm.service.IClientService;
import org.trade.crm.service.IUserService;
import org.trade.crm.service.impl.KycAuthServiceImpl;
import org.trade.crm.serviceUtils.ISendEmailService;
import org.trade.crm.serviceUtils.ISendSmsService;
import org.trade.crm.util.OtpGuard;
import org.trade.crm.vo.ClientSaveReqVO;
import org.trade.crm.vo.save.ClientForgePasswordVO;

import java.util.Collections;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CrmSecurityRegressionTest {

	@Test
	void paramPublicApiHandlesShortCodesWithoutStringIndexOutOfBounds() {
		ISysClient sysClient = mock(ISysClient.class);
		when(sysClient.getParamValue("trade.recharge")).thenReturn(R.data("EMAIL"));
		ParamPublicApiController controller = new ParamPublicApiController(null, null, sysClient, null);

		try (MockedStatic<I18nUtil> i18n = mockStatic(I18nUtil.class)) {
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("invalid param");

			assertThrows(IllegalArgumentException.class, () -> controller.param("a"));
			assertThrows(IllegalArgumentException.class, () -> controller.param("test"));
			assertThrows(IllegalArgumentException.class, () -> controller.param(""));
			assertThrows(IllegalArgumentException.class, () -> controller.param(null));

			R<String> ok = controller.param("trade.recharge");
			assertTrue(ok.isSuccess());
			assertEquals("EMAIL", ok.getData());
		}
	}

	@Test
	void clientImplModifyPwdRejectsEmptyAccountListAndAdminTargets() {
		IClientService clientService = mock(IClientService.class);
		IUserClient userClient = mock(IUserClient.class);
		IUserSearchClient userSearchClient = mock(IUserSearchClient.class);
		IClientGroupService clientGroupService = mock(IClientGroupService.class);

		ClientImpl impl = new ClientImpl(clientService, userClient, userSearchClient, clientGroupService);

		// Empty result list must throw IllegalArgumentException, never IndexOutOfBoundsException
		when(userSearchClient.selectUserAccount(any())).thenReturn(R.data(Collections.emptyList()));
		ClientSaveReqVO missingReq = new ClientSaveReqVO();
		missingReq.setPhone("13900000000");
		missingReq.setPassword("newpass");
		assertThrows(IllegalArgumentException.class, () -> impl.modifyPwd(missingReq));

		// Admin account (not in crm_client / non-client role) must be rejected
		User admin = new User();
		admin.setId(1L);
		admin.setRoleId("1123598816738675201");
		when(userSearchClient.selectUserAccount(any())).thenReturn(R.data(List.of("admin")));
		when(userClient.userByAccount("000000", "admin")).thenReturn(R.data(admin));
		when(clientService.getClientInfo(1L)).thenReturn(null);
		assertThrows(IllegalArgumentException.class, () -> impl.modifyPwd(missingReq));
		verify(userClient, never()).editPassword(any());

		// Legitimate client email lookup succeeds
		User clientUser = new User();
		clientUser.setId(9001L);
		clientUser.setRoleId("1792377441658871810");
		ClientEntity clientEntity = new ClientEntity();
		clientEntity.setId(9001L);
		when(userSearchClient.selectUserAccount(any())).thenReturn(R.data(List.of("8009001")));
		when(userClient.userByAccount("000000", "8009001")).thenReturn(R.data(clientUser));
		when(clientService.getClientInfo(9001L)).thenReturn(clientEntity);
		when(userClient.editPassword(any())).thenReturn(R.data(true));

		ClientSaveReqVO emailReq = new ClientSaveReqVO();
		emailReq.setEmail("client@example.com");
		emailReq.setPassword("md5pass");
		R<?> res = impl.modifyPwd(emailReq);
		assertTrue(res.isSuccess());
		verify(userClient, times(1)).editPassword(any());
	}

	@Test
	@SuppressWarnings("unchecked")
	void otpGuardConsumesOnSuccessAndInvalidatesAfterFiveFailures() {
		RedisTemplate<Object, Object> redis = mock(RedisTemplate.class);
		ValueOperations<Object, Object> ops = mock(ValueOperations.class);
		when(redis.opsForValue()).thenReturn(ops);
		AtomicLong counter = new AtomicLong(0);
		when(ops.increment(anyString(), eq(1L))).thenAnswer(inv -> counter.incrementAndGet());

		String key = "code:email:test@example.com";
		for (int i = 1; i <= 4; i++) {
			assertThrows(IllegalArgumentException.class,
				() -> OtpGuard.verifyAndConsume(redis, key, () -> { throw new IllegalArgumentException("bad"); }));
		}
		verify(redis).expire(OtpGuard.failKey(key), 600L, TimeUnit.SECONDS);
		verify(redis, never()).delete(key);

		// 5th failure invalidates the OTP key
		assertThrows(IllegalArgumentException.class,
			() -> OtpGuard.verifyAndConsume(redis, key, () -> { throw new IllegalArgumentException("bad"); }));
		verify(redis).delete(key);
		verify(redis).delete(OtpGuard.failKey(key));

		// Success immediately consumes the OTP key
		clearInvocations(redis);
		assertDoesNotThrow(() -> OtpGuard.verifyAndConsume(redis, key, () -> {}));
		verify(redis).delete(key);
		verify(redis).delete(OtpGuard.failKey(key));
	}

	@Test
	@SuppressWarnings("unchecked")
	void forgetPasswordConsumesOtpAndBlocksAdminAccountReset() {
		IClientService clientService = mock(IClientService.class);
		IUserSearchClient userSearchClient = mock(IUserSearchClient.class);
		IUserClient userClient = mock(IUserClient.class);
		IUserService userService = mock(IUserService.class);
		RedisTemplate<Object, Object> redis = mock(RedisTemplate.class);
		ValueOperations<Object, Object> ops = mock(ValueOperations.class);
		when(redis.opsForValue()).thenReturn(ops);

		String key = KeyConstant.CODE_KEY_PREFIX + KeyConstant.VALIDATE_CODE_EMAIL + "admin@example.com";
		when(ops.get(key)).thenReturn(123789);
		when(userSearchClient.selectUserAccount(any())).thenReturn(R.data(List.of("admin")));
		User admin = new User();
		admin.setId(1L);
		admin.setRoleId("1123598816738675201");
		when(userClient.userByAccount("000000", "admin")).thenReturn(R.data(admin));
		when(clientService.getById(1L)).thenReturn(null);

		ClientRegisterApiController controller = new ClientRegisterApiController(
			clientService, null, userSearchClient, userClient, userService, null,
			mock(ISendEmailService.class), mock(ISendSmsService.class), redis);

		ClientForgePasswordVO req = new ClientForgePasswordVO();
		req.setEmailOrPhone("admin@example.com");
		req.setValidateCode(123789);
		req.setNewPassword("hacked");

		try (MockedStatic<I18nUtil> i18n = mockStatic(I18nUtil.class)) {
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("not_user");
			i18n.when(() -> I18nUtil.language(anyString(), any())).thenReturn("not_user");
			assertThrows(IllegalArgumentException.class, () -> controller.forgetPasswordEmail(req));
		}
		verify(redis).delete(key);
		verify(userService, never()).editPwd(any(User.class), anyString());
	}

	@Test
	void updateFaceResultRejectsCrossUserBizTokenReplayAndSupportsJobContext() {
		KycAuthMapper mapper = mock(KycAuthMapper.class);
		IClientService clientService = mock(IClientService.class);
		IUserClient userClient = mock(IUserClient.class);
		ISendSmsService sendSmsService = mock(ISendSmsService.class);

		KycAuthServiceImpl svc = spy(new KycAuthServiceImpl());
		ReflectionTestUtils.setField(svc, "baseMapper", mapper);
		ReflectionTestUtils.setField(svc, "clientService", clientService);
		ReflectionTestUtils.setField(svc, "userClient", userClient);
		ReflectionTestUtils.setField(svc, "sendSmsService", sendSmsService);

		ClientEntity attacker = new ClientEntity();
		attacker.setId(200L);
		attacker.setIsBaseAuth(true);
		attacker.setBizToken("attacker-own-token");
		when(clientService.getById(200L)).thenReturn(attacker);

		FaceAuthUpdateDTO replay = new FaceAuthUpdateDTO();
		replay.setBizToken("victim-approved-token");

		try (MockedStatic<AuthUtil> auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(200L);
			assertEquals(Boolean.FALSE, svc.updateFaceResult(replay));
		}
		verify(svc, never()).queryFaceIdResult(anyString());
		verify(clientService, never()).saveOrUpdate(any());

		// Matching bizToken via background job (no AuthUtil JWT) clears bizToken and succeeds
		ClientEntity victim = new ClientEntity();
		victim.setId(300L);
		victim.setIsBaseAuth(true);
		victim.setBizToken("victim-approved-token");
		victim.setIdentificationCode("110101199001010011");
		victim.setLastName("Chen");
		victim.setFirstName("Ming");
		when(clientService.getById(300L)).thenReturn(victim);
		when(mapper.selectCount(any())).thenReturn(0L);
		doReturn(true).when(svc).saveOrUpdate(any());
		when(clientService.saveOrUpdate(any())).thenReturn(true);
		when(userClient.updateUserInfo(any())).thenReturn(R.data(true));

		DetectInfoText text = new DetectInfoText();
		text.setErrCode(0L);
		text.setIdCard("110101199001010011");
		GetDetectInfoEnhancedResponse resp = new GetDetectInfoEnhancedResponse();
		resp.setText(text);
		resp.setBestFrame(new DetectInfoBestFrame());
		doReturn(resp).when(svc).queryFaceIdResult("victim-approved-token");

		try (MockedStatic<I18nUtil> i18n = mockStatic(I18nUtil.class)) {
			i18n.when(() -> I18nUtil.language(anyString())).thenReturn("err");
			assertEquals(Boolean.TRUE, svc.updateFaceResultForClient(300L, "victim-approved-token", 0L));
		}
		assertEquals("", victim.getBizToken());
		assertEquals(Boolean.TRUE, victim.getIsKycAuth());
	}
}
