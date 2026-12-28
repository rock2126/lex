package org.trade.crm.parity.dto;

import lombok.Data;

import java.io.Serializable;

@Data
public class FeedbackStatusDTO implements Serializable {
	private String id;
	private String status;
}
