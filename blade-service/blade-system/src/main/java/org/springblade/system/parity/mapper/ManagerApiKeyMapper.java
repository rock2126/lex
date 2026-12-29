package org.springblade.system.parity.mapper;

import com.baomidou.mybatisplus.annotation.InterceptorIgnore;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.springblade.system.parity.entity.ManagerApiKeyEntity;

import java.util.List;

public interface ManagerApiKeyMapper extends BaseMapper<ManagerApiKeyEntity> {
	int activeQuoteGroups(
		@Param("simulate") Integer simulate,
		@Param("relative") String relative,
		@Param("leaf") String leaf,
		@Param("path") String path
	);

	int disableBrokers(@Param("tenant") String tenant, @Param("keyId") String keyId,
		@Param("operator") Long operator, @Param("tradingOnly") boolean tradingOnly);

	@InterceptorIgnore(tenantLine = "true")
	ManagerApiKeyEntity selectBySecretHash(@Param("secretHash") String secretHash);

	@InterceptorIgnore(tenantLine = "true")
	List<ManagerApiKeyEntity> selectAllActiveForCache();
}
