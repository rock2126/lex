package org.trade.crm.parity.dto;

import lombok.Data;

import java.io.Serializable;

@Data
public class FeedbackVO implements Serializable {
	private String id;
	private String clientId;
	private String clientName;
	private String content;
	private String contact;
	private String status;
	private String replyContent;
	private String replyBy;
	private String replyTime;
	private String createTime;
}
