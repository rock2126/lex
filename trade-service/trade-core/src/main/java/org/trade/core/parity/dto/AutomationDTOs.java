package org.trade.core.parity.dto;

import lombok.Data;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public final class AutomationDTOs {

	private AutomationDTOs() {
	}

	@Data
	public static class ConditionNode implements Serializable {
		private String id;
		/** GROUP | LEAF */
		private String kind;
		/** AND | OR (for GROUP) */
		private String combinator;
		private List<ConditionNode> children = new ArrayList<>();
		/** For LEAF */
		private String field;
		private String operator;
		private String value;
	}

	@Data
	public static class WebhookHeader implements Serializable {
		private String key;
		private String value;
	}

	@Data
	public static class AutomationAction implements Serializable {
		private String id;
		/** CONFIG | BALANCE | POSITION | WEBHOOK */
		private String type;
		// CONFIG
		private String targetField;
		private String targetValue;
		// BALANCE / POSITION
		private String operation;
		private String amount;
		private String currency;
		private String comment;
		private String symbolWildcard;
		// WEBHOOK
		private String method;
		private String url;
		private Integer timeoutMs;
		private Integer retryCount;
		private List<WebhookHeader> headers = new ArrayList<>();
		private String payloadTemplate;
	}

	@Data
	public static class AutomationRule implements Serializable {
		private String id;
		private String name;
		private Boolean enabled;
		private String phase;
		private String triggerEvent;
		private String accountGroupWildcard;
		private ConditionNode conditionTree;
		private List<AutomationAction> actions = new ArrayList<>();
		private Integer cooldownSec;
		private Integer maxExecutionsPerAccount;
		private String remark;
		private String updatedAt;
	}

	@Data
	public static class WebhookTestRequest implements Serializable {
		private String method;
		private String url;
		private Integer timeoutMs;
		private Integer retryCount;
		private List<WebhookHeader> headers = new ArrayList<>();
		private String payloadTemplate;
	}

	@Data
	public static class WebhookTestResult implements Serializable {
		private Integer statusCode;
		private Long latencyMs;
		private String responsePreview;
	}

	@Data
	public static class AutomationLogQuery implements Serializable {
		private Integer current = 1;
		private Integer size = 20;
		private String ruleId;
		private String accountId;
		private String triggerEvent;
		private String status;
		private String startTime;
		private String endTime;
	}

	@Data
	public static class AutomationExecutionLog implements Serializable {
		private String id;
		private String ruleId;
		private String ruleName;
		private String triggerEvent;
		private String accountId;
		private String accountGroup;
		private Boolean matched;
		private String actionSummary;
		private String status;
		private String errorMessage;
		private Integer durationMs;
		private String executedAt;
	}
}
