package org.trade.crm.api;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tool.api.R;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springblade.core.secure.handler.IPermissionHandler;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.crm.service.ClientClosureService;

@RestController
@RequestMapping("crmApi/client")
@Tag(name = "客户注销")
@RequiredArgsConstructor
public class ClientClosureController {
	private final ClientClosureService service;
	private final IPermissionHandler permissions;

	public record Capabilities(boolean manageClients, boolean closeClients, boolean closeAccounts, boolean openAccounts) {}

	@GetMapping("/capabilities")
	@PreAuth("hasMenu('customer:list,customer:account')")
	@ApiOperationSupport(order = 52)
	@Operation(summary = "当前操作人的客户和账户权限")
	public R<Capabilities> capabilities() {
		return R.data(new Capabilities(permissions.hasPermission("crm:client:update"),
			permissions.hasPermission("crm:client:remove"), permissions.hasPermission("core:account:remove"),
			permissions.hasPermission("core:account:save")));
	}

	@PostMapping("/closure")
	@PreAuth("hasPermission('crm:client:remove')")
	@ApiOperationSupport(order = 51)
	@Operation(summary = "申请或撤销注销，冷静期满后确认注销")
	public R<String> closure(@RequestParam long clientId, @RequestParam ClientClosureService.Action action,
	                         @RequestParam(required = false) Long ticket) {
		return R.data(service.transition(clientId, action, ticket));
	}
}
