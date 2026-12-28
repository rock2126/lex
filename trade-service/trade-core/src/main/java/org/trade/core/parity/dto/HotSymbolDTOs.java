package org.trade.core.parity.dto;

import lombok.Data;

import java.io.Serializable;
import java.util.List;

public final class HotSymbolDTOs {

	private HotSymbolDTOs() {
	}

	@Data
	public static class HotSymbolItem implements Serializable {
		private String id;
		private String symbol;
		private String alias;
		private String symbolGroupName;
		private Integer sortOrder;
		private String createdAt;
	}

	@Data
	public static class AddHotSymbolParams implements Serializable {
		private String symbol;
		private String alias;
		private String symbolGroupName;
	}

	@Data
	public static class SortHotSymbolsParams implements Serializable {
		private List<String> ids;
	}

	@Data
	public static class GuestQuoteConfig implements Serializable {
		private String accountGroupPath;
		private String accountGroupId;
		private String updatedAt;
		private String updatedBy;
	}

	@Data
	public static class SaveGuestConfigParams implements Serializable {
		private String accountGroupPath;
		private String accountGroupId;
	}
}
