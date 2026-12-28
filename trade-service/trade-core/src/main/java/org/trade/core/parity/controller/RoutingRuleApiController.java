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
import org.trade.core.parity.dto.LeverageRuleDTOs.IdsRequest;
import org.trade.core.parity.dto.RoutingDTOs.RoutingLogItem;
import org.trade.core.parity.dto.RoutingDTOs.RoutingLogQuery;
import org.trade.core.parity.dto.RoutingDTOs.RoutingRule;
import org.trade.core.parity.dto.RoutingDTOs.StatusToggleRequest;
import org.trade.core.parity.service.RoutingRuleParityService;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("coreApi/routing")
@Tag(name = "订单路由引擎接口")
public class RoutingRuleApiController extends BladeController {

	private final RoutingRuleParityService service;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "查询路由规则列表")
	public R<List<RoutingRule>> list(
		@RequestParam(value = "keyword", required = false) String keyword,
		@RequestParam(value = "enabled", required = false) Boolean enabled) {
		return R.data(service.list(keyword, enabled));
	}

	@PostMapping("/save")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "保存路由规则（上限32条）")
	public R<RoutingRule> save(@RequestBody RoutingRule body) {
		return R.data(service.save(body));
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "删除路由规则")
	public R<Boolean> remove(@RequestBody Map<String, String> body) {
		return R.data(service.remove(body != null ? body.get("id") : null));
	}

	@PostMapping("/status")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "启停路由规则")
	public R<Boolean> status(@RequestBody StatusToggleRequest body) {
		return R.data(service.toggleStatus(
			body != null ? body.getId() : null,
			body != null ? body.getEnabled() : null));
	}

	@PostMapping("/reorder")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "调整路由规则优先级排序")
	public R<Boolean> reorder(@RequestBody IdsRequest body) {
		return R.data(service.reorder(body != null ? body.getIds() : null));
	}

	@GetMapping("/logs")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "分页查询路由命中日志")
	public R<IPage<RoutingLogItem>> logs(RoutingLogQuery query) {
		return R.data(service.listLogs(query));
	}
}
