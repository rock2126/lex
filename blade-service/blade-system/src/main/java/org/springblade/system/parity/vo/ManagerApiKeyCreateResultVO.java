package org.springblade.system.parity.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.ToString;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ManagerApiKeyCreateResultVO {
	private ManagerApiKeyVO record;
	@ToString.Exclude
	private String apiKeySecret;
}
