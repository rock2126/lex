package org.trade.core.parity.controller;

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
import org.springframework.web.bind.annotation.RestController;
import org.trade.core.parity.dto.LeverageRuleDTOs.AssignGroupsRequest;
import org.trade.core.parity.dto.LeverageRuleDTOs.IdsRequest;
import org.trade.core.parity.dto.LeverageRuleDTOs.LeverageRuleSet;
import org.trade.core.parity.dto.LeverageRuleDTOs.RemoveGroupsRequest;
import org.trade.core.parity.service.LeverageRuleParityService;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("coreApi/leverageRule")
@Tag(name = "浮动杠杆规则接口")
public class LeverageRuleApiController extends BladeController {

	private final LeverageRuleParityService service;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "查询浮动杠杆规则组列表")
	public R<List<LeverageRuleSet>> list() {
		return R.data(service.list());
	}

	@PostMapping("/save")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "新增或更新浮动杠杆规则组（上限30条、单规则阶梯上限20档）")
	public R<LeverageRuleSet> save(@RequestBody LeverageRuleSet body) {
		return R.data(service.save(body));
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "删除浮动杠杆规则组")
	public R<Void> remove(@RequestBody Map<String, String> body) {
		service.remove(body != null ? body.get("id") : null);
		return R.status(true);
	}

	@PostMapping("/sort")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "调整浮动杠杆规则组优先级排序")
	public R<Void> sort(@RequestBody IdsRequest body) {
		service.sort(body != null ? body.getIds() : null);
		return R.status(true);
	}

	@PostMapping("/assignGroups")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "为规则组绑定账户组表达式")
	public R<LeverageRuleSet> assignGroups(@RequestBody AssignGroupsRequest body) {
		return R.data(service.assignGroups(
			body != null ? body.getId() : null,
			body != null ? body.getAssignedGroups() : null));
	}

	@PostMapping("/removeGroups")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "从规则组移除指定账户组")
	public R<LeverageRuleSet> removeGroups(@RequestBody RemoveGroupsRequest body) {
		return R.data(service.removeGroups(
			body != null ? body.getId() : null,
			body != null ? body.getGroupPaths() : null));
	}
}
