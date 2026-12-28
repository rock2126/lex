package org.trade.core.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
@TableName("trade_automation_execution_log")
public class AutomationExecutionLogEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String ruleId;
	private String ruleName;
	private String triggerEvent;
	private String accountId;
	private String accountGroup;
	private Integer matched;
	private String actionSummary;
	private String status;
	private String errorMessage;
	private Integer durationMs;
	private LocalDateTime executedAt;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
