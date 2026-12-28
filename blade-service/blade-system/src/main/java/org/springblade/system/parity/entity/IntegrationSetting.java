package org.springblade.system.parity.entity;

import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.util.Date;

@Data
@TableName("blade_integration_setting")
public class IntegrationSetting {
	private Long id;
	private String tenantId;
	private String kind;
	private String name;
	private String payload;
	private Integer revision;
	private String publishedPayload;
	private Integer publishedRevision;
	private Date publishedAt;
	private Long createUser;
	private Date createTime;
	private Long updateUser;
	private Date updateTime;
	@TableLogic
	private Integer isDeleted;
}
