package org.springblade.plugin.email.service.impl;

import org.junit.jupiter.api.Test;
import org.springblade.plugin.email.dto.EmailSendRecordAddDTO;
import org.springblade.plugin.email.enums.SendTimeEnum;
import java.util.Date;
import org.springblade.core.secure.utils.AuthUtil;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springblade.core.tool.api.R;
import org.springblade.plugin.email.builder.MailBuilder;
import org.springblade.plugin.email.entity.EmailSendRecordsEntity;
import org.springblade.plugin.email.enums.MessageStatusEnum;
import org.springblade.plugin.email.enums.RecipientTypeEnum;
import org.springblade.plugin.email.mapper.EmailSendRecordsMapper;
import org.springblade.plugin.email.service.ISenderService;
import org.springblade.system.entity.MessageRecipient;
import org.springblade.system.feign.IUserClient;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class EmailSendRecordsServiceImplTest {
	private final EmailSendRecordsServiceImpl service = new EmailSendRecordsServiceImpl();
	private final EmailSendRecordsMapper mapper = mock(EmailSendRecordsMapper.class);
	private final IUserClient users = mock(IUserClient.class);
	private final MailBuilder builder = mock(MailBuilder.class);
	private final ISenderService sender = mock(ISenderService.class);

	EmailSendRecordsServiceImplTest() {
		ReflectionTestUtils.setField(service, "baseMapper", mapper);
		ReflectionTestUtils.setField(service, "userClient", users);
		ReflectionTestUtils.setField(service, "mailBuilder", builder);
		when(builder.getSenderServiceByTenantId("tenant-a")).thenReturn(sender);
	}

	private EmailSendRecordsEntity record(RecipientTypeEnum scope) {
		EmailSendRecordsEntity record = new EmailSendRecordsEntity();
		record.setId(1L);
		record.setCreateUser(33L);
		record.setRecipientType(scope);
		record.setTitle("Notice");
		record.setContent("Body");
		return record;
	}

	private MessageRecipient recipient() {
		MessageRecipient customer = new MessageRecipient();
		customer.setSenderId(33L);
		customer.setId(42L);
		customer.setTenantId("tenant-a");
		customer.setEmail("customer@example.invalid");
		return customer;
	}

	@Test
	void scheduledCustomerDoesNotBroadcast() {
		EmailSendRecordsEntity record = record(RecipientTypeEnum.CUSTOMER);
		record.setUserUid("42");
		when(mapper.findScheduledSendRecords(eq(1), any())).thenReturn(List.of(record));
		when(users.userListByUserUid("42", 33L)).thenReturn(R.data(List.of(recipient())));
		when(sender.sendMail(any())).thenReturn(true);

		service.sendMessage();

		verify(users, never()).userListByType(any(), any());
		verify(sender).sendMail(argThat(mail -> mail.getTo().equals("customer@example.invalid")));
		assertEquals(MessageStatusEnum.SUCCESS, record.getStatus());
	}

	@Test
	void immediateAccountGroupsReportProviderFailure() {
		EmailSendRecordsEntity record = record(RecipientTypeEnum.ACCOUNT_TYPE);
		record.setAccountGroupId("3,4");
		when(mapper.findImmediateSendRecords(1)).thenReturn(List.of(record));
		when(users.userListByAccountType("3,4", 33L)).thenReturn(R.data(List.of(recipient())));
		when(sender.sendMail(any())).thenReturn(false);

		service.sendMessage();

		verify(sender).sendMail(any());
		assertEquals(MessageStatusEnum.FAIL, record.getStatus());
	}

	@Test
	void noMatchingGroupIsNotSuccess() {
		EmailSendRecordsEntity record = record(RecipientTypeEnum.CLIENT_GROUP);
		record.setClientGroupIds("5");
		when(mapper.findImmediateSendRecords(1)).thenReturn(List.of(record));
		when(users.userListByClientGroup("5", 33L)).thenReturn(R.data(List.of()));

		service.sendMessage();

		verifyNoInteractions(sender);
		assertEquals(MessageStatusEnum.FAIL, record.getStatus());
	}

	@Test
	void oldOrMismatchedDirectoryResponsesCannotBroadcast() {
		EmailSendRecordsEntity record = record(RecipientTypeEnum.ALL_USERS);
		when(mapper.findImmediateSendRecords(1)).thenReturn(List.of(record));
		MessageRecipient unscoped = recipient();
		unscoped.setSenderId(null);
		when(users.userListByType("1", 33L)).thenReturn(R.data(List.of(recipient(), unscoped)));

		service.sendMessage();

		verifyNoInteractions(sender);
		assertEquals(MessageStatusEnum.FAIL, record.getStatus());
	}

	@Test
	void staleScheduledEditNeverInsertsAnotherDispatch() throws Exception {
		var dto = new ObjectMapper().disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
			.readValue("{\"id\":\"9007199254740993\"}", EmailSendRecordAddDTO.class);
		dto.setTitle("Title");
		dto.setContent("Update");
		dto.setRecipientType(RecipientTypeEnum.CLIENT_GROUP);
		dto.setClientGroupIds("42,43");
		dto.setImmediateSend(SendTimeEnum.SCHEDULED);
		dto.setScheduledTime(new Date(System.currentTimeMillis() + 60000));
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(33L);
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-a");
			assertFalse(service.saveOrUpdate(dto));
			assertFalse(service.editScheduled(dto));
			assertFalse(service.cancelScheduled(dto.getId()));
			when(mapper.update(isNull(), any())).thenReturn(1);
			assertTrue(service.editScheduled(dto));
			assertTrue(service.cancelScheduled(dto.getId()));
			dto.setImmediateSend(SendTimeEnum.IMMEDIATE);
			assertFalse(service.editScheduled(dto));
			dto.setId(null);
			assertFalse(service.editScheduled(dto));
			verify(mapper, never()).insert(any(EmailSendRecordsEntity.class));
		}
		verifyNoInteractions(users, sender);
	}
}
