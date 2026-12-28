package org.springblade.resource.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.utils.Func;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.resource.parity.dto.CreateDownloadExportRequest;
import org.springblade.resource.parity.entity.DownloadJobEntity;
import org.springblade.resource.parity.mapper.DownloadJobMapper;
import org.springblade.resource.parity.support.DownloadCenterSupport;
import org.springblade.resource.parity.vo.DownloadJobListVO;
import org.springblade.resource.parity.vo.DownloadJobVO;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Date;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class DownloadCenterParityService {

	private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
	private static final DateTimeFormatter SPACE_DATETIME_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

	private final DownloadJobMapper downloadJobMapper;

	public record DownloadPayload(String fileName, byte[] content) {
	}

	public DownloadJobListVO list(Integer current, Integer size, String fileName, String status,
								  String startTime, String endTime) {
		String tenantId = resolveTenantId();
		Long userId = requireCurrentUserId();
		int pageNum = current != null && current > 0 ? current : 1;
		int pageSize = size != null && size > 0 ? Math.min(size, 200) : 20;

		List<DownloadJobEntity> userJobs = loadUserJobs(tenantId, userId);

		String fileNameFilter = fileName == null ? "" : fileName.trim().toLowerCase(Locale.ROOT);
		Instant startInstant = parseDateTime(startTime);
		Instant endInstant = parseDateTime(endTime);

		List<DownloadJobEntity> filtered = userJobs.stream()
			.filter(job -> fileNameFilter.isEmpty()
				|| (job.getFileName() != null && job.getFileName().toLowerCase(Locale.ROOT).contains(fileNameFilter)))
			.filter(job -> StringUtil.isBlank(status) || status.equals(job.getJobStatus()))
			.filter(job -> {
				if (job.getCreateTime() == null) {
					return true;
				}
				Instant created = job.getCreateTime().toInstant();
				if (startInstant != null && created.isBefore(startInstant)) {
					return false;
				}
				return endInstant == null || !created.isAfter(endInstant);
			})
			.toList();

		int fromIndex = Math.min((pageNum - 1) * pageSize, filtered.size());
		int toIndex = Math.min(fromIndex + pageSize, filtered.size());
		List<DownloadJobVO> records = filtered.subList(fromIndex, toIndex).stream()
			.map(this::toVO)
			.toList();

		DownloadJobListVO result = new DownloadJobListVO();
		result.setRecords(records);
		result.setTotal(filtered.size());
		return result;
	}

	public List<DownloadJobVO> recent(Integer days) {
		String tenantId = resolveTenantId();
		Long userId = requireCurrentUserId();
		int windowDays = days != null && days > 0 ? Math.min(days, 30) : DownloadCenterSupport.RETENTION_DAYS;
		Instant cutoff = Instant.now().minusSeconds(windowDays * 86_400L);

		return loadUserJobs(tenantId, userId).stream()
			.filter(job -> job.getCreateTime() != null && !job.getCreateTime().toInstant().isBefore(cutoff))
			.map(this::toVO)
			.toList();
	}

	@Transactional(rollbackFor = Exception.class)
	public DownloadJobVO create(CreateDownloadExportRequest request) {
		if (request == null) {
			throw new ServiceException("导出请求不能为空");
		}
		DownloadCenterSupport.ExportModuleMeta module = DownloadCenterSupport.resolveModule(request.getModuleCode());
		if (module == null) {
			throw new ServiceException("不支持的导出模块：" + request.getModuleCode());
		}
		int rowCount = DownloadCenterSupport.validateAndParseRowCount(request.getRowCount());

		String tenantId = resolveTenantId();
		Long userId = requireCurrentUserId();
		String applicantName = resolveOperatorName();

		Instant now = Instant.now();
		Date nowDate = Date.from(now);
		Date expiresAt = Date.from(now.plusSeconds(DownloadCenterSupport.RETENTION_DAYS * 86_400L));
		String englishName = StringUtil.isNotBlank(request.getModuleEnglishName())
			? request.getModuleEnglishName().trim()
			: module.englishName();
		String fileName = DownloadCenterSupport.formatFileName(englishName, now, ZoneId.systemDefault());

		DownloadJobEntity entity = new DownloadJobEntity();
		entity.setTenantId(tenantId);
		entity.setFileName(fileName);
		entity.setRowCount(rowCount);
		entity.setModuleCode(module.code());
		entity.setModuleName(module.label());
		entity.setModuleEnglishName(englishName);
		entity.setApplicantId(userId);
		entity.setApplicantName(applicantName);
		entity.setFiltersJson(writeJsonNullable(request.getFilters()));
		entity.setVisibleColumnsJson(writeJsonNullable(request.getVisibleColumns()));
		entity.setJobStatus("COMPLETED");
		entity.setFailureReason(null);
		entity.setCompletedAt(nowDate);
		entity.setExpiresAt(expiresAt);
		entity.setCreateUser(userId);
		entity.setUpdateUser(userId);
		entity.setCreateTime(nowDate);
		entity.setUpdateTime(nowDate);
		entity.setStatus(1);
		entity.setIsDeleted(0);

		downloadJobMapper.insert(entity);
		return toVO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public DownloadJobVO retry(String idStr) {
		String tenantId = resolveTenantId();
		Long userId = requireCurrentUserId();
		Long id = parseId(idStr);
		DownloadJobEntity job = findUserJobOrThrow(tenantId, userId, id);

		if (!"FAILED".equals(job.getJobStatus())) {
			throw new ServiceException("仅导出失败的任务支持重试");
		}
		if (job.getRowCount() == null || job.getRowCount() <= 0 || job.getRowCount() > DownloadCenterSupport.MAX_EXPORT_ROWS) {
			throw new ServiceException(DownloadCenterSupport.MAX_ROW_EXCEEDED_MESSAGE);
		}

		Instant now = Instant.now();
		Date nowDate = Date.from(now);
		job.setFileName(DownloadCenterSupport.formatFileName(job.getModuleEnglishName(), now, ZoneId.systemDefault()));
		job.setJobStatus("COMPLETED");
		job.setFailureReason(null);
		job.setCompletedAt(nowDate);
		job.setExpiresAt(Date.from(now.plusSeconds(DownloadCenterSupport.RETENTION_DAYS * 86_400L)));
		job.setUpdateUser(userId);
		job.setUpdateTime(nowDate);

		downloadJobMapper.updateById(job);
		return toVO(job);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean remove(String idStr) {
		String tenantId = resolveTenantId();
		Long userId = requireCurrentUserId();
		Long id = parseId(idStr);
		DownloadJobEntity job = findUserJobOrThrow(tenantId, userId, id);

		if ("PENDING".equals(job.getJobStatus()) || "PROCESSING".equals(job.getJobStatus())) {
			throw new ServiceException("处理中的导出任务暂不允许删除");
		}
		downloadJobMapper.deleteById(job.getId());
		return true;
	}

	public DownloadPayload download(String idStr) {
		String tenantId = resolveTenantId();
		Long userId = requireCurrentUserId();
		Long id = parseId(idStr);

		LambdaQueryWrapper<DownloadJobEntity> wrapper = Wrappers.<DownloadJobEntity>lambdaQuery()
			.eq(DownloadJobEntity::getId, id)
			.eq(DownloadJobEntity::getTenantId, tenantId);
		DownloadJobEntity job = downloadJobMapper.selectOne(wrapper);
		if (job == null) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, "导出任务不存在");
		}
		if (!userId.equals(job.getApplicantId())) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "无权下载其他管理员的导出文件");
		}
		if (!"COMPLETED".equals(job.getJobStatus())) {
			throw new ResponseStatusException(HttpStatus.CONFLICT, "导出文件尚未就绪，暂无法下载");
		}
		if (DownloadCenterSupport.isExpired(job, Instant.now())) {
			throw new ResponseStatusException(HttpStatus.GONE, "导出文件已超过 7 天保留期，请重新导出");
		}

		byte[] xlsxBytes = DownloadCenterSupport.buildMinimalXlsx(job);
		return new DownloadPayload(job.getFileName(), xlsxBytes);
	}

	private List<DownloadJobEntity> loadUserJobs(String tenantId, Long userId) {
		LambdaQueryWrapper<DownloadJobEntity> wrapper = Wrappers.<DownloadJobEntity>lambdaQuery()
			.eq(DownloadJobEntity::getTenantId, tenantId)
			.eq(DownloadJobEntity::getApplicantId, userId)
			.orderByDesc(DownloadJobEntity::getCreateTime)
			.orderByDesc(DownloadJobEntity::getId);
		return downloadJobMapper.selectList(wrapper);
	}

	private DownloadJobEntity findUserJobOrThrow(String tenantId, Long userId, Long id) {
		LambdaQueryWrapper<DownloadJobEntity> wrapper = Wrappers.<DownloadJobEntity>lambdaQuery()
			.eq(DownloadJobEntity::getId, id)
			.eq(DownloadJobEntity::getTenantId, tenantId)
			.eq(DownloadJobEntity::getApplicantId, userId);
		DownloadJobEntity entity = downloadJobMapper.selectOne(wrapper);
		if (entity == null) {
			throw new ServiceException("导出任务不存在或无权操作");
		}
		return entity;
	}

	private DownloadJobVO toVO(DownloadJobEntity entity) {
		DownloadJobVO vo = new DownloadJobVO();
		vo.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		vo.setFileName(entity.getFileName());
		vo.setRowCount(entity.getRowCount() != null ? String.valueOf(entity.getRowCount()) : "0");
		vo.setModuleCode(entity.getModuleCode());
		vo.setModuleName(entity.getModuleName());
		vo.setApplicantId(entity.getApplicantId() != null ? String.valueOf(entity.getApplicantId()) : "");
		vo.setApplicantName(entity.getApplicantName());
		vo.setCreatedAt(formatIso(entity.getCreateTime()));
		vo.setCompletedAt(formatIso(entity.getCompletedAt()));
		vo.setExpiresAt(formatIso(entity.getExpiresAt()));
		vo.setStatus(entity.getJobStatus());
		vo.setFailureReason(entity.getFailureReason());
		vo.setDeleted(Integer.valueOf(1).equals(entity.getIsDeleted()));
		return vo;
	}

	private static String writeJsonNullable(Object value) {
		if (value == null) {
			return null;
		}
		try {
			return OBJECT_MAPPER.writeValueAsString(value);
		} catch (Exception ex) {
			return null;
		}
	}

	private static Instant parseDateTime(String input) {
		if (StringUtil.isBlank(input)) {
			return null;
		}
		String trimmed = input.trim();
		try {
			return Instant.parse(trimmed);
		} catch (DateTimeParseException ignored) {
			// Fall through to local datetime format
		}
		try {
			LocalDateTime ldt = LocalDateTime.parse(trimmed, SPACE_DATETIME_FORMAT);
			return ldt.atZone(ZoneId.systemDefault()).toInstant();
		} catch (DateTimeParseException ignored) {
			return null;
		}
	}

	private static Long parseId(String idStr) {
		if (StringUtil.isBlank(idStr)) {
			throw new ServiceException("导出任务 ID 不能为空");
		}
		try {
			return Long.parseLong(idStr.trim());
		} catch (NumberFormatException ex) {
			throw new ServiceException("无效的导出任务 ID");
		}
	}

	private static Long requireCurrentUserId() {
		Long userId = AuthUtil.getUserId();
		if (userId == null) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "未获取到当前登录管理员信息");
		}
		return userId;
	}

	private static String resolveTenantId() {
		String tenantId = AuthUtil.getTenantId();
		if (StringUtil.isBlank(tenantId)) {
			throw new ServiceException("缺少租户上下文");
		}
		return tenantId.trim();
	}

	private static String resolveOperatorName() {
		BladeUser user = AuthUtil.getUser();
		if (user == null) {
			return "admin";
		}
		if (StringUtil.isNotBlank(user.getNickName())) {
			return user.getNickName();
		}
		if (StringUtil.isNotBlank(user.getUserName())) {
			return user.getUserName();
		}
		return Func.toStrWithEmpty(user.getAccount(), "admin");
	}

	private static String formatIso(Date date) {
		return date == null ? null : Instant.ofEpochMilli(date.getTime()).toString();
	}
}
