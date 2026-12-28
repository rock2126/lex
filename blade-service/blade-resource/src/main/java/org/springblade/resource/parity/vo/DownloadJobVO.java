package org.springblade.resource.parity.vo;

import lombok.Data;

@Data
public class DownloadJobVO {
	private String id;
	private String fileName;
	private String rowCount;
	private String moduleCode;
	private String moduleName;
	private String applicantId;
	private String applicantName;
	private String createdAt;
	private String completedAt;
	private String expiresAt;
	private String status;
	private String failureReason;
	private boolean deleted;
}
