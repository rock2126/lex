package org.trade.market.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
@TableName("trade_lp_gateway_symbol_task")
public class LpGatewaySymbolTaskEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String gatewayId;
	private String gatewayName;
	private String status;
	private Integer progressPercent;
	private Integer totalCount;
	private Integer importedNewCount;
	private Integer updatedCount;
	private Integer failedCount;
	private String message;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
