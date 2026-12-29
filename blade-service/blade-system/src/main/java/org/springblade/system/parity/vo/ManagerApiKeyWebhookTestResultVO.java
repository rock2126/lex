package org.springblade.system.parity.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ManagerApiKeyWebhookTestResultVO {
	private boolean success;
	private Integer httpStatus;
	private long latencyMs;
	private String event;
	private String message;
}
