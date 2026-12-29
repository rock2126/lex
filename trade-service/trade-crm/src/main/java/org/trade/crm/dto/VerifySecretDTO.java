package org.trade.crm.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Data
public class VerifySecretDTO {

	@Schema(description = "用户ID不能为空")
	@NotNull(message = "用户ID不能为空")
	private Long userId;

	@Schema(description = "谷歌验证码")
	@NotBlank(message = "谷歌验证码不能为空")
	private String googleCode;

	@Schema(description = "秘钥")
	@NotBlank(message = "秘钥不能为空")
	private String secret;

	@Schema(description = "验证器备注名")
	@Size(max = 64, message = "验证器备注名长度不能超过 64 个字符")
	private String label;
}
