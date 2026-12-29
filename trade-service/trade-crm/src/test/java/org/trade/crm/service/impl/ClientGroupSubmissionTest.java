package org.trade.crm.service.impl;

import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.springblade.common.utils.I18nUtil;
import org.springframework.test.util.ReflectionTestUtils;
import org.trade.crm.entity.ClientGroupEntity;
import org.trade.crm.mapper.ClientGroupMapper;
import java.util.List;
import org.trade.crm.enums.KycAuthEnum;
import org.trade.crm.enums.RegisterWay;
import org.trade.crm.vo.save.ClientGroupSaveVO;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ClientGroupSubmissionTest {
	private final ClientGroupServiceImpl service = new ClientGroupServiceImpl();
	private final ClientGroupMapper mapper = mock(ClientGroupMapper.class);

	ClientGroupSubmissionTest() {
		ReflectionTestUtils.setField(service, "baseMapper", mapper);
		when(mapper.insert(any(ClientGroupEntity.class))).thenReturn(1);
		when(mapper.updateById(any(ClientGroupEntity.class))).thenReturn(1);
		when(mapper.enabledGroupTypes("20")).thenReturn(List.of(true));
		when(mapper.enabledGroupTypes("10,20")).thenReturn(List.of(false, true));
		when(mapper.enabledGroupTypes("20,99")).thenReturn(List.of(true));
	}

	private boolean save(ClientGroupEntity group) {
		try (var messages = mockStatic(I18nUtil.class)) {
			return service.saveConfiguredGroup(group);
		}
	}

	@Test
	void demoOnlyClearsStaleChannelsOnEdit() {
		var group = new ClientGroupEntity();
		group.setId(5L);
		group.setAccountGroupId("20");
		group.setPayWay("4");
		group.setWithdrawalWay("5");
		assertTrue(save(group));
		verify(mapper).updateById(argThat((ClientGroupEntity saved) ->
			"".equals(saved.getPayWay()) && "".equals(saved.getWithdrawalWay())));
	}

	@Test
	void unknownGroupCannotLookLikeDemoAndMixedRequiresPayment() {
		var group = new ClientGroupEntity();
		group.setAccountGroupId("20,99");
		assertThrows(IllegalArgumentException.class, () -> save(group));
		group.setAccountGroupId("10,20");
		assertThrows(IllegalArgumentException.class, () -> save(group));
		verify(mapper, never()).insert(any(ClientGroupEntity.class));
		group.setPayWay("4");
		assertTrue(save(group));
		assertEquals("4", group.getPayWay());
	}

	@Test
	void allowsNoFundingBeforeAccountTypeLookupButRequiresWellFormedGroupIds() {
		ClientGroupSaveVO request = new ClientGroupSaveVO();
		request.setGroupName("Demo");
		request.setCode("demo");
		request.setKycAuth(KycAuthEnum.NOT);
		request.setRegisterWay(RegisterWay.EMAIL);
		request.setAccountGroupId("20");
		try (var factory = Validation.buildDefaultValidatorFactory()) {
			var validator = factory.getValidator();
			assertTrue(validator.validate(request).isEmpty());
			for (String ids : new String[]{null, "", "0", "-1", "20,", "1,abc", "2,,3", "2, 3"}) {
				request.setAccountGroupId(ids);
				assertFalse(validator.validate(request).isEmpty());
			}
		}
	}
}
