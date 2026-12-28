package org.trade.core.parity.dto;

import lombok.Data;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public final class OpenAccountSettingDTOs {

	private OpenAccountSettingDTOs() {
	}

	@Data
	public static class MultiLangText implements Serializable {
		private String language;
		private String content;
	}

	@Data
	public static class OpenAccountAgreementItem implements Serializable {
		private String id;
		private String language;
		private String title;
		private String url;
		private Boolean required;
	}

	@Data
	public static class CompanyUrlsConfig implements Serializable {
		private String demoOpenUrl = "";
		private String realOpenUrl = "";
		private String propOpenUrl = "";
		private String personalCenterUrl = "";
		private String depositUrl = "";
		private String withdrawUrl = "";
		private String transferUrl = "";
		private String officialWebsiteUrl = "";
		private String supportUrl = "";
		private String customerServiceUrl = "";
	}

	@Data
	public static class OpenAccountMetaConfig implements Serializable {
		private List<MultiLangText> declarations = new ArrayList<>();
		private List<OpenAccountAgreementItem> agreements = new ArrayList<>();
		private CompanyUrlsConfig companyUrls = new CompanyUrlsConfig();
		private Boolean filterOfficialServerInList = Boolean.FALSE;
		private String updatedAt;
		private String updatedBy;
	}

	@Data
	public static class InitialFundOption implements Serializable {
		private String currency;
		private List<String> amounts = new ArrayList<>();
		private String defaultAmount;
	}

	@Data
	public static class CurrencyDefaultGroup implements Serializable {
		private String currency;
		private String groupId;
		private String groupCode;
	}

	@Data
	public static class NativeAccountTypeConfig implements Serializable {
		private String id;
		private String environment;
		private Boolean islamic;
		private List<MultiLangText> accountTypeNames = new ArrayList<>();
		private List<String> groupIds = new ArrayList<>();
		private List<String> groupCodes = new ArrayList<>();
		private List<CurrencyDefaultGroup> defaultOpeningGroups = new ArrayList<>();
		private List<String> leverages = new ArrayList<>();
		private String defaultLeverage;
		private List<InitialFundOption> initialFunds = new ArrayList<>();
		private String status;
		private String updatedAt;
	}

	@Data
	public static class OpenAccountEntryResolution implements Serializable {
		private String environment;
		private String mode; // EXTERNAL_URL | NATIVE
		private String externalUrl;
		private List<NativeAccountTypeConfig> nativeConfigs = new ArrayList<>();
	}
}
