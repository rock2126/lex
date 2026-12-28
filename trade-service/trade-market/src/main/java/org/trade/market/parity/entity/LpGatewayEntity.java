package org.trade.market.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
@TableName("trade_lp_gateway")
public class LpGatewayEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String name;
	private String code;
	private String gatewayType;
	private String providerType;
	private Integer enabled;
	private Integer priority;
	private String connectionStatus;
	private Integer tradeContextBusy;
	private Integer reconnectLatencyMs;
	private Integer quoteLatencyMs;
	private LocalDateTime lastConnectedAt;
	private LocalDateTime lastDisconnectedAt;
	private String orderTypesJson;
	private String accountGroupWildcard;
	private String symbolWildcard;
	private String fixParamsJson;
	private String symbolMappingsJson;
	private String reconnectConfigJson;
	private String autoSyncConfigJson;
	private String updateSymbolInfoJson;
	private String remark;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
