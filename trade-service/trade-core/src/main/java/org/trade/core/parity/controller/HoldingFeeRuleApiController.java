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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.core.parity.dto.HoldingFeeDTOs.CsvImportRequest;
import org.trade.core.parity.dto.HoldingFeeDTOs.FeeCalcRequest;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeChargeEntry;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeRefundPreview;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeRule;
import org.trade.core.parity.dto.HoldingFeeDTOs.HoldingFeeSymbolItem;
import org.trade.core.parity.dto.HoldingFeeDTOs.ToggleStatusRequest;
import org.trade.core.parity.dto.LeverageRuleDTOs.IdsRequest;
import org.trade.core.parity.service.HoldingFeeRuleParityService;
import org.trade.core.parity.service.ParityJsonSupport;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("coreApi/holdingFeeRule")
@Tag(name = "持仓费规则接口")
public class HoldingFeeRuleApiController extends BladeController {

	private final HoldingFeeRuleParityService service;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "查询持仓费规则列表")
	public R<List<HoldingFeeRule>> list() {
		return R.data(service.list());
	}

	@PostMapping("/save")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "新增或更新持仓费规则")
	public R<HoldingFeeRule> save(@RequestBody HoldingFeeRule body) {
		return R.data(service.save(body));
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "删除持仓费规则")
	public R<Void> remove(@RequestBody Map<String, String> body) {
		service.remove(body != null ? body.get("id") : null);
		return R.status(true);
	}

	@PostMapping("/toggleStatus")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "启停持仓费规则")
	public R<HoldingFeeRule> toggleStatus(@RequestBody ToggleStatusRequest body) {
		return R.data(service.toggleStatus(
			body != null ? body.getId() : null,
			body != null ? body.getStatus() : null));
	}

	@PostMapping("/sort")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "调整持仓费规则优先级排序")
	public R<Void> sort(@RequestBody IdsRequest body) {
		service.sort(body != null ? body.getIds() : null);
		return R.status(true);
	}

	@GetMapping("/refundPreview")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "查询订单持仓费扣费明细用于退款试算")
	public R<List<HoldingFeeChargeEntry>> refundPreview(@RequestParam("orderId") String orderId) {
		return R.data(service.getOrderCharges(orderId));
	}

	@GetMapping("/refundSummary")
	@ApiOperationSupport(order = 7)
	@Operation(summary = "计算订单持仓费退款汇总")
	public R<HoldingFeeRefundPreview> refundSummary(@RequestParam("orderId") String orderId) {
		List<HoldingFeeChargeEntry> entries = service.getOrderCharges(orderId);
		return R.data(service.buildRefundPreview(orderId, entries));
	}

	@PostMapping("/csvImport")
	@ApiOperationSupport(order = 8)
	@Operation(summary = "CSV 批量导入持仓费品种费率")
	public R<List<HoldingFeeSymbolItem>> csvImport(@RequestBody CsvImportRequest body) {
		return R.data(service.importCsvSymbols(
			body != null ? body.getRuleId() : null,
			body != null ? body.getCsvContent() : null));
	}

	@GetMapping("/csvExport")
	@ApiOperationSupport(order = 9)
	@Operation(summary = "导出持仓费品种费率为 CSV")
	public R<String> csvExport(@RequestParam("ruleId") String ruleId) {
		return R.data(service.exportCsvSymbols(ruleId));
	}

	@PostMapping("/calculate")
	@ApiOperationSupport(order = 10)
	@Operation(summary = "使用 BigDecimal 试算单次持仓费")
	public R<String> calculate(@RequestBody FeeCalcRequest body) {
		BigDecimal rate = ParityJsonSupport.parseDecimal(body != null ? body.getFeeRate() : null, "feeRate");
		BigDecimal lots = ParityJsonSupport.parseDecimal(body != null ? body.getLots() : null, "lots");
		BigDecimal coeff = ParityJsonSupport.parseDecimal(body != null ? body.getWeekdayCoefficient() : null, "weekdayCoefficient");
		int scale = body != null && body.getScale() != null ? body.getScale() : 2;
		return R.data(HoldingFeeRuleParityService.calculateHoldingFee(rate, lots, coeff, scale).toPlainString());
	}
}
