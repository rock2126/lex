package org.springblade.system.parity.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.EqualsAndHashCode;
import org.springblade.core.tenant.mp.TenantEntity;

import java.io.Serial;

@Data
@TableName("blade_brand_setting")
@EqualsAndHashCode(callSuper = true)
public class BrandSettingEntity extends TenantEntity {

	@Serial
	private static final long serialVersionUID = 1L;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String logoLightUrl;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String logoDarkUrl;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String loginLogoUrl;

	private String systemTitle;

	private String lightThemeJson;

	private String darkThemeJson;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String imBrandCode;

	private Boolean imAiEnabled;

	private String updatedByName;
}
