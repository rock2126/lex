package org.trade.core.parity.dto;

import lombok.Data;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class HoldingFeeDTOs {

	private HoldingFeeDTOs() {
	}

	@Data
	public static class HoldingFeeSymbolItem implements Serializable {
		private String symbol;
		private String buyFee;
		private String sellFee;
	}

	@Data
	public static class HoldingFeeRule implements Serializable {
		private String id;
		private String name;
		private String status;
		private String accountGroupExpression;
		private String includeAccounts;
		private String excludeAccounts;
		private String chargeMode;
		private Integer exemptionDays;
		private Integer chargeFrequencyDays;
		private Boolean cumulative;
		private Map<String, String> weekdayCoefficients = new LinkedHashMap<>();
		private String chargeTime;
		private String serverTimeZone;
		private Boolean skipBalanceCheck;
		private String remark;
		private List<HoldingFeeSymbolItem> symbols = new ArrayList<>();
		private Integer sortOrder;
		private String createdAt;
		private String updatedAt;
		private String createdBy;
	}

	@Data
	public static class ToggleStatusRequest implements Serializable {
		private String id;
		private String status;
	}

	@Data
	public static class HoldingFeeChargeEntry implements Serializable {
		private String chargeId;
		private String orderId;
		private String chargeDate;
		private String amount;
		private String currency;
		private String remark;
	}

	@Data
	public static class HoldingFeeRefundPreview implements Serializable {
		private String orderId;
		private String totalCharged;
		private String refundAmount;
		private String balanceOrderType = "Balance:Charge";
		private String refundRemark;
		private Integer chargeCount;
		private String currency;
	}

	@Data
	public static class CsvImportRequest implements Serializable {
		private String ruleId;
		private String csvContent;
	}

	@Data
	public static class FeeCalcRequest implements Serializable {
		private String feeRate;
		private String lots;
		private String weekdayCoefficient;
		private Integer scale;
	}
}
