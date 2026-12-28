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
@TableName("trade_lp_gateway_position")
public class LpGatewayPositionEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String gatewayCode;
	private String gatewayName;
	private String symbol;
	private String side;
	private String orderType;
	private String status;
	private BigDecimal lots;
	private BigDecimal price;
	private Integer digits;
	private String calcMode;
	private BigDecimal contractSize;
	private BigDecimal tickPrice;
	private BigDecimal tickSize;
	private BigDecimal usdRate;
	private LocalDateTime tradeTime;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
