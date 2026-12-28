package org.trade.payment.api;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.RequiredArgsConstructor;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.handler.IPermissionHandler;
import org.springblade.core.tool.api.R;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.payment.dto.FundingQuery;
import org.trade.payment.service.FundingService;
import org.trade.payment.vo.FundingReport;

import java.util.List;

@Validated
@RestController
@RequiredArgsConstructor
@RequestMapping("paymentApi/report/funding")
@Tag(name = "客户出入金分析")
public class FundingApiController {
	private static final String REPORT = "payment:customer-report";
	private static final String ENTRIES = "core:account:moneyRecords";
	private final FundingService service;
	private final IPermissionHandler permissions;

	public record Options(List<FundingReport.Group> groups, boolean canReadEntries) {}

	@GetMapping("/options")
	@PreAuth(menu = REPORT)
	@ApiOperationSupport(order = 1)
	@Operation(summary = "可见交易账户组")
	public R<Options> options() {
		return R.data(new Options(service.groups(), permissions.hasPermission(ENTRIES)));
	}

	@GetMapping("/summary")
	@PreAuth(menu = REPORT)
	@ApiOperationSupport(order = 2)
	@Operation(summary = "已到账出入金统计")
	public R<FundingReport> summary(@Valid FundingQuery query) {
		return R.data(service.report(query));
	}

	@GetMapping("/entries")
	@PreAuth(menu = REPORT, permission = ENTRIES)
	@ApiOperationSupport(order = 3)
	@Operation(summary = "交易账户资金流水")
	public R<IPage<FundingReport.Entry>> entries(@Valid FundingQuery query,
		@RequestParam(defaultValue = "1") @Min(1) @Max(1000000) int current,
		@RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
		return R.data(service.entries(query, current, size));
	}
}
