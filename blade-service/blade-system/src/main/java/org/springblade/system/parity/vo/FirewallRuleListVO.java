package org.springblade.system.parity.vo;

import lombok.Data;

import java.util.List;

@Data
public class FirewallRuleListVO {
	private List<FirewallRuleVO> records;
	private long total;
	private String currentIp;
	private String blockMessage;
	private int pendingChangeCount;
	private String lastAppliedAt;
}
