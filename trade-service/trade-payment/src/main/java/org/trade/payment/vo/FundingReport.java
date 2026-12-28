package org.trade.payment.vo;

import com.fasterxml.jackson.annotation.JsonFormat;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record FundingReport(List<Totals> totals, List<Trend> trend, List<Distribution> distribution) {
	@Data
	public static class Trend {
		private String currency;
		private String direction;
		@JsonFormat(pattern = "yyyy-MM-dd")
		private LocalDate firstDate;
		@JsonFormat(shape = JsonFormat.Shape.STRING)
		private BigDecimal amount;
		private long orders;
		private long customers;
	}

	@Data
	public static class Totals {
		private String currency;
		private String direction;
		@JsonFormat(shape = JsonFormat.Shape.STRING)
		private BigDecimal lifetime;
		@JsonFormat(shape = JsonFormat.Shape.STRING)
		private BigDecimal today;
		@JsonFormat(shape = JsonFormat.Shape.STRING)
		private BigDecimal amount;
		private long orders;
		private long customers;
	}

	@Data
	public static class Distribution {
		private String currency;
		private String direction;
		private String groupId;
		private String groupName;
		private int band;
		private long accounts;
		@JsonFormat(shape = JsonFormat.Shape.STRING)
		private BigDecimal amount;
	}

	@Data
	public static class Group {
		private String id;
		private String name;
	}

	@Data
	public static class Entry {
		private String id;
		private String accountId;
		private String clientId;
		private String groupName;
		private String currency;
		private String orderNo;
		private String type;
		private String actor;
		@JsonFormat(shape = JsonFormat.Shape.STRING)
		private BigDecimal amount;
		@JsonFormat(shape = JsonFormat.Shape.STRING)
		private BigDecimal balance;
		@JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
		private LocalDateTime created;
	}
}
