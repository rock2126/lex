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
@TableName("blade_prop_site_config")
@EqualsAndHashCode(callSuper = true)
public class PropSiteConfigEntity extends TenantEntity {

	@Serial
	private static final long serialVersionUID = 1L;

	private Integer version;

	private String publishStatus;

	private String draftJson;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String publishedJson;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private Date publishedAt;
}
