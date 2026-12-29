package org.springblade.system.parity.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springblade.common.apikey.ApiKeyAuthSpec;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tenant.annotation.NonDS;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.RoleConstant;
import org.springblade.system.parity.service.ManagerApiKeyParityService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal service-to-service API Key resolver used by blade-gateway on Redis cache miss.
 * Externally blocked by blade-gateway AuthFilter.INTERNAL_ONLY_URL and requires internal admin JWT.
 */
@NonDS
@RestController
@RequiredArgsConstructor
@RequestMapping("/internal/manager-api-key")
@Tag(name = "API Key 内部解析接口")
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
public class InternalApiKeyController {

	private final ManagerApiKeyParityService managerApiKeyParityService;

	@GetMapping("/resolve")
	@Operation(summary = "按 secretHash 解析 API Key 鉴权规格（仅供网关内部调用）")
	public R<ApiKeyAuthSpec> resolve(@RequestParam("secretHash") String secretHash) {
		return R.data(managerApiKeyParityService.resolveBySecretHash(secretHash));
	}
}
