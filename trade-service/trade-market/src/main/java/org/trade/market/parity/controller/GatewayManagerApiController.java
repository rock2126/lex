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
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayAlertRuleConfig;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayAlerts;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayHistoryQuery;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayHistoryRecord;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayLogItem;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayLogQuery;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayPositionOrderRecord;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayRecord;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayReconnectResult;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewaySymbolBrowseItem;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewaySymbolImportTask;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewaySymbolSyncRequest;
import org.trade.market.parity.dto.GatewayManagerDTOs.IdsRequest;
import org.trade.market.parity.dto.GatewayManagerDTOs.StatusToggleRequest;
import org.trade.market.parity.dto.GatewayManagerDTOs.StopSyncRequest;
import org.trade.market.parity.dto.GatewayManagerDTOs.UpdateSymbolInfoConfig;
import org.trade.market.parity.service.GatewayManagerParityService;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("marketApi/gateway")
@Tag(name = "LP 网关管理接口")
public class GatewayManagerApiController extends BladeController {

	private final GatewayManagerParityService service;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "查询 LP 网关列表")
	public R<List<GatewayRecord>> list(
		@RequestParam(value = "keyword", required = false) String keyword,
		@RequestParam(value = "gatewayType", required = false) String gatewayType,
		@RequestParam(value = "enabled", required = false) Boolean enabled) {
		return R.data(service.list(keyword, gatewayType, enabled));
	}

	@PostMapping("/save")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "新增或更新 LP 网关配置")
	public R<GatewayRecord> save(@RequestBody GatewayRecord body) {
		return R.data(service.save(body));
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "删除 LP 网关")
	public R<Boolean> remove(@RequestBody Map<String, String> body) {
		return R.data(service.remove(body != null ? body.get("id") : null));
	}

	@PostMapping("/status")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "启停 LP 网关")
	public R<Boolean> status(@RequestBody StatusToggleRequest body) {
		return R.data(service.toggleStatus(
			body != null ? body.getId() : null,
			body != null ? body.getEnabled() : null));
	}

	@PostMapping("/reorder")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "调整 LP 网关优先级排序")
	public R<Boolean> reorder(@RequestBody IdsRequest body) {
		return R.data(service.reorder(body != null ? body.getIds() : null));
	}

	@PostMapping("/reconnect")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "重连 LP 网关")
	public R<GatewayReconnectResult> reconnect(@RequestBody Map<String, String> body) {
		var result = service.reconnect(body != null ? body.get("id") : null);
		return result.connected() ? R.data(result) : R.fail("未确认 LP 会话登录，请检查网关日志");
	}

	@PostMapping("/update-symbol-info")
	@ApiOperationSupport(order = 7)
	@Operation(summary = "保存自动更新品种信息调度配置")
	public R<Boolean> saveUpdateSymbolInfo(@RequestBody UpdateSymbolInfoConfig body) {
		return R.data(service.saveUpdateSymbolInfo(body));
	}

	@GetMapping("/symbols/browse")
	@ApiOperationSupport(order = 8)
	@Operation(summary = "浏览网关上游品种列表")
	public R<List<GatewaySymbolBrowseItem>> browseSymbols(
		@RequestParam("gatewayId") String gatewayId,
		@RequestParam(value = "keyword", required = false) String keyword) {
		return R.data(service.browseSymbols(gatewayId, keyword));
	}

	@PostMapping("/symbols/sync")
	@ApiOperationSupport(order = 9)
	@Operation(summary = "触发网关品种导入/同步任务")
	public R<GatewaySymbolImportTask> startSymbolSync(@RequestBody GatewaySymbolSyncRequest body) {
		return R.data(service.startSymbolSync(body));
	}

	@GetMapping("/symbols/sync/status")
	@ApiOperationSupport(order = 10)
	@Operation(summary = "查询网关品种同步任务状态")
	public R<GatewaySymbolImportTask> getSymbolSyncStatus(
		@RequestParam("gatewayId") String gatewayId,
		@RequestParam("taskId") String taskId) {
		return R.data(service.getSymbolSyncStatus(gatewayId, taskId));
	}

	@PostMapping("/symbols/sync/stop")
	@ApiOperationSupport(order = 11)
	@Operation(summary = "停止网关品种同步任务")
	public R<Boolean> stopSymbolSync(@RequestBody StopSyncRequest body) {
		return R.data(service.stopSymbolSync(
			body != null ? body.getGatewayId() : null,
			body != null ? body.getTaskId() : null));
	}

	@GetMapping("/positions")
	@ApiOperationSupport(order = 12)
	@Operation(summary = "查询网关持仓单列表")
	public R<List<GatewayPositionOrderRecord>> positions(
		@RequestParam(value = "gatewayCodes", required = false) String gatewayCodes,
		@RequestParam(value = "symbol", required = false) String symbol,
		@RequestParam(value = "status", required = false) String status,
		@RequestParam(value = "startTime", required = false) String startTime,
		@RequestParam(value = "endTime", required = false) String endTime) {
		return R.data(service.listPositions(gatewayCodes, symbol, status, startTime, endTime));
	}

	@GetMapping("/history")
	@ApiOperationSupport(order = 13)
	@Operation(summary = "分页查询网关历史订单执行记录")
	public R<IPage<GatewayHistoryRecord>> history(GatewayHistoryQuery query) {
		return R.data(service.listHistory(query));
	}

	@GetMapping("/history/alert-config")
	@ApiOperationSupport(order = 16)
	@Operation(summary = "读取租户网关预警配置和跨页预警统计")
	public R<GatewayAlerts> historyAlerts(GatewayHistoryQuery query) {
		return R.data(service.historyAlerts(query));
	}

	@PostMapping("/history/alert-config")
	@ApiOperationSupport(order = 14)
	@Operation(summary = "保存网关历史拒单率与超时告警配置")
	public R<Boolean> saveAlertConfig(@RequestBody GatewayAlertRuleConfig body) {
		return R.data(service.saveAlertConfig(body));
	}

	@GetMapping("/logs")
	@ApiOperationSupport(order = 15)
	@Operation(summary = "分页查询网关连接与执行日志")
	public R<IPage<GatewayLogItem>> logs(GatewayLogQuery query) {
		return R.data(service.listLogs(query));
	}
}
