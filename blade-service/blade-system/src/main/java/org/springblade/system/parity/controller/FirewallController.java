package org.springblade.system.parity.controller;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tenant.annotation.NonDS;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.RoleConstant;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.system.parity.dto.FirewallBlockMessageRequest;
import org.springblade.system.parity.dto.FirewallRuleRequest;
import org.springblade.system.parity.dto.IdRequest;
import org.springblade.system.parity.service.FirewallParityService;
import org.springblade.system.parity.support.FirewallRuleValidator;
import org.springblade.system.parity.vo.FirewallApplyResultVO;
import org.springblade.system.parity.vo.FirewallConfigOverviewVO;
import org.springblade.system.parity.vo.FirewallRuleListVO;
import org.springblade.system.parity.vo.FirewallRuleVO;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Collections;
import java.util.Map;

@NonDS
@RestController
@RequiredArgsConstructor
@RequestMapping("/firewall")
@Tag(name = "CRM防火墙规则管理")
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
public class FirewallController extends BladeController {

	private final FirewallParityService firewallParityService;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "防火墙规则列表")
	public R<FirewallRuleListVO> list(
		@RequestParam(required = false) Integer current,
		@RequestParam(required = false) Integer size,
		@RequestParam(required = false) String action,
		@RequestParam(required = false) String scope,
		@RequestParam(required = false) String ruleStatus,
		@RequestParam(required = false) String keyword,
		HttpServletRequest request
	) {
		String clientIp = FirewallRuleValidator.extractClientIp(request);
		return R.data(firewallParityService.list(current, size, action, scope, ruleStatus, keyword, clientIp));
	}

	@GetMapping("/overview")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "防火墙配置概览")
	public R<FirewallConfigOverviewVO> overview(HttpServletRequest request) {
		String clientIp = FirewallRuleValidator.extractClientIp(request);
		return R.data(firewallParityService.overview(clientIp));
	}

	@GetMapping("/current-ip")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "获取当前客户端 IP")
	public R<Map<String, String>> currentIp(HttpServletRequest request) {
		String clientIp = FirewallRuleValidator.extractClientIp(request);
		return R.data(Collections.singletonMap("ip", clientIp == null ? "" : clientIp));
	}

	@PostMapping("/create")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "新增防火墙规则（草稿）")
	public R<FirewallRuleVO> create(@RequestBody FirewallRuleRequest payload, HttpServletRequest request) {
		String clientIp = FirewallRuleValidator.extractClientIp(request);
		return R.data(firewallParityService.create(payload, clientIp));
	}

	@PostMapping("/update")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "更新防火墙规则（草稿）")
	public R<FirewallRuleVO> update(@RequestBody FirewallRuleRequest payload, HttpServletRequest request) {
		String clientIp = FirewallRuleValidator.extractClientIp(request);
		return R.data(firewallParityService.update(payload, clientIp));
	}

	@PostMapping("/submit")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "新增或更新防火墙规则（草稿）")
	public R<FirewallRuleVO> submit(@RequestBody FirewallRuleRequest payload, HttpServletRequest request) {
		String clientIp = FirewallRuleValidator.extractClientIp(request);
		if (payload != null && StringUtil.isNotBlank(payload.getId())) {
			return R.data(firewallParityService.update(payload, clientIp));
		}
		return R.data(firewallParityService.create(payload, clientIp));
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 7)
	@Operation(summary = "逻辑删除防火墙规则")
	public R<Boolean> remove(@RequestBody IdRequest payload, HttpServletRequest request) {
		String clientIp = FirewallRuleValidator.extractClientIp(request);
		String id = payload != null ? payload.getId() : null;
		return R.data(firewallParityService.remove(id, clientIp));
	}

	@PostMapping("/apply")
	@ApiOperationSupport(order = 8)
	@Operation(summary = "应用待生效防火墙规则")
	public R<FirewallApplyResultVO> apply(HttpServletRequest request) {
		String clientIp = FirewallRuleValidator.extractClientIp(request);
		return R.data(firewallParityService.apply(clientIp));
	}

	@PostMapping("/discard")
	@ApiOperationSupport(order = 9)
	@Operation(summary = "撤销未应用的草稿变更")
	public R<Boolean> discard() {
		return R.data(firewallParityService.discard());
	}

	@PostMapping("/block-message")
	@ApiOperationSupport(order = 10)
	@Operation(summary = "更新自定义拦截提示语")
	public R<Boolean> updateBlockMessage(@RequestBody FirewallBlockMessageRequest payload) {
		String blockMessage = payload != null ? payload.getBlockMessage() : null;
		return R.data(firewallParityService.updateBlockMessage(blockMessage));
	}
}
