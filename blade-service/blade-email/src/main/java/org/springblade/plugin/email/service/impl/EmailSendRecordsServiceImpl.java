package org.springblade.plugin.email.service.impl;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import org.springblade.core.redis.lock.RedisLock;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.plugin.email.dto.EmailSendRecordAddDTO;
import org.springblade.plugin.email.dto.EmailSendRecordDTO;
import org.springblade.plugin.email.entity.EmailSendRecordsEntity;
import org.springblade.plugin.email.enums.MessageStatusEnum;
import org.springblade.plugin.email.enums.SendTimeEnum;
import org.springblade.plugin.email.builder.MailBuilder;
import org.springblade.plugin.email.mapper.EmailSendRecordsMapper;
import org.springblade.plugin.email.model.MailRequest;
import org.springblade.plugin.email.service.IEmailSendRecordsService;
import org.springblade.plugin.email.vo.EmailSendRecordsVO;
import org.springblade.system.entity.MessageRecipient;
import org.springblade.system.feign.IUserClient;
import org.springblade.system.feign.MessageRecipients;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import jakarta.annotation.Resource;
import java.util.Date;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.Executors;
import org.springblade.plugin.email.constant.KeyConstant;


@Service
public class EmailSendRecordsServiceImpl extends ServiceImpl<EmailSendRecordsMapper, EmailSendRecordsEntity> implements IEmailSendRecordsService {

	private final ExecutorService executorService = Executors.newFixedThreadPool(10); // 创建

	@Resource
	private IUserClient userClient;

	@Resource
	private MailBuilder mailBuilder;

	@Override
	public Boolean saveOrUpdate(EmailSendRecordAddDTO dto) {
		if (dto.getTitle() == null || dto.getTitle().isBlank() || dto.getContent() == null || dto.getContent().isBlank()
			|| dto.getTitle().length() > 512 || dto.getTitle().contains("\r") || dto.getTitle().contains("\n")
			|| dto.getRecipientType() == null || dto.getImmediateSend() == null) {
			return false;
		}
		Date now = new Date();
		if (dto.getImmediateSend() == SendTimeEnum.SCHEDULED
			&& (dto.getScheduledTime() == null || !dto.getScheduledTime().after(now))) {
			return false;
		}
		EmailSendRecordsEntity record = new EmailSendRecordsEntity();
		BeanUtils.copyProperties(dto, record);
		if (!recipients(record).valid()) return false;
		if (record.getImmediateSend() == SendTimeEnum.IMMEDIATE) record.setScheduledTime(now);
		record.setStatus(MessageStatusEnum.SENDING);
		Long senderId = AuthUtil.getUserId();
		if (senderId == null || senderId <= 0) return false;
		record.setCreateUser(senderId);
		record.setCreateTime(now);
		record.setIsDeleted(0);
		return super.save(record);
	}

	@Override
	public IPage<EmailSendRecordsVO> selectEmailSendRecordsPage(IPage<EmailSendRecordsVO> page, EmailSendRecordDTO emailSendRecordDTO) {
		return page.setRecords(baseMapper.selectEmailSendRecordsPage(page, emailSendRecordDTO, AuthUtil.getTenantId()));
	}

	@Override
	@RedisLock(value = KeyConstant.PROCESS_MSG_LOCK_A)
	public void sendMessage() {
		for (EmailSendRecordsEntity record : findImmediateSendRecords(MessageStatusEnum.SENDING.getStatus())) {
			dispatch(record);
		}
		for (EmailSendRecordsEntity record : findScheduledSendRecords(MessageStatusEnum.SENDING.getStatus(), new Date())) {
			dispatch(record);
		}
	}

	private MessageRecipients recipients(EmailSendRecordsEntity record) {
		return new MessageRecipients(Objects.toString(record.getRecipientType(), null), record.getUserUid(),
			record.getClientGroupIds(), record.getAccountGroupId());
	}

	private void dispatch(EmailSendRecordsEntity record) {
		boolean success;
		try {
			List<MessageRecipient> users = recipients(record).resolve(userClient, record.getCreateUser());
			success = !users.isEmpty() && sendToUsers(users, record);
		} catch (RuntimeException failure) {
			success = false;
		}
		record.setStatus(success ? MessageStatusEnum.SUCCESS : MessageStatusEnum.FAIL);
		baseMapper.updateById(record);
	}

	private boolean sendToUsers(List<MessageRecipient> users, EmailSendRecordsEntity record) {
		AtomicBoolean failed = new AtomicBoolean();
		CountDownLatch latch = new CountDownLatch(users.size());
		for (MessageRecipient user : users) {
			executorService.submit(() -> {
				try {
					if (!sendMessage(user, record)) failed.set(true);
				} catch (RuntimeException failure) {
					failed.set(true);
				} finally {
					latch.countDown();
				}
			});
		}
		try {
			latch.await();
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			return false;
		}
		return !failed.get();
	}

	private boolean sendMessage(MessageRecipient user, EmailSendRecordsEntity record) {
		if (user.getEmail() == null || user.getEmail().isBlank()
			|| user.getEmail().contains("\r") || user.getEmail().contains("\n") || user.getEmail().contains(",") || user.getEmail().contains(";")) {
			return false;
		}
		MailRequest mailRequest = MailRequest.builder()
			.to(user.getEmail())
			.subject(record.getTitle())
			.htmlContent(record.getContent())
			.build();
		return mailBuilder.getSenderServiceByTenantId(user.getTenantId()).sendMail(mailRequest);
	}

	public List<EmailSendRecordsEntity> findImmediateSendRecords(int status) {
		return baseMapper.findImmediateSendRecords(status);
	}

	public List<EmailSendRecordsEntity> findScheduledSendRecords(int status, Date currentTime) {
		return baseMapper.findScheduledSendRecords(status, currentTime);
	}

	@Override
	public boolean saveOrUpdate(EmailSendRecordsEntity entity) {
		return false;
	}


}
