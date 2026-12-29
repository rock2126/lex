package org.springblade.system.parity.controller;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tenant.annotation.NonDS;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.system.parity.dto.IdRequest;
import org.springblade.system.parity.dto.ManagerApiKeyRequest;
import org.springblade.system.parity.dto.ManagerApiKeyStatusRequest;
import org.springblade.system.parity.dto.ManagerApiKeyWebhookTestRequest;
import org.springblade.system.parity.service.ManagerApiKeyParityService;
import org.springblade.system.parity.vo.ManagerApiKeyCreateResultVO;
import org.springblade.system.parity.vo.ManagerApiKeyListVO;
import org.springblade.system.parity.vo.ManagerApiKeyVO;
import org.springblade.system.parity.vo.ManagerApiKeyWebhookTestResultVO;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@NonDS
@RestController
@RequiredArgsConstructor
@RequestMapping("/manager-api-key")
@Tag(name = "Manager / Trading API Key 管理")
@PreAuth("hasAnyRole('administrator','admin') || hasMenu('settings:api-keys')")
public class ManagerApiKeyController extends BladeController {

	private final ManagerApiKeyParityService managerApiKeyParityService;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "API Key 分页列表")
	public R<ManagerApiKeyListVO> list(
		@RequestParam(required = false) Integer current,
		@RequestParam(required = false) Integer size,
		@RequestParam(required = false) String keyword,
		@RequestParam(required = false) String status,
		@RequestParam(required = false) String type
	) {
		return R.data(managerApiKeyParityService.list(current, size, keyword, status, type));
	}

	@GetMapping("/detail")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "API Key 详情")
	public R<ManagerApiKeyVO> detail(@RequestParam String id) {
		return R.data(managerApiKeyParityService.detail(id));
	}

	@PostMapping("/create")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "创建 API Key（一次性返回明文密钥）")
	public R<ManagerApiKeyCreateResultVO> create(@RequestBody ManagerApiKeyRequest payload) {
		return R.data(managerApiKeyParityService.create(payload));
	}

	@PostMapping("/update")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "更新 API Key 配置")
	public R<ManagerApiKeyVO> update(@RequestBody ManagerApiKeyRequest payload) {
		return R.data(managerApiKeyParityService.update(payload));
	}

	@PostMapping("/submit")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "新增或更新 API Key")
	public R<?> submit(@RequestBody ManagerApiKeyRequest payload) {
		if (payload != null && StringUtil.isNotBlank(payload.getId())) {
			return R.data(managerApiKeyParityService.update(payload));
		}
		return R.data(managerApiKeyParityService.create(payload));
	}

	@PostMapping("/status")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "启用或禁用 API Key")
	public R<Boolean> toggleStatus(@RequestBody ManagerApiKeyStatusRequest payload) {
		String id = payload != null ? payload.getId() : null;
		String status = payload != null ? payload.getStatus() : null;
		return R.data(managerApiKeyParityService.toggleStatus(id, status));
	}

	@PostMapping({"/rotate", "/reset-secret"})
	@ApiOperationSupport(order = 7)
	@Operation(summary = "重置 API Key 密钥（一次性返回新明文密钥）")
	public R<ManagerApiKeyCreateResultVO> rotate(@RequestBody IdRequest payload) {
		String id = payload != null ? payload.getId() : null;
		return R.data(managerApiKeyParityService.rotateSecret(id));
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 8)
	@Operation(summary = "逻辑删除 API Key")
	public R<Boolean> remove(@RequestBody IdRequest payload) {
		String id = payload != null ? payload.getId() : null;
		return R.data(managerApiKeyParityService.remove(id));
	}

	@PostMapping("/test-webhook")
	@ApiOperationSupport(order = 9)
	@Operation(summary = "测试 API Key Webhook 连通与签名")
	public R<ManagerApiKeyWebhookTestResultVO> testWebhook(@RequestBody ManagerApiKeyWebhookTestRequest payload) {
		String id = payload != null ? payload.getId() : null;
		String webhookUrl = payload != null ? payload.getWebhookUrl() : null;
		return R.data(managerApiKeyParityService.testWebhook(id, webhookUrl));
	}
}
