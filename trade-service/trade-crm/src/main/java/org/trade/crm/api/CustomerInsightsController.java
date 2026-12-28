package org.trade.crm.api;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tool.api.R;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.crm.service.CustomerInsightsService;
import org.trade.crm.vo.CustomerInsights;

import java.time.LocalDate;

@RestController
@RequestMapping("crmApi/client")
@Tag(name = "客户分析")
@RequiredArgsConstructor
public class CustomerInsightsController {
	private final CustomerInsightsService service;

	@GetMapping("/insights")
	@PreAuth("hasPermission('crm:client:list')")
	@ApiOperationSupport(order = 21)
	@Operation(summary = "查询可见已开户客户的分布和每日趋势")
	public R<CustomerInsights> insights(
		@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start,
		@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end) {
		return R.data(service.insights(start, end));
	}
}
