package org.springblade.system.parity.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class FirewallApplyResultVO {
	private int appliedCount;
	private String appliedAt;
}
