package org.springblade.system.parity.controller;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tenant.annotation.NonDS;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.RoleConstant;
import org.springblade.system.parity.dto.IntegrationSettings.*;
import org.springblade.system.parity.service.IntegrationSettingService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@NonDS
@RestController
@RequiredArgsConstructor
@RequestMapping("/integrations")
@Tag(name = "合作券商、个性化及集群配置")
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
public class IntegrationSettingController {
	private final IntegrationSettingService service;

	@GetMapping("/manager-keys")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "可用的 Manager 密钥")
	public R<List<ManagerKey>> managerKeys() {
		return R.data(service.managerKeys());
	}

	@GetMapping("/brokers")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "合作券商列表")
	public R<List<Saved<Broker>>> brokers() {
		return R.data(service.brokers());
	}

	@PostMapping("/brokers/save")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "保存合作券商")
	public R<Saved<Broker>> saveBroker(@Valid @RequestBody Save<Broker> body) {
		return R.data(service.saveBroker(body));
	}

	@PostMapping("/brokers/remove")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "移除合作券商")
	public R<Boolean> removeBroker(@Valid @RequestBody Target body) {
		return R.data(service.remove(Kind.BROKER, body));
	}

	@GetMapping("/clusters")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "集群列表")
	public R<List<Saved<Cluster>>> clusters() {
		return R.data(service.clusters());
	}

	@PostMapping("/clusters/save")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "保存集群及节点")
	public R<Saved<Cluster>> saveCluster(@Valid @RequestBody Save<Cluster> body) {
		return R.data(service.saveCluster(body));
	}

	@PostMapping("/clusters/remove")
	@ApiOperationSupport(order = 7)
	@Operation(summary = "移除集群")
	public R<Boolean> removeCluster(@Valid @RequestBody Target body) {
		return R.data(service.remove(Kind.CLUSTER, body));
	}

	@GetMapping("/personalization")
	@ApiOperationSupport(order = 8)
	@Operation(summary = "个性化草稿及已发布配置")
	public R<Editions> personalization() {
		return R.data(service.personalization());
	}

	@PostMapping("/personalization/save")
	@ApiOperationSupport(order = 9)
	@Operation(summary = "保存个性化草稿")
	public R<Saved<Personalization>> savePersonalization(@Valid @RequestBody Save<Personalization> body) {
		return R.data(service.savePersonalization(body));
	}

	@PostMapping("/personalization/publish")
	@ApiOperationSupport(order = 10)
	@Operation(summary = "发布已保存的个性化配置")
	public R<Saved<Personalization>> publish(@Valid @RequestBody Target body) {
		return R.data(service.publish(body));
	}
}
