package org.springblade.system.parity.vo;

import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
public class ManagerApiKeyVO {
	private String id;
	private String name;
	private String type;
	private String status;
	private String remark;
	private String maskedKey;
	private String defaultAccountGroup;
	private List<String> tradeInstructions;
	private List<String> orderTypes;
	private Boolean allowCreateAccount;
	private String accountGroupScope;
	private boolean allowTradeRequest;
	private boolean restrictSpecificAccounts;
	private String allowedAccountIds;
	private String excludedAccountIds;
	private String symbolGroupScope;
	private Map<String, List<String>> actionPermissions;
	private List<String> ipWhitelist;
	private String webhookUrl;
	private String createdBy;
	private String createdById;
	private String createdAt;
	private String updatedAt;
}
