package org.springblade.system.parity.vo;

import lombok.Data;

@Data
public class FirewallRuleVO {
	private String id;
	private String action;
	private String scope;
	private String ipExpression;
	private String remark;
	private String status;
	private boolean enabled;
	private boolean deleted;
	private String createdBy;
	private String createdAt;
	private String updatedBy;
	private String updatedAt;
}
