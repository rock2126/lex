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
import org.springframework.web.bind.annotation.RestController;
import org.trade.core.parity.dto.HotSymbolDTOs.AddHotSymbolParams;
import org.trade.core.parity.dto.HotSymbolDTOs.GuestQuoteConfig;
import org.trade.core.parity.dto.HotSymbolDTOs.HotSymbolItem;
import org.trade.core.parity.dto.HotSymbolDTOs.SaveGuestConfigParams;
import org.trade.core.parity.dto.HotSymbolDTOs.SortHotSymbolsParams;
import org.trade.core.parity.service.HotSymbolParityService;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("coreApi/hotSymbol")
@Tag(name = "热门品种与游客配置接口")
public class HotSymbolApiController extends BladeController {

	private final HotSymbolParityService service;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "查询热门品种有序列表")
	public R<List<HotSymbolItem>> list() {
		return R.data(service.listHotSymbols());
	}

	@PostMapping("/save")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "新增热门品种")
	public R<HotSymbolItem> save(@RequestBody AddHotSymbolParams body) {
		return R.data(service.addHotSymbol(body));
	}

	@PostMapping("/sort")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "热门品种排序")
	public R<Void> sort(@RequestBody SortHotSymbolsParams body) {
		service.sortHotSymbols(body != null ? body.getIds() : null);
		return R.status(true);
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "移除热门品种")
	public R<Void> remove(@RequestBody Map<String, String> body) {
		service.removeHotSymbol(body != null ? body.get("id") : null);
		return R.status(true);
	}

	@GetMapping("/guestConfig")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "查询游客默认行情组配置（默认 Real/FREE_QUOTE）")
	public R<GuestQuoteConfig> guestConfig() {
		return R.data(service.getGuestConfig());
	}

	@PostMapping("/guestConfig/save")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "保存游客默认行情组配置")
	public R<GuestQuoteConfig> saveGuestConfig(@RequestBody SaveGuestConfigParams body) {
		return R.data(service.saveGuestConfig(body));
	}

	@PutMapping("/guestConfig")
	@ApiOperationSupport(order = 7)
	@Operation(summary = "更新游客默认行情组配置（PUT 兼容）")
	public R<GuestQuoteConfig> updateGuestConfig(@RequestBody SaveGuestConfigParams body) {
		return R.data(service.saveGuestConfig(body));
	}
}
