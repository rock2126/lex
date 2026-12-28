package org.trade.core.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@TableName("trade_routing_log")
public class RoutingLogEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String ruleId;
	private String ruleName;
	private String orderId;
	private String accountId;
	private String symbol;
	private String orderType;
	private BigDecimal volume;
	private String matchedAction;
	private String targetGatewayName;
	private Integer dealerPriority;
	private Integer delayMs;
	private String status;
	private String reason;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
