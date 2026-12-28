package org.springblade.plugin.message.service;

import org.junit.jupiter.api.Test;
import org.springblade.core.tool.api.R;
import org.springblade.plugin.message.dto.MessageSendRecordAddDTO;
import org.springblade.plugin.message.entity.Message;
import org.springblade.plugin.message.entity.MessageLog;
import org.springblade.plugin.message.entity.MessageSendRecordsEntity;
import org.springblade.plugin.message.enums.MessageStatusEnum;
import org.springblade.plugin.message.enums.RecipientTypeEnum;
import org.springblade.plugin.message.enums.SendTimeEnum;
import org.springblade.plugin.message.mapper.MessageLogMapper;
import org.springblade.plugin.message.mapper.MessageSendRecordsMapper;
import org.springblade.plugin.message.sender.IMqSender;
import org.springblade.plugin.message.service.impl.MessageSendRecordsServiceImpl;
import org.springblade.system.entity.MessageRecipient;
import org.springblade.system.feign.IUserClient;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class MessageSendRecordsServiceImplTest {
	private final MessageSendRecordsServiceImpl service = new MessageSendRecordsServiceImpl();
	private final MessageSendRecordsMapper mapper = mock(MessageSendRecordsMapper.class);
	private final IUserClient users = mock(IUserClient.class);
	private final IMqSender sender = mock(IMqSender.class);
	private final MessageLogMapper logs = mock(MessageLogMapper.class);
	private final IMessageService messages = mock(IMessageService.class);

	MessageSendRecordsServiceImplTest() {
		ReflectionTestUtils.setField(service, "baseMapper", mapper);
		ReflectionTestUtils.setField(service, "userClient", users);
		ReflectionTestUtils.setField(service, "mqSender", sender);
		ReflectionTestUtils.setField(service, "messageLogMapper", logs);
		ReflectionTestUtils.setField(service, "messageService", messages);
	}

	@Test
	void rejectsAmbiguousOrExpiredRequestsBeforeWriting() {
		MessageSendRecordAddDTO dto = new MessageSendRecordAddDTO();
		dto.setTitle("Notice");
		dto.setContent("Body");
		dto.setImmediateSend(SendTimeEnum.IMMEDIATE);
		dto.setRecipientType(RecipientTypeEnum.CUSTOMER);
		assertFalse(service.saveOrUpdate(dto));
		dto.setUserUid("1,");
		assertFalse(service.saveOrUpdate(dto));
		dto.setRecipientType(RecipientTypeEnum.ALL_USERS);
		assertFalse(service.saveOrUpdate(dto));
		dto.setUserUid(null);
		dto.setImmediateSend(SendTimeEnum.SCHEDULED);
		dto.setScheduledTime(new Date(0));
		assertFalse(service.saveOrUpdate(dto));
		verifyNoInteractions(mapper);
	}

	@Test
	void scheduledGroupsSendToResolvedUsersAndTrackDeliveryFailures() {
		MessageSendRecordsEntity record = new MessageSendRecordsEntity();
		record.setCreateUser(10L);
		record.setTitle("Notice");
		record.setContent("Body");
		record.setRecipientType(RecipientTypeEnum.CLIENT_GROUP);
		record.setClientGroupIds("42,43");
		MessageRecipient recipient = new MessageRecipient();
		recipient.setId(25L);
		recipient.setSenderId(10L);
		recipient.setTenantId("tenant-a");
		when(mapper.findScheduledSendRecords(eq(1), any())).thenReturn(List.of(record));
		when(users.userListByClientGroup("42,43", 10L)).thenReturn(R.data(List.of(recipient)));
		when(logs.insert(any(MessageLog.class))).thenReturn(1);
		when(messages.save(any(Message.class))).thenReturn(true);
		doThrow(new IllegalStateException()).when(sender).sendSingleMsg(eq(25L), any());

		service.sendMessage();

		verify(sender).sendSingleMsg(eq(25L), any());
		verify(users, never()).userListByType(any(), any());
		assertEquals(MessageStatusEnum.FAIL, record.getStatus());
		verify(mapper).updateById(record);
	}
}
