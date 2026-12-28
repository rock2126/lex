package org.trade.payment.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.mp.support.Condition;
import org.springblade.core.mp.support.Query;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.ResultCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.trade.payment.dto.FundingQuery;
import org.trade.payment.mapper.FundingMapper;
import org.trade.payment.mapper.FundingMapper.Scope;
import org.trade.payment.vo.FundingReport;

import java.util.Arrays;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class FundingService {
	private final FundingMapper mapper;

	static Scope scope(BladeUser user) {
		if (user == null || user.getUserId() == null || user.getUserId() <= 0
			|| user.getTenantId() == null || user.getTenantId().isBlank()
			|| user.getRoleName() == null || user.getRoleName().isBlank()) {
			throw new ServiceException(ResultCode.UN_AUTHORIZED);
		}
		var roles = Arrays.stream(user.getRoleName().split(",")).map(String::trim).toList();
		if (roles.contains("client")) throw new ServiceException(ResultCode.UN_AUTHORIZED);
		return new Scope(user.getUserId(), user.getTenantId(), !roles.contains("ordinary") && (roles.contains("administrator") || roles.contains("admin")));
	}

	public List<FundingReport.Group> groups() {
		return mapper.groups(scope(AuthUtil.getUser()));
	}

	public FundingReport report(FundingQuery query) {
		var scope = scope(AuthUtil.getUser());
		return new FundingReport(mapper.totals(scope, query), mapper.trend(scope, query), mapper.distribution(scope, query));
	}

	public IPage<FundingReport.Entry> entries(FundingQuery query, int current, int size) {
		IPage<FundingReport.Entry> page = Condition.getPage(new Query().setCurrent(current).setSize(size));
		return page.setRecords(mapper.entries(page, scope(AuthUtil.getUser()), query));
	}
}
