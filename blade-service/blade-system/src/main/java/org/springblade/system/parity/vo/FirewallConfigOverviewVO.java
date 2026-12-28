package org.springblade.system.parity.vo;

import lombok.Data;

@Data
public class FirewallConfigOverviewVO {
	private String currentIp;
	private String blockMessage;
	private int pendingChangeCount;
	private String lastAppliedAt;
}
