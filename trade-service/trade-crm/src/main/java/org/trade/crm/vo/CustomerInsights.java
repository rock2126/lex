package org.trade.crm.vo;

import lombok.Data;

import java.time.LocalDate;
import java.util.List;

public record CustomerInsights(LocalDate asOf, Overview overview, List<Bucket> countries,
                               List<Bucket> languages, List<Trend> trend) {
	@Data
	public static class Overview {
		private long total;
		private long verified;
		private long loginToday;
		private long loginWeek;
		private long loginMonth;
		private long loginHalfYear;
	}

	@Data
	public static class Bucket {
		private String label;
		private long customers;
	}

	@Data
	public static class Trend {
		private String day;
		private long registrations;
		private long openingCustomers;
		private long tradingCustomers;
	}
}
