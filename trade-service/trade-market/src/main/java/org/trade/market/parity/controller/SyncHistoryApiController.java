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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncHistoryItem;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncHistoryParams;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncLogEntry;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncTaskConfig;
import org.trade.market.parity.dto.SyncHistoryDTOs.QuoteSyncRoute;
import org.trade.market.parity.service.SyncHistoryParityService;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("marketApi/syncHistory")
@Tag(name = "报价同步历史接口")
public class SyncHistoryApiController extends BladeController {

	private final SyncHistoryParityService service;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "分页查询报价同步任务历史")
	public R<IPage<QuoteSyncHistoryItem>> list(QuoteSyncHistoryParams params) {
		return R.data(service.list(params));
	}

	@GetMapping("/routes")
	@PreAuth(RoleConstant.HAS_ROLE_ADMINISTRATOR)
	@ApiOperationSupport(order = 5)
	@Operation(summary = "可用的 MT5 历史报价源与品种映射")
	public R<List<QuoteSyncRoute>> routes() {
		return R.data(service.routes());
	}

	@PostMapping("/start")
	@PreAuth(RoleConstant.HAS_ROLE_ADMINISTRATOR)
	@ApiOperationSupport(order = 2)
	@Operation(summary = "启动报价异步同步任务（单租户并发度=1限制）")
	public R<QuoteSyncHistoryItem> start(@RequestBody QuoteSyncTaskConfig body) {
		return R.data(service.startTask(body));
	}

	@PostMapping("/stop")
	@PreAuth(RoleConstant.HAS_ROLE_ADMINISTRATOR)
	@ApiOperationSupport(order = 3)
	@Operation(summary = "停止运行中的报价同步任务")
	public R<QuoteSyncHistoryItem> stop(@RequestBody Map<String, String> body) {
		return R.data(service.stopTask(body != null ? body.get("id") : null));
	}

	@GetMapping("/logs")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "查询报价同步任务日志")
	public R<List<QuoteSyncLogEntry>> logs(
		@RequestParam(value = "taskId", required = false) String taskId,
		@RequestParam(value = "onlyAnomaly", required = false) Boolean onlyAnomaly) {
		return R.data(service.logs(taskId, onlyAnomaly));
	}
}
