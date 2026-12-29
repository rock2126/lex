package org.trade.core.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.core.parity.dto.AutomationDTOs.AutomationAction;
import org.trade.core.parity.dto.AutomationDTOs.AutomationExecutionLog;
import org.trade.core.parity.dto.AutomationDTOs.AutomationLogQuery;
import org.trade.core.parity.dto.AutomationDTOs.AutomationRule;
import org.trade.core.parity.dto.AutomationDTOs.ConditionNode;
import org.trade.core.parity.dto.AutomationDTOs.WebhookHeader;
import org.trade.core.parity.dto.AutomationDTOs.WebhookTestRequest;
import org.trade.core.parity.dto.AutomationDTOs.WebhookTestResult;
import org.trade.core.parity.entity.AutomationExecutionLogEntity;
import org.trade.core.parity.entity.AutomationRuleEntity;
import org.trade.core.parity.mapper.AutomationExecutionLogMapper;
import org.trade.core.parity.mapper.AutomationRuleMapper;

import java.math.BigDecimal;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AutomationRuleParityService {

	public static final int MAX_CONDITION_DEPTH = 8;

	private static final Set<String> VALID_TRIGGERS = Set.of(
		"ACCOUNT_CREATED", "ACCOUNT_DEPOSIT", "ACCOUNT_WITHDRAW", "ACCOUNT_BALANCE_CHANGED",
		"ACCOUNT_MARGIN_LEVEL", "ACCOUNT_STOP_OUT", "ACCOUNT_EQUITY_THRESHOLD", "ACCOUNT_INACTIVE_DAYS");
	private static final Set<String> VALID_COMBINATORS = Set.of("AND", "OR");
	private static final Set<String> VALID_OPERATORS = Set.of("EQ", "NEQ", "GT", "GTE", "LT", "LTE", "IN", "NOT_IN", "CONTAINS", "WILDCARD");
	private static final Set<String> NUMERIC_OPERATORS = Set.of("GT", "GTE", "LT", "LTE");
	private static final Set<String> VALID_FIELDS = Set.of(
		"accountGroup", "depositCurrency", "balance", "equity", "freeMargin", "marginLevel",
		"leverage", "accountStatus", "openPositionCount", "inactiveDays", "country", "tags");
	private static final Set<String> VALID_ACTION_TYPES = Set.of("CONFIG", "BALANCE", "POSITION", "WEBHOOK");
	private static final Set<String> VALID_WEBHOOK_METHODS = Set.of("POST", "PUT");

	private final AutomationRuleMapper ruleMapper;
	private final AutomationExecutionLogMapper logMapper;

	public List<AutomationRule> list(String keyword, String triggerEvent, Boolean enabled) {
		String tenantId = ParityJsonSupport.requireTenantId();
		LambdaQueryWrapper<AutomationRuleEntity> wrapper = new LambdaQueryWrapper<AutomationRuleEntity>()
			.eq(AutomationRuleEntity::getTenantId, tenantId)
			.eq(AutomationRuleEntity::getIsDeleted, 0)
			.orderByDesc(AutomationRuleEntity::getUpdateTime)
			.orderByDesc(AutomationRuleEntity::getId);
		if (StringUtils.hasText(keyword)) {
			String kw = keyword.trim();
			wrapper.and(w -> w.like(AutomationRuleEntity::getName, kw)
				.or().like(AutomationRuleEntity::getRemark, kw));
		}
		if (StringUtils.hasText(triggerEvent)) {
			wrapper.eq(AutomationRuleEntity::getTriggerEvent, triggerEvent.trim().toUpperCase(Locale.ROOT));
		}
		if (enabled != null) {
			wrapper.eq(AutomationRuleEntity::getEnabled, Boolean.TRUE.equals(enabled) ? 1 : 0);
		}
		return ruleMapper.selectList(wrapper).stream().map(AutomationRuleParityService::toDTO).toList();
	}

	@Transactional(rollbackFor = Exception.class)
	public AutomationRule save(AutomationRule payload) {
		validateRule(payload);
		String tenantId = ParityJsonSupport.requireTenantId();
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();

		boolean isNew = !StringUtils.hasText(payload.getId());
		AutomationRuleEntity entity;
		if (isNew) {
			entity = new AutomationRuleEntity();
			entity.setTenantId(tenantId);
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setIsDeleted(0);
		} else {
			entity = requireOwned(payload.getId(), tenantId);
		}

		entity.setName(payload.getName().trim());
		if (isNew || payload.getEnabled()!=null) entity.setEnabled(Boolean.TRUE.equals(payload.getEnabled()) ? 1 : 0);
		entity.setPhase(StringUtils.hasText(payload.getPhase()) ? payload.getPhase().trim() : "PHASE_1_ACCOUNT");
		entity.setTriggerEvent(payload.getTriggerEvent().trim().toUpperCase(Locale.ROOT));
		entity.setAccountGroupWildcard(payload.getAccountGroupWildcard() != null ? payload.getAccountGroupWildcard().trim() : "*");
		entity.setConditionTreeJson(ParityJsonSupport.toJson(payload.getConditionTree()));
		entity.setActionsJson(ParityJsonSupport.toJson(payload.getActions() != null ? payload.getActions() : Collections.emptyList()));
		entity.setCooldownSec(payload.getCooldownSec() != null ? payload.getCooldownSec() : 0);
		entity.setMaxExecutionsPerAccount(payload.getMaxExecutionsPerAccount());
		entity.setRemark(payload.getRemark());
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);

		if (Integer.valueOf(1).equals(entity.getEnabled())) AccountAutomation.validate(toDTO(entity));
		int saved = isNew ? ruleMapper.insert(entity) : ruleMapper.updateById(entity);
		if (saved != 1) {
			throw new ServiceException("自动化规则未保存");
		}
		return toDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean remove(String idStr) {
		String tenantId = ParityJsonSupport.requireTenantId();
		AutomationRuleEntity entity = requireOwned(idStr, tenantId);
		entity.setIsDeleted(1);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		return ruleMapper.updateById(entity) > 0;
	}

	@Transactional(rollbackFor = Exception.class)
	public boolean toggleStatus(String idStr, Boolean enabled) {
		if (enabled == null) {
			throw new ServiceException("enabled 参数不能为空");
		}
		String tenantId = ParityJsonSupport.requireTenantId();
		AutomationRuleEntity entity = requireOwned(idStr, tenantId);
		if (enabled) AccountAutomation.validate(toDTO(entity));
		entity.setEnabled(enabled ? 1 : 0);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		return ruleMapper.updateById(entity) > 0;
	}

	public WebhookTestResult testWebhook(WebhookTestRequest request) {
		ParityJsonSupport.requireTenantId();
		if (request == null) {
			throw new ServiceException("Webhook 测试参数不能为空");
		}
		String method = StringUtils.hasText(request.getMethod()) ? request.getMethod().trim().toUpperCase(Locale.ROOT) : "POST";
		if (!VALID_WEBHOOK_METHODS.contains(method)) {
			throw new ServiceException("Webhook 方法仅支持 POST 或 PUT");
		}
		URI uri = validateWebhookUrl(request.getUrl(), true);
		int timeoutMs = request.getTimeoutMs() != null ? Math.max(500, Math.min(request.getTimeoutMs(), 15000)) : 5000;

		long startNs = System.nanoTime();
		try {
			HttpClient client = HttpClient.newBuilder()
				.connectTimeout(Duration.ofMillis(timeoutMs))
				.followRedirects(HttpClient.Redirect.NEVER)
				.build();

			String body = StringUtils.hasText(request.getPayloadTemplate()) ? request.getPayloadTemplate() : "{}";
			HttpRequest.Builder builder = HttpRequest.newBuilder()
				.uri(uri)
				.timeout(Duration.ofMillis(timeoutMs))
				.header("Content-Type", "application/json");
			if (request.getHeaders() != null) {
				for (WebhookHeader h : request.getHeaders()) {
					if (h != null && StringUtils.hasText(h.getKey()) && h.getValue() != null) {
						String key = h.getKey().trim();
						if (!"host".equalsIgnoreCase(key) && !"content-length".equalsIgnoreCase(key)) {
							builder.header(key, h.getValue());
						}
					}
				}
			}
			HttpRequest httpReq = "PUT".equals(method)
				? builder.PUT(HttpRequest.BodyPublishers.ofString(body)).build()
				: builder.POST(HttpRequest.BodyPublishers.ofString(body)).build();

			HttpResponse<String> response = client.send(httpReq, HttpResponse.BodyHandlers.ofString());
			long latencyMs = (System.nanoTime() - startNs) / 1_000_000L;
			String respBody = response.body() != null ? response.body() : "";
			String preview = respBody.length() > 500 ? respBody.substring(0, 500) + "..." : respBody;

			WebhookTestResult result = new WebhookTestResult();
			result.setStatusCode(response.statusCode());
			result.setLatencyMs(latencyMs);
			result.setResponsePreview(preview);
			return result;
		} catch (ServiceException e) {
			throw e;
		} catch (Exception e) {
			throw new ServiceException("Webhook 调用失败: " + e.getMessage());
		}
	}

	public IPage<AutomationExecutionLog> listLogs(AutomationLogQuery query) {
		String tenantId = ParityJsonSupport.requireTenantId();
		int current = query != null && query.getCurrent() != null && query.getCurrent() > 0 ? query.getCurrent() : 1;
		int size = query != null && query.getSize() != null && query.getSize() > 0 ? Math.min(query.getSize(), 200) : 20;

		LambdaQueryWrapper<AutomationExecutionLogEntity> wrapper = new LambdaQueryWrapper<AutomationExecutionLogEntity>()
			.eq(AutomationExecutionLogEntity::getTenantId, tenantId)
			.eq(AutomationExecutionLogEntity::getIsDeleted, 0)
			.orderByDesc(AutomationExecutionLogEntity::getExecutedAt)
			.orderByDesc(AutomationExecutionLogEntity::getId);

		if (query != null) {
			if (StringUtils.hasText(query.getRuleId())) {
				wrapper.eq(AutomationExecutionLogEntity::getRuleId, query.getRuleId().trim());
			}
			if (StringUtils.hasText(query.getAccountId())) {
				wrapper.eq(AutomationExecutionLogEntity::getAccountId, query.getAccountId().trim());
			}
			if (StringUtils.hasText(query.getTriggerEvent())) {
				wrapper.eq(AutomationExecutionLogEntity::getTriggerEvent, query.getTriggerEvent().trim().toUpperCase(Locale.ROOT));
			}
			if (StringUtils.hasText(query.getStatus())) {
				wrapper.eq(AutomationExecutionLogEntity::getStatus, query.getStatus().trim().toUpperCase(Locale.ROOT));
			}
			LocalDateTime start = ParityJsonSupport.parseDateTime(query.getStartTime(), false);
			if (start != null) {
				wrapper.ge(AutomationExecutionLogEntity::getExecutedAt, start);
			}
			LocalDateTime end = ParityJsonSupport.parseDateTime(query.getEndTime(), true);
			if (end != null) {
				wrapper.le(AutomationExecutionLogEntity::getExecutedAt, end);
			}
		}

		Page<AutomationExecutionLogEntity> page = logMapper.selectPage(new Page<>(current, size), wrapper);
		Page<AutomationExecutionLog> voPage = new Page<>(page.getCurrent(), page.getSize(), page.getTotal());
		voPage.setRecords(page.getRecords().stream().map(this::toLogDTO).toList());
		return voPage;
	}

	public static void validateRule(AutomationRule payload) {
		if (payload == null || !StringUtils.hasText(payload.getName())) {
			throw new ServiceException("自动化规则名称不能为空");
		}
		String trigger = payload.getTriggerEvent() != null ? payload.getTriggerEvent().trim().toUpperCase(Locale.ROOT) : "";
		if (!VALID_TRIGGERS.contains(trigger)) {
			throw new ServiceException("无效的触发事件: " + payload.getTriggerEvent());
		}
		if (payload.getCooldownSec() != null && payload.getCooldownSec() < 0) {
			throw new ServiceException("冷却时间不能为负数");
		}
		if (payload.getMaxExecutionsPerAccount() != null && payload.getMaxExecutionsPerAccount() < 1) {
			throw new ServiceException("单账户最大执行次数必须大于等于 1");
		}
		validateConditionTree(payload.getConditionTree(), 0);
		validateActions(payload.getActions());
	}

	public static void validateConditionTree(ConditionNode node, int depth) {
		if (node == null) {
			throw new ServiceException("条件树根节点不能为空");
		}
		if (depth > MAX_CONDITION_DEPTH) {
			throw new ServiceException("条件树嵌套深度不能超过 " + MAX_CONDITION_DEPTH + " 层");
		}
		String kind = node.getKind() != null ? node.getKind().trim().toUpperCase(Locale.ROOT) : "";
		if (depth == 0 && !"GROUP".equals(kind)) {
			throw new ServiceException("条件树根节点必须为 GROUP 类型");
		}
		if ("GROUP".equals(kind)) {
			String comb = node.getCombinator() != null ? node.getCombinator().trim().toUpperCase(Locale.ROOT) : "";
			if (!VALID_COMBINATORS.contains(comb)) {
				throw new ServiceException("条件组组合逻辑必须为 AND 或 OR");
			}
			if (node.getChildren() != null) {
				for (ConditionNode child : node.getChildren()) {
					validateConditionTree(child, depth + 1);
				}
			}
		} else if ("LEAF".equals(kind)) {
			if (!StringUtils.hasText(node.getField()) || !VALID_FIELDS.contains(node.getField().trim())) {
				throw new ServiceException("无效的条件字段: " + node.getField());
			}
			String op = node.getOperator() != null ? node.getOperator().trim().toUpperCase(Locale.ROOT) : "";
			if (!VALID_OPERATORS.contains(op)) {
				throw new ServiceException("无效的条件运算符: " + node.getOperator());
			}
			if (node.getValue() == null || !StringUtils.hasText(node.getValue())) {
				throw new ServiceException("条件叶子节点值不能为空");
			}
			if (NUMERIC_OPERATORS.contains(op)) {
				ParityJsonSupport.parseDecimal(node.getValue(), node.getField());
			}
		} else {
			throw new ServiceException("无效的条件节点类型: " + node.getKind());
		}
	}

	public static void validateActions(List<AutomationAction> actions) {
		if (actions == null || actions.isEmpty()) {
			throw new ServiceException("自动化规则至少需要配置 1 个执行动作");
		}
		for (AutomationAction action : actions) {
			if (action == null) {
				throw new ServiceException("动作配置不能为空");
			}
			String type = action.getType() != null ? action.getType().trim().toUpperCase(Locale.ROOT) : "";
			if (!VALID_ACTION_TYPES.contains(type)) {
				throw new ServiceException("无效的自动化动作类型: " + action.getType());
			}
			if ("BALANCE".equals(type)) {
				BigDecimal amt = ParityJsonSupport.parseDecimal(action.getAmount(), "balance.amount");
				if (amt.compareTo(BigDecimal.ZERO) <= 0) {
					throw new ServiceException("资金调整金额必须大于 0");
				}
			} else if ("WEBHOOK".equals(type)) {
				String method = StringUtils.hasText(action.getMethod()) ? action.getMethod().trim().toUpperCase(Locale.ROOT) : "POST";
				if (!VALID_WEBHOOK_METHODS.contains(method)) {
					throw new ServiceException("Webhook 方法仅支持 POST 或 PUT");
				}
				validateWebhookUrl(action.getUrl(), false);
				if (action.getTimeoutMs() != null && (action.getTimeoutMs() < 100 || action.getTimeoutMs() > 30000)) {
					throw new ServiceException("Webhook 超时时间必须在 100..30000ms 之间");
				}
				if (action.getRetryCount() != null && (action.getRetryCount() < 0 || action.getRetryCount() > 5)) {
					throw new ServiceException("Webhook 重试次数必须在 0..5 之间");
				}
			}
		}
	}

	/**
	 * SSRF-safe Webhook URL validator: rejects non-HTTP(S) schemes, localhost/internal domains,
	 * loopback, link-local (including cloud metadata 169.254.169.254), RFC1918 private networks,
	 * IPv6 ULA/loopback/link-local, and optionally resolves DNS to verify every resolved IP.
	 */
	public static URI validateWebhookUrl(String rawUrl, boolean resolveDns) {
		if (!StringUtils.hasText(rawUrl)) {
			throw new ServiceException("Webhook URL 不能为空");
		}
		URI uri;
		try {
			uri = URI.create(rawUrl.trim());
		} catch (Exception e) {
			throw new ServiceException("Webhook URL 格式不合法");
		}
		String scheme = uri.getScheme();
		if (scheme == null || (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme))) {
			throw new ServiceException("Webhook URL 仅允许 http/https 协议");
		}
		String host = uri.getHost();
		if (!StringUtils.hasText(host)) {
			throw new ServiceException("Webhook URL 缺少主机名");
		}
		String lowerHost = host.toLowerCase(Locale.ROOT);
		if (lowerHost.startsWith("[") && lowerHost.endsWith("]")) {
			lowerHost = lowerHost.substring(1, lowerHost.length() - 1);
		}
		if ("localhost".equals(lowerHost)
			|| lowerHost.endsWith(".localhost")
			|| lowerHost.endsWith(".local")
			|| lowerHost.endsWith(".internal")
			|| "metadata.google.internal".equals(lowerHost)) {
			throw new ServiceException("Webhook URL 禁止访问本地或内网域名: " + host);
		}

		// If literal IP address, validate directly without relying on DNS
		if (isLiteralIp(lowerHost)) {
			try {
				InetAddress addr = InetAddress.getByName(lowerHost);
				if (isDisallowedAddress(addr)) {
					throw new ServiceException("Webhook URL 禁止访问私网、回环或链路本地地址: " + host);
				}
			} catch (ServiceException e) {
				throw e;
			} catch (Exception e) {
				throw new ServiceException("Webhook IP 地址解析失败: " + host);
			}
		} else if (resolveDns) {
			try {
				InetAddress[] resolved = InetAddress.getAllByName(lowerHost);
				if (resolved == null || resolved.length == 0) {
					throw new ServiceException("Webhook 域名无法解析: " + host);
				}
				for (InetAddress addr : resolved) {
					if (isDisallowedAddress(addr)) {
						throw new ServiceException("Webhook 域名解析到受限内网地址，已拒绝请求: " + host);
					}
				}
			} catch (ServiceException e) {
				throw e;
			} catch (Exception e) {
				throw new ServiceException("Webhook 域名解析失败: " + host);
			}
		}
		return uri;
	}

	private static boolean isLiteralIp(String host) {
		return host.contains(":") || host.matches("^\\d{1,3}(\\.\\d{1,3}){3}$") || host.matches("^\\d+$");
	}

	public static boolean isDisallowedAddress(InetAddress addr) {
		if (addr.isAnyLocalAddress()
			|| addr.isLoopbackAddress()
			|| addr.isLinkLocalAddress()
			|| addr.isSiteLocalAddress()
			|| addr.isMulticastAddress()) {
			return true;
		}
		byte[] bytes = addr.getAddress();
		if (bytes.length == 4) {
			int b0 = bytes[0] & 0xFF;
			int b1 = bytes[1] & 0xFF;
			// 0.0.0.0/8, 10.0.0.0/8, 100.64.0.0/10 (CGNAT), 127.0.0.0/8, 169.254.0.0/16, 172.16.0.0/12, 192.168.0.0/16
			if (b0 == 0 || b0 == 10 || b0 == 127) {
				return true;
			}
			if (b0 == 100 && (b1 >= 64 && b1 <= 127)) {
				return true;
			}
			if (b0 == 169 && b1 == 254) {
				return true;
			}
			if (b0 == 172 && (b1 >= 16 && b1 <= 31)) {
				return true;
			}
			if (b0 == 192 && b1 == 168) {
				return true;
			}
		} else if (addr instanceof Inet6Address && bytes.length == 16) {
			// Unique local IPv6 fc00::/7
			int first = bytes[0] & 0xFE;
			if (first == 0xFC) {
				return true;
			}
		}
		return false;
	}

	private AutomationRuleEntity requireOwned(String idStr, String tenantId) {
		Long id = ParityJsonSupport.parseId(idStr, "id");
		AutomationRuleEntity entity = ruleMapper.selectOne(new LambdaQueryWrapper<AutomationRuleEntity>()
			.eq(AutomationRuleEntity::getId, id)
			.eq(AutomationRuleEntity::getTenantId, tenantId)
			.eq(AutomationRuleEntity::getIsDeleted, 0)
			.last("FOR UPDATE"));
		if (entity == null) {
			throw new ServiceException("自动化规则不存在");
		}
		return entity;
	}

	static AutomationRule toDTO(AutomationRuleEntity entity) {
		AutomationRule dto = new AutomationRule();
		dto.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		dto.setName(entity.getName());
		dto.setEnabled(Integer.valueOf(1).equals(entity.getEnabled()));
		dto.setPhase(entity.getPhase());
		dto.setTriggerEvent(entity.getTriggerEvent());
		dto.setAccountGroupWildcard(entity.getAccountGroupWildcard());
		dto.setConditionTree(ParityJsonSupport.fromJson(entity.getConditionTreeJson(), ConditionNode.class, null));
		dto.setActions(ParityJsonSupport.fromJsonList(entity.getActionsJson(), new TypeReference<List<AutomationAction>>() {}));
		dto.setCooldownSec(entity.getCooldownSec() != null ? entity.getCooldownSec() : 0);
		dto.setMaxExecutionsPerAccount(entity.getMaxExecutionsPerAccount());
		dto.setRemark(entity.getRemark());
		dto.setUpdatedAt(ParityJsonSupport.formatDateTime(entity.getUpdateTime()));
		return dto;
	}

	private AutomationExecutionLog toLogDTO(AutomationExecutionLogEntity entity) {
		AutomationExecutionLog dto = new AutomationExecutionLog();
		dto.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		dto.setRuleId(entity.getRuleId());
		dto.setRuleName(entity.getRuleName());
		dto.setTriggerEvent(entity.getTriggerEvent());
		dto.setAccountId(entity.getAccountId());
		dto.setAccountGroup(entity.getAccountGroup());
		dto.setMatched(Integer.valueOf(1).equals(entity.getMatched()));
		dto.setActionSummary(entity.getActionSummary());
		dto.setStatus(entity.getStatus());
		dto.setErrorMessage(entity.getErrorMessage());
		dto.setDurationMs(entity.getDurationMs() != null ? entity.getDurationMs() : 0);
		dto.setExecutedAt(ParityJsonSupport.formatDateTime(entity.getExecutedAt()));
		return dto;
	}
}
