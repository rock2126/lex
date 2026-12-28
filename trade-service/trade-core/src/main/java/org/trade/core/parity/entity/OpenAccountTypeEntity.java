package org.trade.core.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
@TableName("trade_open_account_type")
public class OpenAccountTypeEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String environment;
	private Integer islamic;
	private String accountTypeNamesJson;
	private String groupIdsJson;
	private String groupCodesJson;
	private String defaultOpeningGroupsJson;
	private String leveragesJson;
	private String defaultLeverage;
	private String initialFundsJson;
	private String status;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
