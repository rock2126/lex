package org.trade.core.parity.dto;

import lombok.Data;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public final class LeverageRuleDTOs {

	private LeverageRuleDTOs() {
	}

	@Data
	public static class LeverageTier implements Serializable {
		private String id;
		private String to;
		private String initialMarginRate;
		private String maintenanceMarginRate;
	}

	@Data
	public static class ActiveTimeWindow implements Serializable {
		private String start;
		private String end;
	}

	@Data
	public static class LeverageActiveSchedule implements Serializable {
		private String id;
		private Boolean enabled;
		private String dateFrom;
		private String dateTo;
		private List<Integer> weekdays = new ArrayList<>();
		private List<Integer> months = new ArrayList<>();
		private List<Integer> dates = new ArrayList<>();
		private List<ActiveTimeWindow> timeWindows = new ArrayList<>();
	}

	@Data
	public static class LeverageSymbolRule implements Serializable {
		private String id;
		private String name;
		private String description;
		private String symbolExpression;
		private String scope;
		private String currency;
		private List<LeverageTier> tiers = new ArrayList<>();
		private List<LeverageActiveSchedule> schedules = new ArrayList<>();
	}

	@Data
	public static class LeverageRuleSet implements Serializable {
		private String id;
		private String name;
		private String description;
		private String assignedGroups;
		private List<LeverageSymbolRule> rules = new ArrayList<>();
		private Integer sortOrder;
		private String updatedAt;
		private String updatedBy;
	}

	@Data
	public static class AssignGroupsRequest implements Serializable {
		private String id;
		private String assignedGroups;
	}

	@Data
	public static class RemoveGroupsRequest implements Serializable {
		private String id;
		private List<String> groupPaths;
	}

	@Data
	public static class IdsRequest implements Serializable {
		private List<String> ids;
	}
}
