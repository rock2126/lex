package org.trade.market.parity.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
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
import org.trade.market.parity.dto.PriceStatsDTOs.PriceStatsItem;
import org.trade.market.parity.dto.PriceStatsDTOs.PriceStatsListParams;
import org.trade.market.parity.dto.PriceStatsDTOs.RecalculateRequest;
import org.trade.market.parity.service.PriceStatsParityService;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("marketApi/priceStats")
@Tag(name = "价格统计指标接口")
public class PriceStatsApiController extends BladeController {

	private final PriceStatsParityService service;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "分页查询品种价格统计（52W/ATH/区间涨跌幅/最大回撤）")
	public R<IPage<PriceStatsItem>> list(PriceStatsListParams params) {
		return R.data(service.list(params));
	}

	@PostMapping("/recalculate")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "触发重新计算价格统计指标")
	public R<Void> recalculate(@RequestBody(required = false) RecalculateRequest body) {
		service.recalculate(body != null ? body.getSymbols() : null);
		return R.status(true);
	}
}
