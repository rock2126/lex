package org.springblade.system.parity.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.EqualsAndHashCode;
import org.springblade.core.tenant.mp.TenantEntity;

import java.io.Serial;
import java.util.Date;

@Data
@TableName("blade_firewall_config")
@EqualsAndHashCode(callSuper = true)
public class FirewallConfigEntity extends TenantEntity {

	@Serial
	private static final long serialVersionUID = 1L;

	private String blockMessage;

	private Date lastAppliedAt;
}
