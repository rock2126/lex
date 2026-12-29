package org.trade.market.parity.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.trade.market.parity.entity.LpGatewayEntity;

import java.util.List;

public interface LpGatewayMapper extends BaseMapper<LpGatewayEntity> {

	record Template(Long confId, Long groupId, Integer digits, String classify) {}
	record Draft(long id, long confId, String source, String target) {}

	Template lockTemplate(@Param("symbol") String symbol);

	List<String> existingSymbols(@Param("symbols") List<String> symbols);

	int insertDrafts(@Param("drafts") List<Draft> drafts, @Param("sourceCode") String sourceCode,
	                 @Param("template") Template template);

	int copyConfigs(@Param("drafts") List<Draft> drafts, @Param("confId") long confId);
}
