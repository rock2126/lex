package org.trade.market.parity.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.trade.market.entity.SymbolKlineEntity;
import org.trade.market.parity.entity.PriceStatsEntity;

import java.util.List;

public interface PriceStatsMapper extends BaseMapper<PriceStatsEntity> {

	record Instrument(String symbol, Integer digits, String symbolGroup, String assetClass, String zone) {}

	List<Instrument> instruments(@Param("symbols") List<String> symbols, @Param("after") String after);

	List<SymbolKlineEntity> dailyBars(@Param("symbols") List<String> symbols, @Param("now") long now);

}
