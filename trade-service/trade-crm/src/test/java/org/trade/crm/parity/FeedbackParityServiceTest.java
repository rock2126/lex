package org.trade.crm.parity;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.trade.crm.parity.dto.FeedbackReplyDTO;
import org.trade.crm.parity.dto.FeedbackStatusDTO;
import org.trade.crm.parity.dto.FeedbackVO;
import org.trade.crm.parity.entity.FeedbackEntity;
import org.trade.crm.parity.mapper.FeedbackMapper;
import org.trade.crm.parity.service.FeedbackParityService;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FeedbackParityServiceTest {

	private FeedbackMapper mapper;
	private FeedbackParityService service;
	private MockedStatic<AuthUtil> auth;

	@BeforeEach
	void setUp() {
		mapper = mock(FeedbackMapper.class);
		service = new FeedbackParityService(mapper);
		auth = mockStatic(AuthUtil.class);
		auth.when(AuthUtil::getTenantId).thenReturn("000000");
		auth.when(AuthUtil::getUserId).thenReturn(1001L);
		auth.when(AuthUtil::getUserName).thenReturn("admin_ops");
	}

	@AfterEach
	void tearDown() {
		auth.close();
	}

	@Test
	void replyTransitionsPendingToRepliedAndRecordsOperator() {
		FeedbackEntity entity = sampleEntity(9007199254740993L, FeedbackParityService.STATUS_PENDING);
		when(mapper.selectOne(any())).thenReturn(entity);
		when(mapper.updateById(any(FeedbackEntity.class))).thenReturn(1);

		FeedbackReplyDTO dto = new FeedbackReplyDTO();
		dto.setId("9007199254740993");
		dto.setReplyContent("Thank you, we have resolved the issue.");

		FeedbackVO vo = service.reply(dto);
		assertEquals("9007199254740993", vo.getId());
		assertEquals(FeedbackParityService.STATUS_REPLIED, vo.getStatus());
		assertEquals("Thank you, we have resolved the issue.", vo.getReplyContent());
		assertEquals("admin_ops", vo.getReplyBy());
		assertNotNull(vo.getReplyTime());
		verify(mapper).updateById(entity);
	}

	@Test
	void archivedFeedbackCannotBeRepliedOrMovedDirectlyToReplied() {
		FeedbackEntity archived = sampleEntity(2001L, FeedbackParityService.STATUS_ARCHIVED);
		when(mapper.selectOne(any())).thenReturn(archived);

		FeedbackReplyDTO replyDto = new FeedbackReplyDTO();
		replyDto.setId("2001");
		replyDto.setReplyContent("Should fail");
		assertThrows(ServiceException.class, () -> service.reply(replyDto));

		FeedbackStatusDTO directReplied = new FeedbackStatusDTO();
		directReplied.setId("2001");
		directReplied.setStatus(FeedbackParityService.STATUS_REPLIED);
		assertThrows(ServiceException.class, () -> service.updateStatus(directReplied));
	}

	@Test
	void archiveAndUnarchiveStatusTransitionsSucceed() {
		FeedbackEntity replied = sampleEntity(3001L, FeedbackParityService.STATUS_REPLIED);
		when(mapper.selectOne(any())).thenReturn(replied);
		when(mapper.updateById(any(FeedbackEntity.class))).thenReturn(1);

		FeedbackStatusDTO archiveDto = new FeedbackStatusDTO();
		archiveDto.setId("3001");
		archiveDto.setStatus(FeedbackParityService.STATUS_ARCHIVED);
		FeedbackVO archivedVo = service.updateStatus(archiveDto);
		assertEquals(FeedbackParityService.STATUS_ARCHIVED, archivedVo.getStatus());

		FeedbackStatusDTO unarchiveDto = new FeedbackStatusDTO();
		unarchiveDto.setId("3001");
		unarchiveDto.setStatus(FeedbackParityService.STATUS_PENDING);
		FeedbackVO reopenedVo = service.updateStatus(unarchiveDto);
		assertEquals(FeedbackParityService.STATUS_PENDING, reopenedVo.getStatus());
	}

	@Test
	void deleteSoftDeletesOwnedFeedback() {
		FeedbackEntity entity = sampleEntity(4001L, FeedbackParityService.STATUS_PENDING);
		when(mapper.selectOne(any())).thenReturn(entity);
		when(mapper.updateById(any(FeedbackEntity.class))).thenReturn(1);

		assertTrue(service.delete("4001"));
		assertEquals(1, entity.getIsDeleted());
	}

	private FeedbackEntity sampleEntity(Long id, String status) {
		FeedbackEntity entity = new FeedbackEntity();
		entity.setId(id);
		entity.setTenantId("000000");
		entity.setClientId(888L);
		entity.setClientName("Alice");
		entity.setContent("App feedback");
		entity.setStatus(status);
		entity.setCreateTime(LocalDateTime.of(2026, 12, 28, 10, 0, 0));
		entity.setIsDeleted(0);
		return entity;
	}
}
