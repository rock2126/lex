package org.trade.market.parity.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("trade_price_stats")
public class PriceStatsEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String symbol;
	private String symbolGroup;
	private String assetClass;
	private Integer digits;
	private String adjustmentBasis;
	private BigDecimal todayOpen;
	private BigDecimal prevClose;
	private BigDecimal lastPrice;
	private BigDecimal todayHigh;
	private BigDecimal todayLow;
	private BigDecimal todayVolume;
	private Long todayTicks;
	private BigDecimal todayChange;
	private BigDecimal todayChangePct;
	private BigDecimal todayAmplitudePct;
	private BigDecimal prevSettlement;
	@TableField("high_52w")
	private BigDecimal high52w;
	@TableField("low_52w")
	private BigDecimal low52w;
	private BigDecimal allTimeHigh;
	private BigDecimal allTimeLow;
	@TableField("return_5d")
	private BigDecimal return5d;
	@TableField("return_1m")
	private BigDecimal return1m;
	@TableField("return_6m")
	private BigDecimal return6m;
	@TableField("return_1y")
	private BigDecimal return1y;
	@TableField("return_5y")
	private BigDecimal return5y;
	private BigDecimal returnSinceListing;
	private BigDecimal returnYtd;
	private BigDecimal maxDrawdownPct;
	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String maxDrawdownPeakDate;
	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String maxDrawdownTroughDate;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
