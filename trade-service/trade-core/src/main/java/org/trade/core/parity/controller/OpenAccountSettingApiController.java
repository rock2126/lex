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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.NativeAccountTypeConfig;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.OpenAccountEntryResolution;
import org.trade.core.parity.dto.OpenAccountSettingDTOs.OpenAccountMetaConfig;
import org.trade.core.parity.service.OpenAccountSettingParityService;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("coreApi/openAccountSetting")
@Tag(name = "开户设置管理接口")
public class OpenAccountSettingApiController extends BladeController {

	private final OpenAccountSettingParityService service;

	@GetMapping("/detail")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "获取开户元数据配置（声明、协议、10项公司链接）")
	public R<OpenAccountMetaConfig> detail() {
		return R.data(service.getMetaConfig());
	}

	@PostMapping("/saveMeta")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "保存开户元数据配置")
	public R<OpenAccountMetaConfig> saveMeta(@RequestBody OpenAccountMetaConfig body) {
		return R.data(service.saveMetaConfig(body));
	}

	@PutMapping("/detail")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "更新开户元数据配置（PUT 兼容）")
	public R<OpenAccountMetaConfig> updateMeta(@RequestBody OpenAccountMetaConfig body) {
		return R.data(service.saveMetaConfig(body));
	}

	@GetMapping("/accountTypes")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "获取原生开户账户类型列表")
	public R<List<NativeAccountTypeConfig>> accountTypes(
		@RequestParam(value = "environment", required = false) String environment,
		@RequestParam(value = "islamic", required = false) Boolean islamic,
		@RequestParam(value = "keyword", required = false) String keyword) {
		return R.data(service.listAccountTypes(environment, islamic, keyword));
	}

	@PostMapping("/accountTypes/save")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "保存原生开户账户类型配置")
	public R<NativeAccountTypeConfig> saveAccountType(@RequestBody NativeAccountTypeConfig body) {
		return R.data(service.saveAccountType(body));
	}

	@PostMapping("/accountTypes/remove")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "删除原生开户账户类型配置")
	public R<Void> removeAccountType(@RequestBody Map<String, String> body) {
		service.removeAccountType(body != null ? body.get("id") : null);
		return R.status(true);
	}

	@GetMapping("/resolve")
	@ApiOperationSupport(order = 7)
	@Operation(summary = "解析客户端开户入口（外链优先于原生配置）")
	public R<OpenAccountEntryResolution> resolve(@RequestParam(value = "environment", defaultValue = "REAL") String environment) {
		return R.data(service.resolveOpeningEntry(environment));
	}
}
