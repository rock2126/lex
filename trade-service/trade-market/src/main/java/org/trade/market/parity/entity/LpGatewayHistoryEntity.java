package org.trade.market.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("trade_lp_gateway_history")
public class LpGatewayHistoryEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String gatewayId;
	private String gatewayName;
	private LocalDateTime requestTime;
	private String accountId;
	private String orderId;
	private String status;
	private String symbol;
	private String execType;
	private String orderType;
	private BigDecimal volume;
	private BigDecimal customerPrice;
	private BigDecimal brokerPrice;
	private String fillMode;
	private String executionPolicy;
	private LocalDateTime expireTime;
	private String tradeReason;
	private String comment;
	private String brokerOrderId;
	private String brokerDealId;
	private BigDecimal filledVolume;
	private BigDecimal canceledVolume;
	private BigDecimal avgFillPrice;
	private LocalDateTime executionTime;
	private LocalDateTime cancelTime;
	private Integer latencyMs;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
