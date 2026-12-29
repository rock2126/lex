package org.trade.crm.dto;

import lombok.Data;

import java.util.Date;

@Data
public class UserGoogleAuthRecord {

	private Long id;

	private String tenantId;

	private Long userId;

	private String label;

	private String secretKey;

	private Long createUser;

	private Date createTime;

	private Date lastUsedTime;

	private Integer isDeleted;
}
