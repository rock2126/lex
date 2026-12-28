package org.springblade.system.parity.dto;

import lombok.Data;

@Data
public class FirewallRuleRequest {
	private String id;
	private String action;
	private String scope;
	private String ipExpression;
	private String remark;
	private Boolean enabled;
}
