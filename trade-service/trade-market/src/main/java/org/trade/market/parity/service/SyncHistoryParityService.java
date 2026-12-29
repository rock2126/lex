package org.trade.market.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.core.type.TypeReference;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.redis.lock.LockType;
import org.springblade.core.redis.lock.RedisLockClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.trade.market.history.Mt5HistoryProperties;
import org.trade.market.history.Mt5HistoryProperties.Route;
import org.trade.market.history.Mt5HistorySource;
import org.trade.market.mt5.mt5.Msg;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncRoute;
import org.trade.market.service.impl.KlineWriter;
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

import java.io.EOFException;
import java.io.IOException;
import java.net.SocketException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CancellationException;
import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Service
public class SyncHistoryParityService {

	private static final DateTimeFormatter UTC_TIME = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss")
		.withResolverStyle(ResolverStyle.STRICT);
	private static final List<String> ACTIVE_STATUSES = List.of("WAITING", "SYNCING");
	private final QuoteSyncTaskMapper taskMapper;
	private final QuoteSyncLogMapper logMapper;
	private final Mt5HistoryProperties properties;
	private final Mt5HistorySource source;
	private final KlineWriter writer;
	private final RedisLockClient locks;
	private final TransactionTemplate transaction;
	private final Executor executor;
	private final String operatorTenant;

	public SyncHistoryParityService(QuoteSyncTaskMapper taskMapper, QuoteSyncLogMapper logMapper,
			Mt5HistoryProperties properties, Mt5HistorySource source, KlineWriter writer, RedisLockClient locks,
			PlatformTransactionManager manager, @Qualifier("quoteHistoryExecutor") Executor executor,
			@Value("${market.kline.mt5-history.operator-tenant:000000}") String operatorTenant) {
		this.taskMapper = taskMapper;
		this.logMapper = logMapper;
		this.properties = properties;
		this.source = source;
		this.writer = writer;
		this.locks = locks;
		this.transaction = new TransactionTemplate(manager);
		this.executor = executor;
		this.operatorTenant = operatorTenant;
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

	private record Target(Route route, String identity) {
		String mapping() {
			return route.getSourceSymbol() + " → " + route.getSymbol();
		}
	}
	private record Plan(long from, long to, List<Target> targets) {}

	private static final class Counts {
		int pulled;
		int written;

		void countAfterCommit(int rows) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					written += rows;
				}
			});
		}

		String summary() {
			return "拉取 " + pulled + "，写入 " + written;
		}
	}

	private static final class SyncRun {
		final List<String> succeeded = new ArrayList<>();
		final List<String> failed = new ArrayList<>();
		final Counts total = new Counts();
		boolean sourceReady;

		void finish(String symbol, Counts counts, boolean success) {
			(success ? succeeded : failed).add(symbol);
			total.pulled += counts.pulled;
			total.written += counts.written;
		}
	}

	private String requireOperator() {
		String tenant = MarketParitySupport.requireTenantId();
		if (!operatorTenant.equals(tenant) || !AuthUtil.isAdministrator())
			throw new ServiceException("共享行情同步仅限平台超级管理员");
		return tenant;
	}

	public List<QuoteSyncRoute> routes() {
		requireOperator();
		if (!properties.isEnabled()) return List.of();
		try {
			properties.validate();
			return properties.resolvedRoutes().stream()
				.map(route -> new QuoteSyncRoute(route.getQuoteSourceCode(), route.getSourceSymbol(),
					route.getSymbol(), route.getFrom())).toList();
		} catch (RuntimeException invalid) {
			throw new ServiceException("历史行情映射配置无效，请检查 MT5 时区和品种配置");
		}
	}

	private static long minute(String text) {
		try {
			long value = LocalDateTime.parse(text, UTC_TIME).toInstant(ZoneOffset.UTC).toEpochMilli();
			if (value >= 0 && value % 60_000 == 0) return value;
		} catch (RuntimeException invalid) {
			throw new ServiceException("请填写 UTC 起止时间，格式为 yyyy-MM-dd HH:mm:00");
		}
		throw new ServiceException("起止时间必须对齐到分钟");
	}

	private Plan plan(QuoteSyncTaskConfig config) {
		if (!properties.isEnabled()) throw new ServiceException("MT5 历史行情源未启用");
		if (config == null || !"M1".equals(config.getDataType()) || Boolean.TRUE.equals(config.getOnlyQuoteSession()))
			throw new ServiceException("仅支持 MT5 已收盘的 M1，暂不支持历史逐笔或时段过滤");
		if (config.getMode() != null && !"REPLACE".equals(config.getMode()))
			throw new ServiceException("历史同步仅支持替换模式，请刷新页面后重试");
		long from = minute(config.getFromTime());
		long to = minute(config.getToTime());
		if (from >= to || to > System.currentTimeMillis() || to - from > TimeUnit.DAYS.toMillis(7))
			throw new ServiceException("请选择已收盘的 UTC 时间范围，最长 7 天");
		if (!StringUtils.hasText(config.getSourceCode()) || config.getSourceCode().length() > 64
				|| config.getSymbols() == null || config.getSymbols().isEmpty() || config.getSymbols().size() > 50)
			throw new ServiceException("请选择已配置的行情源及 1 至 50 个品种");
		var targets = new ArrayList<Target>();
		var seen = new HashSet<String>();
		try {
			properties.validate();
			for (var row : config.getSymbols()) {
				if (row == null || !StringUtils.hasText(row.getTargetTransform()) || !seen.add(row.getTargetTransform()))
					throw new ServiceException("品种映射缺失或重复");
				Route route = properties.route(row.getTargetTransform());
				if (route == null || !config.getSourceCode().equals(route.getQuoteSourceCode())
						|| !route.getSourceSymbol().equals(row.getSourcePattern()) || from < route.start())
					throw new ServiceException("品种映射不匹配或时间早于行情源配置的起点");
				targets.add(new Target(route, source.identity(route)));
			}
		} catch (ServiceException invalid) {
			throw invalid;
		} catch (RuntimeException unavailable) {
			throw new ServiceException("MT5 历史行情源不可用，请检查配置");
		}
		return new Plan(from, to, List.copyOf(targets));
	}

	public QuoteSyncHistoryItem startTask(QuoteSyncTaskConfig config) {
		String tenant = requireOperator();
		Plan plan = plan(config);
		String key = "market:quote-sync:start:" + tenant;
		try {
			if (!locks.tryLock(key, LockType.REENTRANT, 1, -1, TimeUnit.SECONDS))
				throw new ServiceException("已有同步任务正在提交");
		} catch (InterruptedException interrupted) {
			Thread.currentThread().interrupt();
			throw new ServiceException("提交同步任务已中断");
		}
		QuoteSyncHistoryItem created;
		try {
			created = transaction.execute(status -> createTask(tenant, config));
		} finally {
			locks.unLock(key, LockType.REENTRANT);
		}
		Long id = Long.valueOf(created.getId());
		try {
			executor.execute(() -> runTask(tenant, id, plan));
		} catch (RejectedExecutionException busy) {
			failTask(tenant, id, "历史同步执行器繁忙");
			throw new ServiceException("历史同步执行器繁忙，请稍后重试");
		}
		return created;
	}

	private QuoteSyncHistoryItem createTask(String tenant, QuoteSyncTaskConfig config) {
		var active = taskMapper.selectOne(new LambdaQueryWrapper<QuoteSyncTaskEntity>()
			.eq(QuoteSyncTaskEntity::getTenantId, tenant)
			.in(QuoteSyncTaskEntity::getStatus, ACTIVE_STATUSES).last("LIMIT 1 FOR UPDATE"));
		LocalDateTime now = LocalDateTime.now();
		if (active != null) {
			if (active.getUpdateTime() == null || active.getUpdateTime().isAfter(now.minusMinutes(15)))
				throw new ServiceException("同一时间仅允许运行 1 个同步任务");
			terminate(active, "END", "任务超时");
		}
		var task = new QuoteSyncTaskEntity();
		task.setTenantId(tenant);
		task.setConfigId(config.getSourceCode());
		task.setServer(config.getSourceCode());
		task.setAccount("");
		task.setStartTime(now);
		task.setStatus("WAITING");
		task.setDataType(config.getDataType());
		task.setMode("REPLACE");
		task.setFromTime(config.getFromTime());
		task.setToTime(config.getToTime());
		task.setOnlyQuoteSession(0);
		task.setSymbolsJson(MarketParitySupport.toJson(config.getSymbols()));
		task.setTotalSymbols(config.getSymbols().size());
		task.setSymbolSummary(symbolNames(config.getSymbols().stream().map(QuoteSyncSymbolRow::getTargetTransform).toList()));
		task.setSuccessSymbols(0);
		task.setFailedSymbols(0);
		task.setProgressPercent(0);
		task.setOperator(MarketParitySupport.resolveOperator());
		task.setCreateTime(now);
		task.setUpdateTime(now);
		task.setCreateUser(AuthUtil.getUserId());
		task.setUpdateUser(task.getCreateUser());
		task.setIsDeleted(0);
		if (taskMapper.insert(task) != 1) throw new ServiceException("创建同步任务失败");
		log(task, "INFO", "START", "任务 " + task.getId() + "，操作员 " + task.getOperator() + "，行情源 " + task.getServer()
			+ "，1 分钟 K 线（M1），替换模式，UTC ["
			+ task.getFromTime() + ", " + task.getToTime() + ")，报价时段过滤关闭，目标品种 "
			+ task.getTotalSymbols() + " 个（" + task.getSymbolSummary() + "）");
		return toItemDTO(task);
	}

	private static String symbolNames(List<String> names) {
		return String.join(", ", names.subList(0, Math.min(5, names.size())))
			+ (names.size() > 5 ? " 等 " + names.size() + " 个" : "");
	}

	private QuoteSyncTaskEntity lockTask(String tenant, Long id) {
		var task = taskMapper.selectOne(new LambdaQueryWrapper<QuoteSyncTaskEntity>()
			.eq(QuoteSyncTaskEntity::getId, id).eq(QuoteSyncTaskEntity::getTenantId, tenant)
			.eq(QuoteSyncTaskEntity::getIsDeleted, 0).last("FOR UPDATE"));
		if (task == null || !ACTIVE_STATUSES.contains(task.getStatus())) throw new CancellationException();
		return task;
	}

	private void runTask(String tenant, Long id, Plan plan) {
		try {
			transaction.executeWithoutResult(status -> {
				var task = lockTask(tenant, id);
				task.setStatus("SYNCING");
				save(task);
			});
			var run = new SyncRun();
			for (var target : plan.targets()) {
				var counts = new Counts();
				String error = syncSymbol(tenant, id, plan, target, run, counts);
				run.finish(target.route().getSymbol(), counts, error == null);
				transaction.executeWithoutResult(status -> {
					var task = lockTask(tenant, id);
					task.setSuccessSymbols(run.succeeded.size());
					task.setFailedSymbols(run.failed.size());
					if (error == null) {
						log(task, "INFO", "SYMBOL_DONE", target.mapping() + "，" + counts.summary());
					} else {
						task.setErrorSummary(target.mapping() + "，" + error + "，" + counts.summary() + "，已写入的数据已保留");
						log(task, "ERROR", "SYMBOL", task.getErrorSummary());
					}
					int done = task.getSuccessSymbols() + task.getFailedSymbols();
					task.setProgressPercent(100 * done / task.getTotalSymbols());
					if (done == task.getTotalSymbols()) {
						task.setStatus(task.getFailedSymbols() == 0 ? "SUCCESS"
							: task.getSuccessSymbols() > 0 ? "PARTIAL_SUCCESS" : "FAILED");
						task.setEndTime(LocalDateTime.now());
						log(task, task.getFailedSymbols() == 0 ? "INFO" : "WARN", "END",
							statusSummary(task) + "，成功 " + groupSummary(run.succeeded) + "，失败 " + groupSummary(run.failed)
							+ "，" + run.total.summary());
					}
					save(task);
				});
			}
		} catch (CancellationException cancelled) {
			return;
		} catch (InterruptedException interrupted) {
			Thread.currentThread().interrupt();
			failTask(tenant, id, "同步已中断");
		} catch (RuntimeException failure) {
			failTask(tenant, id, "任务状态更新失败");
		}
	}

	private static String statusSummary(QuoteSyncTaskEntity task) {
		String status = switch (task.getStatus()) {
			case "SUCCESS" -> "成功";
			case "PARTIAL_SUCCESS" -> "部分成功";
			default -> "失败";
		};
		long seconds = Duration.between(task.getStartTime(), task.getEndTime()).toSeconds();
		return status + "，任务 " + task.getId() + "，耗时" + (seconds < 1 ? "不足 1 秒" : " " + seconds + " 秒");
	}

	private static String groupSummary(List<String> symbols) {
		return symbols.isEmpty() ? "0 个" : symbols.size() + " 个（" + symbolNames(symbols) + "）";
	}

	private String syncSymbol(String tenant, Long id, Plan plan, Target target, SyncRun run, Counts counts)
			throws InterruptedException {
		long window = properties.getWindowMinutes() * 60_000L;
		for (long from = plan.from(); from < plan.to(); from += window) {
			long to = Math.min(plan.to(), from + window);
			boolean first = from == plan.from();
			transaction.executeWithoutResult(status -> {
				var task = lockTask(tenant, id);
				if (first) log(task, "INFO", "SYMBOL_START", target.mapping() + "，第 "
					+ (task.getSuccessSymbols() + task.getFailedSymbols() + 1) + "/" + task.getTotalSymbols() + " 个品种");
			});
			String range = "UTC [" + UTC_TIME.format(Instant.ofEpochMilli(from).atOffset(ZoneOffset.UTC))
				+ ", " + UTC_TIME.format(Instant.ofEpochMilli(to).atOffset(ZoneOffset.UTC)) + ")";
			Mt5HistorySource.Result result;
			try {
				result = source.fetch(target.route(), from, to, properties.getTimeoutMillis());
				if (!target.identity().equals(result.sourceIdentity()) || result.from() != from || result.to() != to
						|| !properties.isEnabled() || !target.route().equals(properties.route(target.route().getSymbol())))
					return range + " 行情源、品种映射或返回时间范围不匹配";
			} catch (InterruptedException interrupted) {
				throw interrupted;
			} catch (Exception failure) {
				return range + " " + fetchFailure(failure);
			}
			if (!run.sourceReady) {
				transaction.executeWithoutResult(status -> log(lockTask(tenant, id), "INFO", "SOURCE_READY",
					"行情源 " + target.route().getQuoteSourceCode() + " 的首批 M1 数据已通过来源和时间范围校验"));
				run.sourceReady = true;
			}
			int received = result.bars().size();
			counts.pulled += received;
			int writtenBefore = counts.written;
			try {
				writer.syncHistory(target.route(), result, written -> {
					var task = lockTask(tenant, id);
					long total = plan.to() - plan.from();
					long elapsed = total * (task.getSuccessSymbols() + task.getFailedSymbols()) + to - plan.from();
					task.setProgressPercent((int) Math.min(99, elapsed * 100 / (total * task.getTotalSymbols())));
					log(task, "INFO", "M1", target.mapping() + "，" + range + "，返回 " + received + "，写入 " + written
						+ "，进度 " + task.getProgressPercent() + "%，累计写入 " + (run.total.written + counts.written + written));
					save(task);
					counts.countAfterCommit(written);
				});
			} catch (RuntimeException failure) {
				return range + (counts.written > writtenBefore ? " M1 写入后处理失败" : " M1 写入失败");
			}
		}
		return counts.pulled == 0 ? "上游未返回任何 M1 分钟线" : null;
	}

	private static String fetchFailure(Exception failure) {
		for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
			if (cause instanceof CancellationException) return "行情源拉取已取消";
			if (cause instanceof TimeoutException || cause instanceof SocketTimeoutException
					|| cause instanceof org.trade.market.mt5.mt5.TimeoutException) return "行情源拉取超时";
			String detail = cause.getMessage();
			if (cause instanceof IOException && detail != null && detail.startsWith("MT5 account authentication rejected:")) {
				if (detail.equals("MT5 account authentication rejected: status=" + Msg.ACCOUNT_DISABLED.getValue()))
					return "行情源账号已禁用，无法登录";
				return "行情源账号认证失败";
			}
			if (cause instanceof IllegalStateException && detail != null && detail.startsWith("HISTORY_SERVER_STATUS_")) {
				if (detail.equals("HISTORY_SERVER_STATUS_" + Msg.SYMBOL_NOT_FOUND.getValue()))
					return "源品种不存在，无法获取历史数据";
				return "行情源历史数据请求失败";
			}
			if (cause instanceof SocketException || cause instanceof UnknownHostException || cause instanceof EOFException
					|| cause instanceof org.trade.market.mt5.mt5.ConnectException) return "行情源连接失败或已断开";
			if ("HISTORY_SOURCE_CHANGED".equals(detail)) return "行情源配置已变更";
			if ("MT5_HISTORY_SOURCE_UNAVAILABLE".equals(detail)) return "行情源不可用";
		}
		return "M1 数据拉取失败";
	}

	private void failTask(String tenant, Long id, String reason) {
		try {
			transaction.executeWithoutResult(status -> terminate(lockTask(tenant, id), "END", reason));
		} catch (CancellationException cancelled) {
			// A concurrent stop already recorded the terminal state.
		}
	}

	private void save(QuoteSyncTaskEntity task) {
		task.setUpdateTime(LocalDateTime.now());
		if (taskMapper.updateById(task) != 1) throw new ServiceException("同步任务状态更新失败");
	}

	private void terminate(QuoteSyncTaskEntity task, String tag, String reason) {
		task.setStatus(task.getSuccessSymbols() != null && task.getSuccessSymbols() > 0 ? "PARTIAL_SUCCESS" : "FAILED");
		task.setEndTime(LocalDateTime.now());
		task.setErrorSummary(reason + "，已写入的数据已保留");
		save(task);
		int unfinished = task.getTotalSymbols() - task.getSuccessSymbols() - task.getFailedSymbols();
		log(task, "WARN", tag, statusSummary(task) + "，" + task.getErrorSummary()
			+ "，成功 " + task.getSuccessSymbols() + " 个，失败 " + task.getFailedSymbols() + " 个，未完成 " + unfinished + " 个");
	}

	@Transactional(rollbackFor = Exception.class)
	public QuoteSyncHistoryItem stopTask(String idStr) {
		try {
			var task = lockTask(requireOperator(), MarketParitySupport.parseId(idStr, "id"));
			task.setUpdateUser(AuthUtil.getUserId());
			terminate(task, "STOP", "操作员 " + MarketParitySupport.resolveOperator() + " 已停止任务");
			return toItemDTO(task);
		} catch (CancellationException cancelled) {
			throw new ServiceException("任务不存在或已结束");
		}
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

	private void log(QuoteSyncTaskEntity task, String level, String tag, String message) {
		Long userId = task.getUpdateUser();
		LocalDateTime now = LocalDateTime.now();
		QuoteSyncLogEntity log = new QuoteSyncLogEntity();
		log.setTenantId(task.getTenantId());
		log.setTaskId(task.getId().toString());
		log.setLogTime(now);
		log.setLevel(level);
		log.setTag(tag);
		log.setMessage(message);
		log.setIsAnomaly("INFO".equals(level) ? 0 : 1);
		log.setCreateUser(userId);
		log.setCreateTime(now);
		log.setUpdateUser(userId);
		log.setUpdateTime(now);
		log.setIsDeleted(0);
		if (logMapper.insert(log) != 1) throw new ServiceException("同步日志写入失败");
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
