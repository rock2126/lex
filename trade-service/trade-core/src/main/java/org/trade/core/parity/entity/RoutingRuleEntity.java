package org.trade.core.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
@TableName("trade_routing_rule")
public class RoutingRuleEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String name;
	private Integer enabled;
	private Integer priority;
	private String conditionsJson;
	private String actionType;
	private String targetGatewayId;
	private String targetGatewayName;
	private Integer dealerPriority;
	private Integer delayMs;
	private String priceMode;
	private String preprocessingJson;
	private String remark;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
