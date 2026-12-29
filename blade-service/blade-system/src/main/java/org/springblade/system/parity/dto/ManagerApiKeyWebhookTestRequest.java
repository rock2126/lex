package org.springblade.system.parity.dto;

import lombok.Data;

@Data
public class ManagerApiKeyWebhookTestRequest {
	private String id;
	private String webhookUrl;
}
