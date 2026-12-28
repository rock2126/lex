package org.trade.crm.mapper;

import org.apache.ibatis.annotations.Param;
import org.trade.crm.vo.CustomerInsights;

import java.time.LocalDate;
import java.util.List;

public interface CustomerInsightsMapper {
	record Scope(String tenant, Long operator) {}

	CustomerInsights.Overview overview(@Param("scope") Scope scope, @Param("today") LocalDate today);
	List<CustomerInsights.Bucket> distribution(@Param("scope") Scope scope, @Param("language") boolean language);
	List<CustomerInsights.Trend> trend(@Param("scope") Scope scope, @Param("start") LocalDate start,
		@Param("until") LocalDate until);
}
