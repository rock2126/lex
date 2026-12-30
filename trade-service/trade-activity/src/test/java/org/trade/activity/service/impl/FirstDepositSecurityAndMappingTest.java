package org.trade.activity.service.impl;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import org.junit.jupiter.api.Test;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.system.entity.User;
import org.springblade.system.feign.IUserClient;
import org.trade.activity.api.FirstDepositConfigApiController;
import org.trade.activity.api.FirstDepositOrderApiController;
import org.trade.activity.dto.FirstDepositOrderDTO;
import org.trade.activity.dto.MyActivityListDTO;
import org.trade.activity.mapper.FirstDepositOrderMapper;
import org.trade.activity.service.IFirstDepositConfigService;
import org.trade.activity.vo.FirstDepositConfigVO;
import org.trade.activity.vo.FirstDepositOrderVO;
import org.trade.activity.vo.MyActivityListVO;

import java.lang.reflect.Field;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class FirstDepositSecurityAndMappingTest {

	private static void inject(Object target, String name, Object value) throws Exception {
		Field f = target.getClass().getDeclaredField(name);
		f.setAccessible(true);
		f.set(target, value);
	}

	@Test
	void adminActivityControllersDenyClientAndAgentRoles() {
		PreAuth cfg = FirstDepositConfigApiController.class.getAnnotation(PreAuth.class);
		PreAuth ord = FirstDepositOrderApiController.class.getAnnotation(PreAuth.class);
		assertNotNull(cfg);
		assertNotNull(ord);
		assertTrue(cfg.value().contains("!hasAnyRole('client', 'agent')"));
		assertTrue(ord.value().contains("!hasAnyRole('client', 'agent')"));
	}

	@Test
	void myActivityPageUsesAuthenticatedUserIdInsteadOfHardcodedId() throws Exception {
		var service = new FirstDepositOrderServiceImpl();
		var mapper = mock(FirstDepositOrderMapper.class);
		var configService = mock(IFirstDepositConfigService.class);
		inject(service, "firstDepositOrderMapper", mapper);
		inject(service, "firstDepositConfigService", configService);

		var row = new MyActivityListVO();
		row.setEndTime(new Date(System.currentTimeMillis() + 3600_000));
		row.setStatus(true);
		when(mapper.myActivityPage(any(), any())).thenReturn(new Page<MyActivityListVO>().setRecords(List.of(row)));
		var cfg = new FirstDepositConfigVO();
		cfg.setActivityName("Welcome Bonus");
		when(configService.firstDepositConfigQuery()).thenReturn(cfg);

		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(424242L);
			var dto = new MyActivityListDTO();
			dto.setUserId(999999L); // attacker attempt must be overwritten
			IPage<MyActivityListVO> page = service.myActivityPage(new Page<>(1, 10), dto);
			assertEquals(424242L, dto.getUserId());
			assertEquals(1, page.getRecords().size());
			assertEquals("Welcome Bonus", page.getRecords().get(0).getActivityName());

			auth.when(AuthUtil::getUserId).thenReturn(-1L);
			assertThrows(IllegalArgumentException.class, () -> service.myActivityPage(new Page<>(1, 10), new MyActivityListDTO()));
		}
	}

	@Test
	void selectOrderPagePopulatesUserEmailAndPhoneWithoutClassCastException() throws Exception {
		var service = new FirstDepositOrderServiceImpl();
		var mapper = mock(FirstDepositOrderMapper.class);
		var userClient = mock(IUserClient.class);
		inject(service, "firstDepositOrderMapper", mapper);
		inject(service, "userClient", userClient);

		var vo = new FirstDepositOrderVO();
		vo.setUserId(1001L);
		when(mapper.selectOrderPage(any(), any())).thenReturn(new Page<FirstDepositOrderVO>().setRecords(List.of(vo)));

		var u = new User();
		u.setId(1001L);
		u.setEmail("alice@example.com");
		u.setPhone("13800001111");
		when(userClient.userInfoByIdList(List.of(1001L))).thenReturn(R.data(List.of(u)));

		IPage<FirstDepositOrderVO> result = service.selectOrderPage(new Page<>(1, 10), new FirstDepositOrderDTO());
		assertEquals(1, result.getRecords().size());
		assertEquals("alice@example.com", result.getRecords().get(0).getEmail());
		assertEquals("13800001111", result.getRecords().get(0).getPhone());
	}
}
