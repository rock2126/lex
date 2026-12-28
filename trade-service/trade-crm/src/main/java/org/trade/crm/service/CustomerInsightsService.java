package org.trade.crm.service;

import lombok.RequiredArgsConstructor;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.constant.RoleConstant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.Assert;
import org.trade.crm.mapper.CustomerInsightsMapper;
import org.trade.crm.vo.CustomerInsights;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CustomerInsightsService {
	private final CustomerInsightsMapper mapper;

	@Transactional(readOnly = true)
	public CustomerInsights insights(LocalDate start, LocalDate end) {
		LocalDate today = LocalDate.now();
		Assert.isTrue(start != null && end != null && !start.isAfter(end)
			&& !end.isAfter(today) && end.isBefore(start.plusDays(366)), "Invalid date range");
		String tenant = AuthUtil.getTenantId();
		Long userId = AuthUtil.getUserId();
		Assert.hasText(tenant, "Missing tenant");
		Assert.isTrue(userId != null && userId > 0, "Missing operator");
		String role = AuthUtil.getUserRole();
		Assert.hasText(role, "Missing role");
		List<String> roles = Arrays.stream(role.split(",")).map(String::trim).toList();
		boolean unrestricted = (roles.contains(RoleConstant.ADMIN) || roles.contains(RoleConstant.ADMINISTRATOR))
			&& !roles.contains("client") && !roles.contains("ordinary");
		var scope = new CustomerInsightsMapper.Scope(tenant, unrestricted ? null : userId);
		return new CustomerInsights(today, mapper.overview(scope, today), mapper.distribution(scope, false),
			mapper.distribution(scope, true), mapper.trend(scope, start, end.plusDays(1)));
	}
}
