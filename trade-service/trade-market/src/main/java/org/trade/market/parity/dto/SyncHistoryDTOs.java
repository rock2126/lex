package org.trade.market.parity.dto;

import lombok.Data;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public final class SyncHistoryDTOs {

	private SyncHistoryDTOs() {
	}

	@Data
	public static class QuoteSyncSymbolRow implements Serializable {
		private String sourcePattern;
		private String targetTransform;
	}

	public record QuoteSyncRoute(String sourceCode, String sourceSymbol, String symbol, String fromTime) {}

	@Data
	public static class QuoteSyncTaskConfig implements Serializable {
		private String sourceCode;
		private String dataType;
		private String mode; // REPLACE | MERGE
		private String fromTime;
		private String toTime;
		private Boolean onlyQuoteSession;
		private List<QuoteSyncSymbolRow> symbols = new ArrayList<>();
	}

	@Data
	public static class QuoteSyncHistoryItem implements Serializable {
		private String id;
		private String configId;
		private String startTime;
		private String endTime;
		private String status;
		private String server;
		private String account;
		private String dataType;
		private String mode;
		private String fromTime;
		private String toTime;
		private Boolean onlyQuoteSession;
		private String symbolSummary;
		private List<QuoteSyncSymbolRow> symbols = new ArrayList<>();
		private Integer totalSymbols;
		private Integer successSymbols;
		private Integer failedSymbols;
		private Integer progressPercent;
		private String operator;
		private String errorSummary;
	}

	@Data
	public static class QuoteSyncLogEntry implements Serializable {
		private String id;
		private String taskId;
		private String timestamp;
		private String level;
		private String tag;
		private String message;
		private Boolean isAnomaly;
	}

	@Data
	public static class QuoteSyncHistoryParams implements Serializable {
		private String taskId;
		private String status;
		private String dataType;
		private Integer current = 1;
		private Integer size = 20;
	}
}
