package org.trade.market.parity.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayAlertCounts;
import org.trade.market.parity.dto.GatewayManagerDTOs.GatewayHistoryQuery;
import org.trade.market.parity.entity.LpGatewayHistoryEntity;

import java.time.LocalDateTime;
import java.util.List;

public interface LpGatewayHistoryMapper extends BaseMapper<LpGatewayHistoryEntity> {
	List<GatewayAlertCounts> alertCounts(@Param("tenantId") String tenantId,
		@Param("query") GatewayHistoryQuery query, @Param("start") LocalDateTime start,
		@Param("end") LocalDateTime end, @Param("cutoff") LocalDateTime cutoff, @Param("size") int size);

}
