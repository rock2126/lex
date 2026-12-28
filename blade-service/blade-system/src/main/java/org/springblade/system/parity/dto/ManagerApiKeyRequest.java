package org.springblade.system.parity.dto;

import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
public class ManagerApiKeyRequest {
	private String id;
	private String name;
	private String type;
	private String status;
	private String remark;
	private String defaultAccountGroup;
	private List<String> tradeInstructions;
	private List<String> orderTypes;
	private Boolean allowCreateAccount;
	private String accountGroupScope;
	private Boolean allowTradeRequest;
	private Boolean restrictSpecificAccounts;
	private String allowedAccountIds;
	private String excludedAccountIds;
	private String symbolGroupScope;
	private Map<String, List<String>> actionPermissions;
	private List<String> ipWhitelist;
	private String webhookUrl;
}
