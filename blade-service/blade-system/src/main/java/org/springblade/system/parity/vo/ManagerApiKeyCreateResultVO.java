package org.springblade.system.parity.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ManagerApiKeyCreateResultVO {
	private ManagerApiKeyVO record;
	private String apiKeySecret;
}
