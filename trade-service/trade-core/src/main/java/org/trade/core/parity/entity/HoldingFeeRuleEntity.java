package org.trade.core.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
@TableName("trade_holding_fee_rule")
public class HoldingFeeRuleEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String name;
	private String status;
	private String accountGroupExpression;
	private String includeAccounts;
	private String excludeAccounts;
	private String chargeMode;
	private Integer exemptionDays;
	private Integer chargeFrequencyDays;
	private Integer cumulative;
	private String weekdayCoefficientsJson;
	private String chargeTime;
	private String serverTimeZone;
	private Integer skipBalanceCheck;
	private String remark;
	private String symbolsJson;
	private Integer sortOrder;
	private String createdBy;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
