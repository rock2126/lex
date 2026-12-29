/*
 *      Copyright (c) 2018-2028, Chill Zhuang All rights reserved.
 *
 *  Redistribution and use in source and binary forms, with or without
 *  modification, are permitted provided that the following conditions are met:
 *
 *  Redistributions of source code must retain the above copyright notice,
 *  this list of conditions and the following disclaimer.
 *  Redistributions in binary form must reproduce the above copyright
 *  notice, this list of conditions and the following disclaimer in the
 *  documentation and/or other materials provided with the distribution.
 *  Neither the name of the dreamlu.net developer nor the names of its
 *  contributors may be used to endorse or promote products derived from
 *  this software without specific prior written permission.
 *  Author: Chill 庄骞 (smallchill@163.com)
 */
package org.springblade.plugin.message.service.impl;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import org.springblade.core.redis.lock.LockType;
import org.springblade.core.redis.lock.RedisLock;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.constant.BladeConstant;
import org.springblade.plugin.message.dto.MessageSendRecordAddDTO;
import org.springblade.plugin.message.dto.MessageSendRecordDTO;
import org.springblade.plugin.message.entity.Message;
import org.springblade.plugin.message.entity.MessageLog;
import org.springblade.plugin.message.entity.MessageSendRecordsEntity;
import org.springblade.plugin.message.enums.*;
import org.springblade.plugin.message.mapper.MessageLogMapper;
import org.springblade.plugin.message.mapper.MessageSendRecordsMapper;
import org.springblade.plugin.message.params.MessageParams;
import org.springblade.plugin.message.sender.IMqSender;
import org.springblade.plugin.message.service.IMessageSendRecordsService;
import org.springblade.plugin.message.service.IMessageService;
import org.springblade.plugin.message.vo.MessageSendRecordsVO;
import org.springblade.plugin.message.vo.MqMessageVO;
import org.springblade.system.entity.MessageRecipient;
import org.springblade.system.feign.IUserClient;
import org.springblade.system.feign.MessageRecipients;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import jakarta.annotation.Resource;
import java.util.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Service
public class MessageSendRecordsServiceImpl extends ServiceImpl<MessageSendRecordsMapper, MessageSendRecordsEntity> implements IMessageSendRecordsService {

	@Autowired
	private IUserClient userClient;

	@Autowired
	private IMessageService messageService;

	@Autowired
	private MessageLogMapper messageLogMapper;

	@Resource(name = "${message.type.name}")
	private IMqSender mqSender;

	private final ExecutorService executorService = Executors.newFixedThreadPool(10); // 创建

	@Override
	public IPage<MessageSendRecordsVO> selectMessageSendRecordsPage(IPage<MessageSendRecordsVO> page, MessageSendRecordDTO messageSendRecordDTO) {
		return page.setRecords(baseMapper.selectMessageSendRecordsPage(page, messageSendRecordDTO, AuthUtil.getTenantId()));
	}

	@Override
	public Boolean saveOrUpdate(MessageSendRecordAddDTO dto) {
		if (dto.getId() != null) return false;
		Date now = new Date();
		MessageSendRecordsEntity record = validatedRecord(dto, now);
		if (record == null) return false;
		if (record.getImmediateSend() == SendTimeEnum.IMMEDIATE) record.setScheduledTime(now);
		record.setStatus(MessageStatusEnum.SENDING);
		Long senderId = AuthUtil.getUserId();
		if (senderId == null || senderId <= 0) return false;
		record.setCreateUser(senderId);
		record.setCreateTime(now);
		record.setIsDeleted(0);
		return super.save(record);
	}

	private MessageSendRecordsEntity validatedRecord(MessageSendRecordAddDTO dto, Date now) {
		if (dto.getTitle() == null || dto.getTitle().isBlank() || dto.getContent() == null || dto.getContent().isBlank()
			|| dto.getTitle().length() > 64 || dto.getContent().length() > 255
			|| dto.getRecipientType() == null || dto.getImmediateSend() == null) {
			return null;
		}
		if (dto.getImmediateSend() == SendTimeEnum.SCHEDULED
			&& (dto.getScheduledTime() == null || !dto.getScheduledTime().after(now))) {
			return null;
		}
		MessageSendRecordsEntity record = new MessageSendRecordsEntity();
		BeanUtils.copyProperties(dto, record);
		if (!recipients(record).valid()) return null;
		return record;
	}

	private UpdateWrapper<MessageSendRecordsEntity> pendingSchedule(Long id) {
		Long actor = AuthUtil.getUserId();
		String tenant = AuthUtil.getTenantId();
		if (id == null || id <= 0 || actor == null || actor <= 0 || tenant == null || tenant.isBlank()) {
			throw new IllegalArgumentException("Invalid schedule or sender");
		}
		Date now = new Date();
		return new UpdateWrapper<MessageSendRecordsEntity>()
			.eq("id", id).eq("create_user", actor).eq("is_deleted", 0)
			.apply("create_user IN (SELECT id FROM blade_user WHERE tenant_id = {0} AND is_deleted = 0)", tenant)
			.eq("status", MessageStatusEnum.SENDING.getStatus())
			.eq("immediate_send", SendTimeEnum.SCHEDULED.getStatus()).gt("scheduled_time", now)
			.set("update_user", actor).set("update_time", now);
	}

	@Override
	@RedisLock(value = KeyConstant.PROCESS_MSG_LOCK_A, type = LockType.FAIR)
	public boolean editScheduled(MessageSendRecordAddDTO dto) {
		if (dto.getId() == null || dto.getId() <= 0 || dto.getImmediateSend() != SendTimeEnum.SCHEDULED
			|| validatedRecord(dto, new Date()) == null) return false;
		return baseMapper.update(null, pendingSchedule(dto.getId())
			.eq("recipient_type", dto.getRecipientType().getCode())
			.eq(dto.getUserUid() != null, "user_uid", dto.getUserUid())
			.eq(dto.getClientGroupIds() != null, "client_group_ids", dto.getClientGroupIds())
			.eq(dto.getAccountGroupId() != null, "account_group_id", dto.getAccountGroupId())
			.set("title", dto.getTitle()).set("content", dto.getContent())
			.set("scheduled_time", dto.getScheduledTime())) == 1;
	}

	@Override
	@RedisLock(value = KeyConstant.PROCESS_MSG_LOCK_A, type = LockType.FAIR)
	public boolean cancelScheduled(Long id) {
		return baseMapper.update(null, pendingSchedule(id).set("status", MessageStatusEnum.CANCELLED.getStatus())) == 1;
	}

	@Override
	@RedisLock(value = KeyConstant.PROCESS_MSG_LOCK_A, type = LockType.FAIR)
	public boolean publishScheduled(Long id) {
		return baseMapper.update(null, pendingSchedule(id)
			.set("immediate_send", SendTimeEnum.IMMEDIATE.getStatus()).set("scheduled_time", new Date())) == 1;
	}

	@Override
	@RedisLock(value = KeyConstant.PROCESS_MSG_LOCK_A, type = LockType.FAIR)
	public void sendMessage() {
		for (MessageSendRecordsEntity record : findImmediateSendRecords(MessageStatusEnum.SENDING.getStatus())) {
			dispatch(record);
		}
		for (MessageSendRecordsEntity record : findScheduledSendRecords(MessageStatusEnum.SENDING.getStatus(), new Date())) {
			dispatch(record);
		}
	}

	private MessageRecipients recipients(MessageSendRecordsEntity record) {
		return new MessageRecipients(Objects.toString(record.getRecipientType(), null), record.getUserUid(),
			record.getClientGroupIds(), record.getAccountGroupId());
	}

	private void dispatch(MessageSendRecordsEntity record) {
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

	private boolean sendToUsers(List<MessageRecipient> users, MessageSendRecordsEntity record) {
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

	private boolean sendMessage(MessageRecipient user, MessageSendRecordsEntity record) {
		MessageParams msgParams = MessageParams.builder().title(record.getTitle()).content(record.getContent()).type(MessageTypeEnum.GROUP).receiveUser(user.getId()).build();
		MessageLog messageLog = new MessageLog(msgParams);
		messageLog.setCreateUser(user.getId());
		messageLog.setIsDeleted(BladeConstant.DB_NOT_DELETED);
		//保存发送记录
		if (messageLogMapper.insert(messageLog) != 1) return false;
		//消息详情保存
		Message message = new Message(messageLog);
		//mq消息封装
		MqMessageVO mqMessageVO = new MqMessageVO(messageLog);
		if (!messageService.save(message)) return false;
		mqSender.sendSingleMsg(user.getId(), mqMessageVO);
		return true;
	}

	@Override
	public List<MessageSendRecordsEntity> findImmediateSendRecords(int status) {
		return baseMapper.findImmediateSendRecords(status);
	}

	@Override
	public List<MessageSendRecordsEntity> findScheduledSendRecords(int status, Date currentTime) {
		return baseMapper.findScheduledSendRecords(status, currentTime);
	}
}
