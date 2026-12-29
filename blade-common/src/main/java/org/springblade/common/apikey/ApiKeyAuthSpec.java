package org.springblade.common.apikey;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serial;
import java.io.Serializable;
import java.util.List;
import java.util.Map;

/**
 * Runtime authorization specification cached in Redis and returned by internal resolve endpoint.
 * Never carries plaintext secret or secretHash.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonIgnoreProperties(ignoreUnknown = true)
public class ApiKeyAuthSpec implements Serializable {

	@Serial
	private static final long serialVersionUID = 1L;

	private String keyId;
	private String tenantId;
	private String name;
	/** MANAGER or TRADING */
	private String keyType;
	/** ENABLED or DISABLED */
	private String status;
	private boolean allowTradeRequest;
	private boolean allowCreateAccount;
	private boolean restrictSpecificAccounts;
	private String accountGroupScope;
	private List<String> allowedAccountIds;
	private List<String> excludedAccountIds;
	private String symbolGroupScope;
	private String defaultAccountGroup;
	private Map<String, List<String>> actionPermissions;
	private List<String> tradeInstructions;
	private List<String> orderTypes;
	private List<String> ipWhitelist;
	private String webhookUrl;
	private String updatedAt;

	@JsonIgnore
	public boolean isEnabled() {
		return "ENABLED".equalsIgnoreCase(status);
	}

	@JsonIgnore
	public boolean isManager() {
		return "MANAGER".equalsIgnoreCase(keyType);
	}

	@JsonIgnore
	public boolean isTrading() {
		return "TRADING".equalsIgnoreCase(keyType);
	}
}
