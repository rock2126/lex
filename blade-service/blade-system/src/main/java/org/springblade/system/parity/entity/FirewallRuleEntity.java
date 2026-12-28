package org.springblade.system.parity.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.EqualsAndHashCode;
import org.springblade.core.tenant.mp.TenantEntity;

import java.io.Serial;

@Data
@TableName("blade_firewall_rule")
@EqualsAndHashCode(callSuper = true)
public class FirewallRuleEntity extends TenantEntity {

	@Serial
	private static final long serialVersionUID = 1L;

	private String action;

	private String scope;

	private String ipExpression;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String remark;

	private Boolean enabled;

	private String ruleStatus;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String prevAction;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String prevScope;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String prevIpExpression;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String prevRemark;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private Boolean prevEnabled;

	private String createdByName;

	private String updatedByName;
}
