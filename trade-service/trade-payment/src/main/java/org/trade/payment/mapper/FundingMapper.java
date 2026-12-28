package org.trade.payment.mapper;

import com.baomidou.mybatisplus.core.metadata.IPage;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.trade.payment.dto.FundingQuery;
import org.trade.payment.vo.FundingReport.*;

import java.util.List;

@Mapper
public interface FundingMapper {
	record Scope(Long operatorId, String tenantId, boolean admin) {}

	List<Group> groups(@Param("scope") Scope scope);
	List<Totals> totals(@Param("scope") Scope scope, @Param("q") FundingQuery query);
	List<Trend> trend(@Param("scope") Scope scope, @Param("q") FundingQuery query);
	List<Distribution> distribution(@Param("scope") Scope scope, @Param("q") FundingQuery query);
	List<Entry> entries(IPage<Entry> page, @Param("scope") Scope scope, @Param("q") FundingQuery query);
}
