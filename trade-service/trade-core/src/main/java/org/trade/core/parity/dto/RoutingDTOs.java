package org.trade.core.parity.dto;

import lombok.Data;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public final class RoutingDTOs {

	private RoutingDTOs() {
	}

	@Data
	public static class RoutingConditionItem implements Serializable {
		private String id;
		private String group;
		private String field;
		private String operator;
		private String value;
		private String valueMax;
	}

	@Data
	public static class RoutingPreprocessingConfig implements Serializable {
		private Boolean enabled = Boolean.FALSE;
		private String fillMode = "MARKET";
		private Integer instantMaxTimeDeviationSec = 0;
		private String instantMaxPositiveSlippagePoints;
		private String instantMaxNegativeSlippagePoints;
		private Boolean autoConfirm = Boolean.FALSE;
		private Boolean checkStopLevel = Boolean.FALSE;
		private Boolean rejectOnPriceGap = Boolean.FALSE;
	}

	@Data
	public static class RoutingRule implements Serializable {
		private String id;
		private String name;
		private Boolean enabled;
		private Integer priority;
		private List<RoutingConditionItem> conditions = new ArrayList<>();
		private String actionType;
		private String targetGatewayId;
		private String targetGatewayName;
		private Integer dealerPriority;
		private Integer delayMs;
		private String priceMode;
		private RoutingPreprocessingConfig preprocessing = new RoutingPreprocessingConfig();
		private String remark;
		private String updatedAt;
	}

	@Data
	public static class StatusToggleRequest implements Serializable {
		private String id;
		private Boolean enabled;
	}

	@Data
	public static class RoutingLogQuery implements Serializable {
		private Integer current = 1;
		private Integer size = 20;
		private String ruleId;
		private String symbol;
		private String accountId;
		private String status;
		private String startTime;
		private String endTime;
	}

	@Data
	public static class RoutingLogItem implements Serializable {
		private String id;
		private String ruleId;
		private String ruleName;
		private String orderId;
		private String accountId;
		private String symbol;
		private String orderType;
		private String volume;
		private String matchedAction;
		private String targetGatewayName;
		private Integer dealerPriority;
		private Integer delayMs;
		private String status;
		private String reason;
		private String createdAt;
	}
}
