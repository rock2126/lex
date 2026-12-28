package org.trade.crm.vo;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

@Data
public class ClientProfile {
	@Size(max = 32)
	private List<@NotBlank @Pattern(regexp = "[^\\p{C}]{1,64}") String> tags;

	@Pattern(regexp = "NONE|PHONE|EMAIL|WECHAT")
	private String preferredContact;

	@Pattern(regexp = "[^\\p{C}]{0,64}")
	private String wechat;
}
