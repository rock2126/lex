package org.trade.payment.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Positive;
import lombok.Data;
import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Data
public class FundingQuery {
	public enum Period { DAY, WEEK, MONTH, QUARTER, YEAR }

	@NotNull @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
	private LocalDate start;
	@NotNull @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
	private LocalDate end;
	@NotNull
	private Period period = Period.DAY;
	@Size(max = 64)
	private String keyword;
	@Pattern(regexp = "[A-Za-z0-9._-]{1,16}")
	private String currency;
	@Size(max = 100)
	private List<@NotNull @Positive Long> groups;
	@Pattern(regexp = "[0-9]{1,4}")
	private String type;

	@AssertTrue
	public boolean isRangeValid() {
		if (start == null || end == null || period == null || start.isAfter(end)
			|| start.getYear() < 1970 || end.getYear() > 9998) return false;
		long days = ChronoUnit.DAYS.between(start, end);
		return days < switch (period) {
			case DAY -> 366;
			case WEEK -> 366 * 7;
			case MONTH, QUARTER, YEAR -> 366 * 30;
		};
	}

	public LocalDate getBefore() {
		return end.plusDays(1);
	}
}
