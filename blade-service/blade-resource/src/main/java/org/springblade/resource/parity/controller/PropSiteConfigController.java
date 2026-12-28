package org.springblade.resource.parity.controller;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tenant.annotation.NonDS;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.RoleConstant;
import org.springblade.resource.parity.dto.SavePropSectionRequest;
import org.springblade.resource.parity.dto.TranslatePropSectionRequest;
import org.springblade.resource.parity.service.PropSiteConfigParityService;
import org.springblade.resource.parity.vo.PropPublishResultVO;
import org.springblade.resource.parity.vo.PropSiteConfigDocumentVO;
import org.springblade.resource.parity.vo.TranslatePropSectionResultVO;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@NonDS
@RestController
@RequiredArgsConstructor
@RequestMapping("/prop-site-config")
@Tag(name = "PROP官网多语言配置")
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
public class PropSiteConfigController extends BladeController {

	private final PropSiteConfigParityService propSiteConfigParityService;

	@GetMapping({"/detail", ""})
	@ApiOperationSupport(order = 1)
	@Operation(summary = "获取 PROP 官网 7 模块多语言配置")
	public R<PropSiteConfigDocumentVO> detail() {
		return R.data(propSiteConfigParityService.detail());
	}

	@PostMapping("/section/save")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "保存指定语言的单个模块配置")
	public R<PropSiteConfigDocumentVO> saveSection(@RequestBody SavePropSectionRequest payload) {
		return R.data(propSiteConfigParityService.saveSection(payload));
	}

	@PutMapping("/section/save")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "更新指定语言的单个模块配置")
	public R<PropSiteConfigDocumentVO> updateSection(@RequestBody SavePropSectionRequest payload) {
		return R.data(propSiteConfigParityService.saveSection(payload));
	}

	@PostMapping("/publish")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "发布 PROP 官网多语言配置")
	public R<PropPublishResultVO> publish() {
		return R.data(propSiteConfigParityService.publish());
	}

	@GetMapping("/preview")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "按语言预览 PROP 官网配置")
	public R<Map<String, Object>> preview(@RequestParam(required = false, defaultValue = "zh-CN") String language) {
		return R.data(propSiteConfigParityService.preview(language));
	}

	@PostMapping("/translate")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "将当前模块可翻译字段机翻至其他语言")
	public R<TranslatePropSectionResultVO> translate(@RequestBody TranslatePropSectionRequest payload) {
		return R.data(propSiteConfigParityService.translate(payload));
	}
}
