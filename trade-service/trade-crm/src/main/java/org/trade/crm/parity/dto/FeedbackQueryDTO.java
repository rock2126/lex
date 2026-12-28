package org.trade.crm.parity.dto;

import lombok.Data;

import java.io.Serializable;

@Data
public class FeedbackQueryDTO implements Serializable {
	private Integer current = 1;
	private Integer size = 20;
	private String keyword;
	private String clientId;
	private String status;
	private String startTime;
	private String endTime;
}
