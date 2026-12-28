package org.springblade.system.parity.dto;

import lombok.Data;

@Data
public class BrandSettingsDTO {
	private String logoLightUrl;
	private String logoDarkUrl;
	private String loginLogoUrl;
	private String systemTitle;
	private BrandThemeTokensDTO lightTheme;
	private BrandThemeTokensDTO darkTheme;
	private String imBrandCode;
	private Boolean imAiEnabled;
	private String updatedAt;
	private String updatedBy;
}
