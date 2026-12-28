package org.springblade.system.parity.controller;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tenant.annotation.NonDS;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.RoleConstant;
import org.springblade.system.parity.dto.BrandSettingsDTO;
import org.springblade.system.parity.service.BrandSettingParityService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@NonDS
@RestController
@RequiredArgsConstructor
@RequestMapping("/brand")
@Tag(name = "CRM品牌外观设置")
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
public class BrandSettingController extends BladeController {

	private final BrandSettingParityService brandSettingParityService;

	@GetMapping({"/config", ""})
	@ApiOperationSupport(order = 1)
	@Operation(summary = "获取租户品牌配置")
	public R<BrandSettingsDTO> getConfig() {
		return R.data(brandSettingParityService.getConfig());
	}

	@PostMapping("/save")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "保存租户品牌配置")
	public R<BrandSettingsDTO> saveConfig(@RequestBody BrandSettingsDTO payload) {
		return R.data(brandSettingParityService.saveConfig(payload));
	}

	@PutMapping({"/config", ""})
	@ApiOperationSupport(order = 3)
	@Operation(summary = "更新租户品牌配置")
	public R<BrandSettingsDTO> updateConfig(@RequestBody BrandSettingsDTO payload) {
		return R.data(brandSettingParityService.saveConfig(payload));
	}
}
