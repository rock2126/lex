package org.springblade.system.parity.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.springblade.system.parity.entity.IntegrationSetting;

import java.util.Set;

public interface IntegrationSettingMapper extends BaseMapper<IntegrationSetting> {
	@Select("SELECT COUNT(*) FROM trade_account_group WHERE id = #{id} AND is_deleted = 0 AND status = '1'")
	int countActiveGroup(@Param("id") long id);

	int countActiveSymbols(@Param("symbols") Set<String> symbols);
}
