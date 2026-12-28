package org.trade.crm.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.crm.parity.dto.FeedbackQueryDTO;
import org.trade.crm.parity.dto.FeedbackReplyDTO;
import org.trade.crm.parity.dto.FeedbackStatusDTO;
import org.trade.crm.parity.dto.FeedbackVO;
import org.trade.crm.parity.entity.FeedbackEntity;
import org.trade.crm.parity.mapper.FeedbackMapper;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class FeedbackParityService {

	public static final String STATUS_PENDING = "PENDING";
	public static final String STATUS_REPLIED = "REPLIED";
	public static final String STATUS_ARCHIVED = "ARCHIVED";

	private static final Set<String> VALID_STATUSES = Set.of(STATUS_PENDING, STATUS_REPLIED, STATUS_ARCHIVED);
	private static final DateTimeFormatter DT_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

	private final FeedbackMapper feedbackMapper;

	public IPage<FeedbackVO> list(FeedbackQueryDTO query) {
		String tenantId = requireTenantId();
		int current = query != null && query.getCurrent() != null && query.getCurrent() > 0 ? query.getCurrent() : 1;
		int size = query != null && query.getSize() != null && query.getSize() > 0 ? Math.min(query.getSize(), 200) : 20;

		LambdaQueryWrapper<FeedbackEntity> wrapper = new LambdaQueryWrapper<FeedbackEntity>()
			.eq(FeedbackEntity::getTenantId, tenantId)
			.eq(FeedbackEntity::getIsDeleted, 0)
			.orderByDesc(FeedbackEntity::getCreateTime)
			.orderByDesc(FeedbackEntity::getId);

		if (query != null) {
			if (StringUtils.hasText(query.getStatus())) {
				String normalized = query.getStatus().trim().toUpperCase();
				validateStatus(normalized);
				wrapper.eq(FeedbackEntity::getStatus, normalized);
			}
			if (StringUtils.hasText(query.getClientId())) {
				wrapper.eq(FeedbackEntity::getClientId, parseId(query.getClientId(), "clientId"));
			}
			if (StringUtils.hasText(query.getKeyword())) {
				String kw = query.getKeyword().trim();
				wrapper.and(w -> w.like(FeedbackEntity::getContent, kw)
					.or().like(FeedbackEntity::getClientName, kw)
					.or().like(FeedbackEntity::getContact, kw));
			}
			if (StringUtils.hasText(query.getStartTime())) {
				LocalDateTime start = parseDateTime(query.getStartTime(), false);
				if (start != null) {
					wrapper.ge(FeedbackEntity::getCreateTime, start);
				}
			}
			if (StringUtils.hasText(query.getEndTime())) {
				LocalDateTime end = parseDateTime(query.getEndTime(), true);
				if (end != null) {
					wrapper.le(FeedbackEntity::getCreateTime, end);
				}
			}
		}

		Page<FeedbackEntity> pageResult = feedbackMapper.selectPage(new Page<>(current, size), wrapper);
		Page<FeedbackVO> voPage = new Page<>(pageResult.getCurrent(), pageResult.getSize(), pageResult.getTotal());
		List<FeedbackVO> records = pageResult.getRecords().stream().map(this::toVO).toList();
		voPage.setRecords(records);
		return voPage;
	}

	public FeedbackVO detail(String id) {
		FeedbackEntity entity = requireOwnedEntity(id);
		return toVO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public FeedbackVO reply(FeedbackReplyDTO dto) {
		if (dto == null || !StringUtils.hasText(dto.getId())) {
			throw new ServiceException("反馈 ID 不能为空");
		}
		if (!StringUtils.hasText(dto.getReplyContent())) {
			throw new ServiceException("回复内容不能为空");
		}
		FeedbackEntity entity = requireOwnedEntity(dto.getId());
		if (STATUS_ARCHIVED.equals(entity.getStatus())) {
			throw new ServiceException("已归档反馈不可回复，请先取消归档");
		}
		LocalDateTime now = LocalDateTime.now();
		entity.setReplyContent(dto.getReplyContent().trim());
		entity.setReplyBy(resolveOperatorName());
		entity.setReplyTime(now);
		entity.setStatus(STATUS_REPLIED);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(now);
		feedbackMapper.updateById(entity);
		return toVO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public FeedbackVO updateStatus(FeedbackStatusDTO dto) {
		if (dto == null || !StringUtils.hasText(dto.getId()) || !StringUtils.hasText(dto.getStatus())) {
			throw new ServiceException("反馈 ID 与目标状态不能为空");
		}
		String targetStatus = dto.getStatus().trim().toUpperCase();
		validateStatus(targetStatus);

		FeedbackEntity entity = requireOwnedEntity(dto.getId());
		String currentStatus = StringUtils.hasText(entity.getStatus()) ? entity.getStatus().toUpperCase() : STATUS_PENDING;
		validateTransition(currentStatus, targetStatus);

		entity.setStatus(targetStatus);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		feedbackMapper.updateById(entity);
		return toVO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean delete(String id) {
		FeedbackEntity entity = requireOwnedEntity(id);
		entity.setIsDeleted(1);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		return feedbackMapper.updateById(entity) > 0;
	}

	public static void validateTransition(String fromStatus, String toStatus) {
		validateStatus(fromStatus);
		validateStatus(toStatus);
		if (fromStatus.equals(toStatus)) {
			return;
		}
		if (STATUS_ARCHIVED.equals(fromStatus) && STATUS_REPLIED.equals(toStatus)) {
			throw new ServiceException("已归档反馈不可直接变更为已回复，请先取消归档至待处理");
		}
	}

	private static void validateStatus(String status) {
		if (!VALID_STATUSES.contains(status)) {
			throw new ServiceException("无效的反馈状态: " + status);
		}
	}

	private FeedbackEntity requireOwnedEntity(String idStr) {
		String tenantId = requireTenantId();
		Long id = parseId(idStr, "id");
		FeedbackEntity entity = feedbackMapper.selectOne(new LambdaQueryWrapper<FeedbackEntity>()
			.eq(FeedbackEntity::getId, id)
			.eq(FeedbackEntity::getTenantId, tenantId)
			.eq(FeedbackEntity::getIsDeleted, 0));
		if (entity == null) {
			throw new ServiceException("反馈记录不存在");
		}
		return entity;
	}

	private String requireTenantId() {
		String tenantId = AuthUtil.getTenantId();
		if (!StringUtils.hasText(tenantId)) {
			throw new ServiceException("缺少租户上下文");
		}
		return tenantId;
	}

	private String resolveOperatorName() {
		String name = AuthUtil.getUserName();
		if (StringUtils.hasText(name)) {
			return name;
		}
		Long userId = AuthUtil.getUserId();
		return userId != null ? String.valueOf(userId) : "system";
	}

	private Long parseId(String raw, String field) {
		try {
			return Long.parseLong(raw.trim());
		} catch (Exception e) {
			throw new ServiceException("无效的 " + field + ": " + raw);
		}
	}

	private LocalDateTime parseDateTime(String raw, boolean endOfDay) {
		String trimmed = raw.trim();
		try {
			if (trimmed.length() == 10) {
				LocalDate d = LocalDate.parse(trimmed);
				return endOfDay ? d.atTime(23, 59, 59) : d.atStartOfDay();
			}
			return LocalDateTime.parse(trimmed.replace('T', ' '), DT_FORMATTER);
		} catch (Exception e) {
			return null;
		}
	}

	private FeedbackVO toVO(FeedbackEntity entity) {
		FeedbackVO vo = new FeedbackVO();
		vo.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		vo.setClientId(entity.getClientId() != null ? String.valueOf(entity.getClientId()) : null);
		vo.setClientName(entity.getClientName());
		vo.setContent(entity.getContent());
		vo.setContact(entity.getContact());
		vo.setStatus(entity.getStatus());
		vo.setReplyContent(entity.getReplyContent());
		vo.setReplyBy(entity.getReplyBy());
		vo.setReplyTime(entity.getReplyTime() != null ? entity.getReplyTime().format(DT_FORMATTER) : null);
		vo.setCreateTime(entity.getCreateTime() != null ? entity.getCreateTime().format(DT_FORMATTER) : null);
		return vo;
	}
}
