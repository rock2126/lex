package org.springblade.system.parity.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.springblade.system.parity.entity.ManagerApiKeyEntity;

public interface ManagerApiKeyMapper extends BaseMapper<ManagerApiKeyEntity> {
	int activeQuoteGroups(@Param("demo") boolean demo, @Param("relative") String relative, @Param("path") String path);

	int disableBrokers(@Param("tenant") String tenant, @Param("keyId") String keyId,
		@Param("operator") Long operator, @Param("tradingOnly") boolean tradingOnly);
}
