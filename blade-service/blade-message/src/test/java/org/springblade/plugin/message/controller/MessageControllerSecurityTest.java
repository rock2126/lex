package org.springblade.plugin.message.controller;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import org.junit.jupiter.api.Test;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.plugin.message.entity.Message;
import org.springblade.plugin.message.enums.MessageReadEnum;
import org.springblade.plugin.message.params.MessageParams;
import org.springblade.plugin.message.service.IMessageService;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class MessageControllerSecurityTest {

	@Test
	void detailEnforcesReceiverOwnershipAndHandlesMissingRecordWithoutNpe() {
		IMessageService service = mock(IMessageService.class);
		MessageController controller = new MessageController(service);

		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(100L);
			doReturn(null).when(service).getOne(any(Wrapper.class));

			Message query = new Message();
			query.setId(55L);
			query.setReceiveUser(999L); // attacker supplied other user id
			assertThrows(IllegalArgumentException.class, () -> controller.detail(query));
			assertEquals(100L, query.getReceiveUser());
			verify(service, never()).updateById(any());

			Message owned = new Message();
			owned.setId(55L);
			owned.setReceiveUser(100L);
			owned.setIsRead(MessageReadEnum.UNREAD);
			doReturn(owned).when(service).getOne(any(Wrapper.class));

			var res = controller.detail(query);
			assertTrue(res.isSuccess());
			assertEquals(MessageReadEnum.READ, owned.getIsRead());
			verify(service, times(1)).updateById(owned);
		}
	}

	@Test
	void adminMessageActionsDenyClientAndAgentRoles() throws Exception {
		assertTrue(MessageController.class.getMethod("sendDetail", Long.class).getAnnotation(PreAuth.class).value().contains("!hasAnyRole('client', 'agent')"));
		assertTrue(MessageController.class.getMethod("save", MessageParams.class).getAnnotation(PreAuth.class).value().contains("!hasAnyRole('client', 'agent')"));
		assertTrue(MessageController.class.getMethod("remove", String.class).getAnnotation(PreAuth.class).value().contains("!hasAnyRole('client', 'agent')"));
	}
}
