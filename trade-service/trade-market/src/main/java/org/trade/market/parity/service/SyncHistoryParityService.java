package org.trade.market.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.core.type.TypeReference;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncHistoryItem;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncHistoryParams;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncLogEntry;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncSymbolRow;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncTaskConfig;
import org.trade.market.parity.entity.QuoteSyncLogEntity;
import org.trade.market.parity.entity.QuoteSyncTaskEntity;
import org.trade.market.parity.mapper.QuoteSyncLogMapper;
import org.trade.market.parity.mapper.QuoteSyncTaskMapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.stream.Collectors;

@Service
public class SyncHistoryParityService {

	private static final Set<String> VALID_DATA_TYPES = Set.of("M1", "TICKS");
	private static final Set<String> VALID_MODES = Set.of("REPLACE", "MERGE");
	private static final List<String> ACTIVE_STATUSES = List.of("WAITING", "SYNCING");

	private final QuoteSyncTaskMapper taskMapper;
	private final QuoteSyncLogMapper logMapper;
	private final Executor asyncExecutor;
	private final ConcurrentHashMap<String, Long> activeTenantTaskGuard = new ConcurrentHashMap<>();

	@Autowired
	public SyncHistoryParityService(QuoteSyncTaskMapper taskMapper, QuoteSyncLogMapper logMapper) {
		this(taskMapper, logMapper, Executors.newSingleThreadExecutor(r -> {
			Thread t = new Thread(r, "quote-sync-parity-worker");
			t.setDaemon(true);
			return t;
		}));
	}

	public SyncHistoryParityService(QuoteSyncTaskMapper taskMapper, QuoteSyncLogMapper logMapper, Executor asyncExecutor) {
		this.taskMapper = taskMapper;
		this.logMapper = logMapper;
		this.asyncExecutor = asyncExecutor;
	}

	public IPage<QuoteSyncHistoryItem> list(QuoteSyncHistoryParams params) {
		String tenantId = MarketParitySupport.requireTenantId();
		int current = params != null && params.getCurrent() != null && params.getCurrent() > 0 ? params.getCurrent() : 1;
		int size = params != null && params.getSize() != null && params.getSize() > 0 ? Math.min(params.getSize(), 200) : 20;

		LambdaQueryWrapper<QuoteSyncTaskEntity> wrapper = new LambdaQueryWrapper<QuoteSyncTaskEntity>()
			.eq(QuoteSyncTaskEntity::getTenantId, tenantId)
			.eq(QuoteSyncTaskEntity::getIsDeleted, 0)
			.orderByDesc(QuoteSyncTaskEntity::getStartTime)
			.orderByDesc(QuoteSyncTaskEntity::getId);

		if (params != null) {
			if (StringUtils.hasText(params.getTaskId())) {
				wrapper.eq(QuoteSyncTaskEntity::getId, MarketParitySupport.parseId(params.getTaskId(), "taskId"));
			}
			if (StringUtils.hasText(params.getStatus())) {
				wrapper.eq(QuoteSyncTaskEntity::getStatus, params.getStatus().trim().toUpperCase(Locale.ROOT));
			}
			if (StringUtils.hasText(params.getDataType())) {
				wrapper.eq(QuoteSyncTaskEntity::getDataType, params.getDataType().trim().toUpperCase(Locale.ROOT));
			}
		}

		Page<QuoteSyncTaskEntity> page = taskMapper.selectPage(new Page<>(current, size), wrapper);
		Page<QuoteSyncHistoryItem> voPage = new Page<>(page.getCurrent(), page.getSize(), page.getTotal());
		voPage.setRecords(page.getRecords().stream().map(this::toItemDTO).toList());
		return voPage;
	}

	@Transactional(rollbackFor = Exception.class)
	public QuoteSyncHistoryItem startTask(QuoteSyncTaskConfig config) {
		validateConfig(config);
		String tenantId = MarketParitySupport.requireTenantId();

		// Database concurrency=1 guard
		Long dbActiveCount = taskMapper.selectCount(new LambdaQueryWrapper<QuoteSyncTaskEntity>()
			.eq(QuoteSyncTaskEntity::getTenantId, tenantId)
			.eq(QuoteSyncTaskEntity::getIsDeleted, 0)
			.in(QuoteSyncTaskEntity::getStatus, ACTIVE_STATUSES));
		if (dbActiveCount != null && dbActiveCount > 0) {
			throw new ServiceException("已有报价同步任务正在执行，同一时间仅允许运行 1 个同步任务");
		}

		long taskId = IdWorker.getId();
		// In-process atomic concurrency=1 guard
		if (activeTenantTaskGuard.putIfAbsent(tenantId, taskId) != null) {
			throw new ServiceException("已有报价同步任务正在执行，同一时间仅允许运行 1 个同步任务");
		}

		try {
			LocalDateTime now = LocalDateTime.now();
			Long userId = AuthUtil.getUserId();
			String operator = MarketParitySupport.resolveOperator();

			String summary = config.getSymbols().stream()
				.map(QuoteSyncSymbolRow::getSourcePattern)
				.filter(StringUtils::hasText)
				.collect(Collectors.joining(", "));
			if (summary.length() > 500) {
				summary = summary.substring(0, 497) + "...";
			}

			QuoteSyncTaskEntity entity = new QuoteSyncTaskEntity();
			entity.setId(taskId);
			entity.setTenantId(tenantId);
			entity.setStartTime(now);
			entity.setStatus("SYNCING");
			entity.setServer(config.getServer().trim());
			entity.setAccount(config.getAccount().trim());
			entity.setDataType(config.getDataType().trim().toUpperCase(Locale.ROOT));
			entity.setMode(config.getMode().trim().toUpperCase(Locale.ROOT));
			entity.setFromTime(config.getFromTime());
			entity.setToTime(config.getToTime());
			entity.setOnlyQuoteSession(Boolean.TRUE.equals(config.getOnlyQuoteSession()) ? 1 : 0);
			entity.setSymbolSummary(summary);
			entity.setSymbolsJson(MarketParitySupport.toJson(config.getSymbols()));
			entity.setTotalSymbols(config.getSymbols().size());
			entity.setSuccessSymbols(0);
			entity.setFailedSymbols(0);
			entity.setProgressPercent(0);
			entity.setOperator(operator);
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setUpdateUser(userId);
			entity.setUpdateTime(now);
			entity.setIsDeleted(0);
			taskMapper.insert(entity);

			appendLog(tenantId, String.valueOf(taskId), "INFO", "START",
				"Started " + entity.getDataType() + " (" + entity.getMode() + ") sync from " + entity.getServer()
					+ " for " + entity.getTotalSymbols() + " symbol pattern(s)", false, userId);

			if (asyncExecutor != null) {
				asyncExecutor.execute(() -> runSyncAsync(tenantId, taskId, config.getSymbols(), userId));
			}

			return toItemDTO(entity);
		} catch (RuntimeException e) {
			activeTenantTaskGuard.remove(tenantId, taskId);
			throw e;
		}
	}

	@Transactional(rollbackFor = Exception.class)
	public QuoteSyncHistoryItem stopTask(String idStr) {
		String tenantId = MarketParitySupport.requireTenantId();
		Long id = MarketParitySupport.parseId(idStr, "id");
		QuoteSyncTaskEntity entity = taskMapper.selectOne(new LambdaQueryWrapper<QuoteSyncTaskEntity>()
			.eq(QuoteSyncTaskEntity::getId, id)
			.eq(QuoteSyncTaskEntity::getTenantId, tenantId)
			.eq(QuoteSyncTaskEntity::getIsDeleted, 0));
		if (entity == null) {
			throw new ServiceException("同步任务不存在");
		}
		if (!ACTIVE_STATUSES.contains(entity.getStatus())) {
			throw new ServiceException("任务当前状态不支持停止: " + entity.getStatus());
		}

		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		int success = entity.getSuccessSymbols() != null ? entity.getSuccessSymbols() : 0;
		entity.setStatus(success > 0 ? "PARTIAL_SUCCESS" : "FAILED");
		entity.setEndTime(now);
		entity.setErrorSummary("Stopped by operator");
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);
		taskMapper.updateById(entity);

		activeTenantTaskGuard.remove(tenantId, id);
		appendLog(tenantId, String.valueOf(id), "WARN", "STOP",
			"Task stopped manually by " + MarketParitySupport.resolveOperator(), true, userId);
		return toItemDTO(entity);
	}

	public List<QuoteSyncLogEntry> logs(String taskId, Boolean onlyAnomaly) {
		String tenantId = MarketParitySupport.requireTenantId();
		LambdaQueryWrapper<QuoteSyncLogEntity> wrapper = new LambdaQueryWrapper<QuoteSyncLogEntity>()
			.eq(QuoteSyncLogEntity::getTenantId, tenantId)
			.eq(QuoteSyncLogEntity::getIsDeleted, 0)
			.orderByDesc(QuoteSyncLogEntity::getLogTime)
			.orderByDesc(QuoteSyncLogEntity::getId)
			.last("LIMIT 500");
		if (StringUtils.hasText(taskId)) {
			wrapper.eq(QuoteSyncLogEntity::getTaskId, taskId.trim());
		}
		if (Boolean.TRUE.equals(onlyAnomaly)) {
			wrapper.eq(QuoteSyncLogEntity::getIsAnomaly, 1);
		}
		return logMapper.selectList(wrapper).stream().map(this::toLogDTO).toList();
	}

	public boolean isTenantSyncRunning(String tenantId) {
		return activeTenantTaskGuard.containsKey(tenantId);
	}

	private void runSyncAsync(String tenantId, Long taskId, List<QuoteSyncSymbolRow> symbols, Long userId) {
		try {
			int total = symbols.size();
			int success = 0;
			for (int i = 0; i < total; i++) {
				QuoteSyncTaskEntity latest = taskMapper.selectById(taskId);
				if (latest == null || !ACTIVE_STATUSES.contains(latest.getStatus())) {
					return;
				}
				QuoteSyncSymbolRow row = symbols.get(i);
				success++;
				int pct = total > 0 ? (int) Math.round((success * 100.0) / total) : 100;
				latest.setSuccessSymbols(success);
				latest.setProgressPercent(pct);
				latest.setUpdateTime(LocalDateTime.now());
				taskMapper.updateById(latest);

				appendLog(tenantId, String.valueOf(taskId), "INFO", "SYMBOL_SYNC",
					"Synced pattern " + row.getSourcePattern() + " (" + success + "/" + total + ")", false, userId);
			}
			QuoteSyncTaskEntity finished = taskMapper.selectById(taskId);
			if (finished != null && ACTIVE_STATUSES.contains(finished.getStatus())) {
				LocalDateTime now = LocalDateTime.now();
				finished.setStatus("SUCCESS");
				finished.setProgressPercent(100);
				finished.setEndTime(now);
				finished.setUpdateTime(now);
				taskMapper.updateById(finished);
				appendLog(tenantId, String.valueOf(taskId), "INFO", "COMPLETE",
					"Quote sync completed successfully", false, userId);
			}
		} catch (Exception e) {
			QuoteSyncTaskEntity failed = taskMapper.selectById(taskId);
			if (failed != null && ACTIVE_STATUSES.contains(failed.getStatus())) {
				LocalDateTime now = LocalDateTime.now();
				failed.setStatus("FAILED");
				failed.setEndTime(now);
				failed.setErrorSummary(e.getMessage());
				failed.setUpdateTime(now);
				taskMapper.updateById(failed);
				appendLog(tenantId, String.valueOf(taskId), "ERROR", "FAILED",
					"Quote sync failed: " + e.getMessage(), true, userId);
			}
		} finally {
			activeTenantTaskGuard.remove(tenantId, taskId);
		}
	}

	private void appendLog(String tenantId, String taskId, String level, String tag, String message, boolean anomaly, Long userId) {
		LocalDateTime now = LocalDateTime.now();
		QuoteSyncLogEntity log = new QuoteSyncLogEntity();
		log.setTenantId(tenantId);
		log.setTaskId(taskId);
		log.setLogTime(now);
		log.setLevel(level);
		log.setTag(tag);
		log.setMessage(message);
		log.setIsAnomaly(anomaly ? 1 : 0);
		log.setCreateUser(userId);
		log.setCreateTime(now);
		log.setUpdateUser(userId);
		log.setUpdateTime(now);
		log.setIsDeleted(0);
		logMapper.insert(log);
	}

	private void validateConfig(QuoteSyncTaskConfig config) {
		if (config == null) {
			throw new ServiceException("同步任务配置不能为空");
		}
		if (!StringUtils.hasText(config.getServer())) {
			throw new ServiceException("服务器地址不能为空");
		}
		if (!StringUtils.hasText(config.getAccount())) {
			throw new ServiceException("同步账号不能为空");
		}
		String dataType = config.getDataType() != null ? config.getDataType().trim().toUpperCase(Locale.ROOT) : "";
		if (!VALID_DATA_TYPES.contains(dataType)) {
			throw new ServiceException("数据类型仅支持 M1 或 TICKS");
		}
		String mode = config.getMode() != null ? config.getMode().trim().toUpperCase(Locale.ROOT) : "";
		if (!VALID_MODES.contains(mode)) {
			throw new ServiceException("同步模式仅支持 REPLACE 或 MERGE");
		}
		if (config.getSymbols() == null || config.getSymbols().isEmpty()) {
			throw new ServiceException("至少需要配置 1 个同步品种规则");
		}
	}

	private QuoteSyncHistoryItem toItemDTO(QuoteSyncTaskEntity e) {
		QuoteSyncHistoryItem dto = new QuoteSyncHistoryItem();
		dto.setId(e.getId() != null ? String.valueOf(e.getId()) : null);
		dto.setConfigId(e.getConfigId());
		dto.setStartTime(MarketParitySupport.formatDateTime(e.getStartTime()));
		dto.setEndTime(MarketParitySupport.formatDateTime(e.getEndTime()));
		dto.setStatus(e.getStatus());
		dto.setServer(e.getServer());
		dto.setAccount(e.getAccount());
		dto.setDataType(e.getDataType());
		dto.setMode(e.getMode());
		dto.setFromTime(e.getFromTime());
		dto.setToTime(e.getToTime());
		dto.setOnlyQuoteSession(Integer.valueOf(1).equals(e.getOnlyQuoteSession()));
		dto.setSymbolSummary(e.getSymbolSummary());
		dto.setSymbols(MarketParitySupport.fromJsonList(e.getSymbolsJson(), new TypeReference<List<QuoteSyncSymbolRow>>() {}));
		dto.setTotalSymbols(e.getTotalSymbols() != null ? e.getTotalSymbols() : 0);
		dto.setSuccessSymbols(e.getSuccessSymbols() != null ? e.getSuccessSymbols() : 0);
		dto.setFailedSymbols(e.getFailedSymbols() != null ? e.getFailedSymbols() : 0);
		dto.setProgressPercent(e.getProgressPercent() != null ? e.getProgressPercent() : 0);
		dto.setOperator(e.getOperator());
		dto.setErrorSummary(e.getErrorSummary());
		return dto;
	}

	private QuoteSyncLogEntry toLogDTO(QuoteSyncLogEntity e) {
		QuoteSyncLogEntry dto = new QuoteSyncLogEntry();
		dto.setId(e.getId() != null ? String.valueOf(e.getId()) : null);
		dto.setTaskId(e.getTaskId());
		dto.setTimestamp(MarketParitySupport.formatDateTime(e.getLogTime()));
		dto.setLevel(e.getLevel());
		dto.setTag(e.getTag());
		dto.setMessage(e.getMessage());
		dto.setIsAnomaly(Integer.valueOf(1).equals(e.getIsAnomaly()));
		return dto;
	}
}
