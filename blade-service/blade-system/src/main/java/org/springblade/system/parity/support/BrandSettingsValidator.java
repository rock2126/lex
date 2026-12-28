package org.springblade.system.parity.support;

import org.springblade.system.parity.dto.BrandSettingsDTO;
import org.springblade.system.parity.dto.BrandThemeTokensDTO;

import java.util.Locale;
import java.util.regex.Pattern;

public final class BrandSettingsValidator {

	public static final int TITLE_MAX_LENGTH = 64;
	public static final int LOGO_URL_MAX_LENGTH = 1024;
	public static final String DEFAULT_SYSTEM_TITLE = "VTS CRM Manager";
	public static final String DEFAULT_IM_BRAND_CODE = "default";

	private static final Pattern HEX_COLOR_PATTERN = Pattern.compile("^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$");

	private BrandSettingsValidator() {
	}

	public static BrandThemeTokensDTO defaultLightTheme() {
		return new BrandThemeTokensDTO("#1677FF", "#4096FF", "#0958D9", "#1677FF");
	}

	public static BrandThemeTokensDTO defaultDarkTheme() {
		return new BrandThemeTokensDTO("#1668DC", "#3C89E8", "#1554AD", "#3C89E8");
	}

	public static BrandSettingsDTO defaultConfig() {
		BrandSettingsDTO dto = new BrandSettingsDTO();
		dto.setLogoLightUrl("");
		dto.setLogoDarkUrl("");
		dto.setLoginLogoUrl("");
		dto.setSystemTitle(DEFAULT_SYSTEM_TITLE);
		dto.setLightTheme(defaultLightTheme());
		dto.setDarkTheme(defaultDarkTheme());
		dto.setImBrandCode(DEFAULT_IM_BRAND_CODE);
		dto.setImAiEnabled(Boolean.FALSE);
		return dto;
	}

	public static boolean isValidHexColor(String value) {
		return value != null && HEX_COLOR_PATTERN.matcher(value.trim()).matches();
	}

	public static String validate(BrandSettingsDTO config) {
		if (config == null) {
			return "品牌设置内容不能为空";
		}
		String title = config.getSystemTitle() == null ? "" : config.getSystemTitle().trim();
		if (title.isEmpty()) {
			return "请输入后台名称";
		}
		if (title.length() > TITLE_MAX_LENGTH) {
			return "后台名称不能超过 " + TITLE_MAX_LENGTH + " 个字符";
		}

		String logoErr = validateLogoUrl("浅色 LOGO URL", config.getLogoLightUrl());
		if (logoErr != null) {
			return logoErr;
		}
		logoErr = validateLogoUrl("深色 LOGO URL", config.getLogoDarkUrl());
		if (logoErr != null) {
			return logoErr;
		}
		logoErr = validateLogoUrl("登录页 LOGO URL", config.getLoginLogoUrl());
		if (logoErr != null) {
			return logoErr;
		}

		BrandThemeTokensDTO light = config.getLightTheme();
		if (light == null) {
			return "浅色模式主题变量不能为空";
		}
		String tokenErr = validateThemeTokens("浅色", light);
		if (tokenErr != null) {
			return tokenErr;
		}

		BrandThemeTokensDTO dark = config.getDarkTheme();
		if (dark == null) {
			return "深色模式主题变量不能为空";
		}
		return validateThemeTokens("深色", dark);
	}

	private static String validateThemeTokens(String prefix, BrandThemeTokensDTO tokens) {
		if (!isValidHexColor(tokens.getBrandPrimary())) {
			return prefix + "主色 (--brand-primary) 必须为合法 HEX 色值（如 #1677FF）";
		}
		if (!isValidHexColor(tokens.getBrandHover())) {
			return prefix + "悬浮色 (--brand-hover) 必须为合法 HEX 色值（如 #1677FF）";
		}
		if (!isValidHexColor(tokens.getBrandPress())) {
			return prefix + "按压色 (--brand-press) 必须为合法 HEX 色值（如 #1677FF）";
		}
		if (!isValidHexColor(tokens.getTextBrand())) {
			return prefix + "品牌文字色 (--text-brand) 必须为合法 HEX 色值（如 #1677FF）";
		}
		return null;
	}

	private static String validateLogoUrl(String label, String url) {
		if (url == null || url.trim().isEmpty()) {
			return null;
		}
		String trimmed = url.trim();
		if (trimmed.length() > LOGO_URL_MAX_LENGTH) {
			return label + " 长度不能超过 " + LOGO_URL_MAX_LENGTH + " 个字符";
		}
		String lower = trimmed.toLowerCase(Locale.ROOT);
		if (lower.startsWith("javascript:") || lower.startsWith("vbscript:") || lower.startsWith("data:text/html")) {
			return label + " 包含不安全的协议前缀";
		}
		return null;
	}
}
