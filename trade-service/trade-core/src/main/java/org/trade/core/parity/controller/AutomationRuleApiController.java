package org.trade.core.parity.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.RoleConstant;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.core.parity.dto.AutomationDTOs.AutomationExecutionLog;
import org.trade.core.parity.dto.AutomationDTOs.AutomationLogQuery;
import org.trade.core.parity.dto.AutomationDTOs.AutomationRule;
import org.trade.core.parity.dto.AutomationDTOs.WebhookTestRequest;
import org.trade.core.parity.dto.AutomationDTOs.WebhookTestResult;
import org.trade.core.parity.dto.RoutingDTOs.StatusToggleRequest;
import org.trade.core.parity.service.AutomationRuleParityService;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("coreApi/automation")
@Tag(name = "自动化引擎接口")
public class AutomationRuleApiController extends BladeController {

	private final AutomationRuleParityService service;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "查询自动化规则列表")
	public R<List<AutomationRule>> list(
		@RequestParam(value = "keyword", required = false) String keyword,
		@RequestParam(value = "triggerEvent", required = false) String triggerEvent,
		@RequestParam(value = "enabled", required = false) Boolean enabled) {
		return R.data(service.list(keyword, triggerEvent, enabled));
	}

	@PostMapping("/save")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "保存自动化规则（含嵌套 AND/OR 树与 SSRF 安全校验）")
	public R<AutomationRule> save(@RequestBody AutomationRule body) {
		return R.data(service.save(body));
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "删除自动化规则")
	public R<Boolean> remove(@RequestBody Map<String, String> body) {
		return R.data(service.remove(body != null ? body.get("id") : null));
	}

	@PostMapping("/status")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "启停自动化规则")
	public R<Boolean> status(@RequestBody StatusToggleRequest body) {
		return R.data(service.toggleStatus(
			body != null ? body.getId() : null,
			body != null ? body.getEnabled() : null));
	}

	@PostMapping("/webhook/test")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "测试 Webhook 连通性（严格 SSRF 校验）")
	public R<WebhookTestResult> testWebhook(@RequestBody WebhookTestRequest body) {
		return R.data(service.testWebhook(body));
	}

	@GetMapping("/logs")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "分页查询自动化执行日志")
	public R<IPage<AutomationExecutionLog>> logs(AutomationLogQuery query) {
		return R.data(service.listLogs(query));
	}
}
