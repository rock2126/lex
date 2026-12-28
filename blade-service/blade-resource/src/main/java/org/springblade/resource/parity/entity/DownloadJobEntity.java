package org.springblade.resource.parity.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.EqualsAndHashCode;
import org.springblade.core.tenant.mp.TenantEntity;

import java.io.Serial;
import java.util.Date;

@Data
@TableName("blade_download_job")
@EqualsAndHashCode(callSuper = true)
public class DownloadJobEntity extends TenantEntity {

	@Serial
	private static final long serialVersionUID = 1L;

	private String fileName;

	private Integer rowCount;

	private String moduleCode;

	private String moduleName;

	private String moduleEnglishName;

	private Long applicantId;

	private String applicantName;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String filtersJson;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String visibleColumnsJson;

	private String jobStatus;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String failureReason;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private Date completedAt;

	private Date expiresAt;
}
