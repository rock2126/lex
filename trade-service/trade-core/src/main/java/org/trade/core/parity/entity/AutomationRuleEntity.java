package org.trade.core.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
@TableName("trade_automation_rule")
public class AutomationRuleEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String name;
	private Integer enabled;
	private String phase;
	private String triggerEvent;
	private String accountGroupWildcard;
	private String conditionTreeJson;
	private String actionsJson;
	private Integer cooldownSec;
	private Integer maxExecutionsPerAccount;
	private String remark;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
