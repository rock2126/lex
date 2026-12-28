package org.springblade.system.parity.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.EqualsAndHashCode;
import org.springblade.core.tenant.mp.TenantEntity;

import java.io.Serial;

@Data
@TableName("blade_manager_api_key")
@EqualsAndHashCode(callSuper = true)
public class ManagerApiKeyEntity extends TenantEntity {

	@Serial
	private static final long serialVersionUID = 1L;

	private String name;

	private String keyType;

	private String keyStatus;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String remark;

	/**
	 * SHA-256 hex digest of the API secret; plaintext secret is NEVER persisted.
	 */
	private String secretHash;

	private String maskedKey;

	private String defaultAccountGroup;

	private String tradeInstructionsJson;

	private String orderTypesJson;

	private Boolean allowCreateAccount;

	private String accountGroupScope;

	private Boolean allowTradeRequest;

	private Boolean restrictSpecificAccounts;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String allowedAccountIds;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String excludedAccountIds;

	private String symbolGroupScope;

	private String actionPermissionsJson;

	private String ipWhitelistJson;

	@TableField(updateStrategy = FieldStrategy.ALWAYS)
	private String webhookUrl;

	private String createdByName;
}
