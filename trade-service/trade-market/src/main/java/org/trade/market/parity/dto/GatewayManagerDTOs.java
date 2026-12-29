package org.trade.market.parity.dto;

import lombok.Data;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public final class GatewayManagerDTOs {

	private GatewayManagerDTOs() {
	}

	@Data
	public static class GatewayFixCustomParam implements Serializable {
		private String key;
		private String value;
	}

	@Data
	public static class GatewayFixParams implements Serializable {
		private String host;
		private Integer port;
		private String senderCompId;
		private String targetCompId;
		private String username;
		private String password;
		private Integer heartbeatIntervalSec = 30;
		private Boolean resetOnLogon = Boolean.FALSE;
		private Boolean sslEnabled = Boolean.TRUE;
		private String quoteHost;
		private Integer quotePort;
		private String quoteSenderCompId;
		private String quoteTargetCompId;
		private String authAccount;
		private List<GatewayFixCustomParam> customParams = new ArrayList<>();
	}

	@Data
	public static class GatewaySymbolMapping implements Serializable {
		private String id;
		private String sourceSymbol;
		private String sourceSuffix;
		private String targetSymbol;
		private String targetSuffix;
		private String volumeMultiplier = "1";
		private String priceMultiplier = "1";
		private Boolean enabled = Boolean.TRUE;
	}

	@Data
	public static class GatewayReconnectConfig implements Serializable {
		private Boolean autoReconnect = Boolean.TRUE;
		private Integer reconnectIntervalSec = 5;
		private Integer maxRetries = 10;
		private Integer requestTimeoutMs = 5000;
		private Boolean backfillMissedTradesOnReconnect = Boolean.TRUE;
		private List<String> orderTypes = new ArrayList<>();
	}

	@Data
	public static class GatewayAutoSyncConfig implements Serializable {
		private Boolean syncHistoryTicks = Boolean.FALSE;
		private Boolean syncHistoryKline = Boolean.FALSE;
		private Boolean syncSymbolInfo = Boolean.FALSE;
		private String conflictStrategy = "MERGE";
		private String autoSyncSymbolsWildcard = "*";
	}

	@Data
	public static class UpdateSymbolInfoConfig implements Serializable {
		private String gatewayId;
		private Boolean enabled = Boolean.FALSE;
		private String frequency = "DAILY";
		private String timeOfDay = "00:00";
		private Integer dayOfWeek;
		private Integer dayOfMonth;
		private Integer monthOfYear;
		private Integer intervalValue;
		private String intervalUnit;
		private Boolean autoImportNewSymbols = Boolean.FALSE;
		private String targetInitCategory;
		private Boolean syncContractSpecs = Boolean.TRUE;
		private Boolean syncTradingHours = Boolean.TRUE;
		private Boolean syncMargin = Boolean.TRUE;
		private Boolean syncSwap = Boolean.TRUE;
	}

	@Data
	public static class GatewayRecord implements Serializable {
		private String id;
		private String name;
		private String code;
		private String gatewayType;
		private String providerType;
		private Boolean enabled;
		private Integer priority;
		private String connectionStatus;
		private Boolean tradeContextBusy;
		private Integer reconnectLatencyMs;
		private Integer quoteLatencyMs;
		private String lastConnectedAt;
		private String lastDisconnectedAt;
		private List<String> orderTypes = new ArrayList<>();
		private String accountGroupWildcard;
		private String symbolWildcard;
		private GatewayFixParams fixParams = new GatewayFixParams();
		private List<GatewaySymbolMapping> symbolMappings = new ArrayList<>();
		private GatewayReconnectConfig reconnectConfig = new GatewayReconnectConfig();
		private GatewayAutoSyncConfig autoSyncConfig = new GatewayAutoSyncConfig();
		private UpdateSymbolInfoConfig updateSymbolInfoConfig;
		private String remark;
		private String updatedAt;
	}

	public record GatewayReconnectResult(boolean connected, int reconnectLatencyMs) {}

	@Data
	public static class GatewaySymbolBrowseItem implements Serializable {
		private String sourceSymbol;
		private String mappedSymbol;
		private String category;
		private String diffStatus;
		private Integer digits;
		private String contractSize;
		private String marginCurrency;
		private String profitCurrency;
		private String minLot;
		private String maxLot;
		private String lotStep;
		private String tradingHoursSummary;
	}

	@Data
	public static class GatewaySymbolSyncRequest implements Serializable {
		private String gatewayId;
		private List<String> symbols = new ArrayList<>();
		private String templateSymbol;
		private Boolean onlyImportNew;
		private Boolean syncHistoryTicks;
		private Boolean syncHistoryKline;
		private Boolean syncSymbolInfo;
		private String conflictStrategy;
	}

	@Data
	public static class GatewaySymbolImportTask implements Serializable {
		private String taskId;
		private String gatewayId;
		private String gatewayName;
		private String status;
		private Integer progressPercent;
		private Integer totalCount;
		private Integer importedNewCount;
		private Integer updatedCount;
		private Integer failedCount;
		private String message;
	}

	@Data
	public static class GatewayPositionOrderRecord implements Serializable {
		private String id;
		private String gatewayCode;
		private String gatewayName;
		private String symbol;
		private String side;
		private String orderType;
		private String status;
		private String lots;
		private String price;
		private Integer digits;
		private String calcMode;
		private String contractSize;
		private String tickPrice;
		private String tickSize;
		private String usdRate;
		private String tradeTime;
	}

	@Data
	public static class GatewayHistoryRecord implements Serializable {
		private String id;
		private String gatewayId;
		private String gatewayName;
		private String requestTime;
		private String accountId;
		private String orderId;
		private String status;
		private String symbol;
		private String execType;
		private String orderType;
		private String volume;
		private String customerPrice;
		private String brokerPrice;
		private String fillMode;
		private String executionPolicy;
		private String expireTime;
		private String tradeReason;
		private String comment;
		private String brokerOrderId;
		private String brokerDealId;
		private String filledVolume;
		private String canceledVolume;
		private String avgFillPrice;
		private String executionTime;
		private String cancelTime;
		private Integer latencyMs;
	}

	@Data
	public static class GatewayAlertRuleConfig implements Serializable {
		private Boolean monitorTimeout;
		private Boolean monitorRejectRate;
		private String windowType;
		private Integer windowSize;
		private String minSuccessRatePercent;
	}

	public record GatewayAlertCounts(String symbol, long totalRequests, long rejectedCount, long timeoutCount) {}

	public record GatewayAlertMetric(String symbol, long totalRequests, long rejectedCount, String successRatePercent) {}

	public record GatewayAlerts(GatewayAlertRuleConfig config, long timeoutCount, List<GatewayAlertMetric> breachedSymbols) {}

	@Data
	public static class GatewayLogItem implements Serializable {
		private String id;
		private String gatewayId;
		private String gatewayName;
		private String level;
		private String eventType;
		private String message;
		private Integer latencyMs;
		private String createdAt;
	}

	@Data
	public static class StatusToggleRequest implements Serializable {
		private String id;
		private Boolean enabled;
	}

	@Data
	public static class IdsRequest implements Serializable {
		private List<String> ids;
	}

	@Data
	public static class StopSyncRequest implements Serializable {
		private String gatewayId;
		private String taskId;
	}

	@Data
	public static class GatewayHistoryQuery implements Serializable {
		private Integer current = 1;
		private Integer size = 20;
		private String gatewayId;
		private String symbol;
		private String orderType;
		private String status;
		private String startTime;
		private String endTime;
	}

	@Data
	public static class GatewayLogQuery implements Serializable {
		private Integer current = 1;
		private Integer size = 20;
		private String gatewayId;
		private String level;
		private String keyword;
	}
}
