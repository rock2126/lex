package org.trade.core.parity.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.trade.core.parity.entity.LeverageRuleSetEntity;

import java.util.List;

public interface LeverageRuleSetMapper extends BaseMapper<LeverageRuleSetEntity> {
	record Assignment(String tenantId, String groupPath, Integer decimals, String assignedGroups, String rulesJson) {}

	List<Assignment> forAccount(@Param("accountId") Long accountId);
}
