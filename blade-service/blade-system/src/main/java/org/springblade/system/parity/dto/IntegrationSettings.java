package org.springblade.system.parity.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

public final class IntegrationSettings {
	private IntegrationSettings() {}

	public enum Kind { BROKER, CLUSTER, PERSONALIZATION }

	public record Save<T>(@Pattern(regexp = "[1-9][0-9]{0,18}") String id, @Min(0) int revision, @NotNull @Valid T value) {}
	public record Target(@NotBlank @Pattern(regexp = "[1-9][0-9]{0,18}") String id, @Positive int revision) {}
	public record Saved<T>(String id, int revision, T value, String updatedAt) {}
	public record Editions(Saved<Personalization> draft, Saved<Personalization> published) {}
	public record ManagerKey(String id, String name, String maskedKey, boolean allowTradeRequest) {}

	public record Broker(
		@NotBlank @Size(max = 256) String name,
		@NotBlank @Pattern(regexp = "[1-9][0-9]{0,18}") String managerKeyId,
		boolean enabled, boolean trading, boolean copyTrading,
		String logoUrl, String websiteUrl, String openAccountUrl, String clientCenterUrl,
		String depositUrl, String withdrawalUrl, String helpUrl
	) {}

	public record Cluster(
		@NotBlank @Size(max = 128) String name,
		@NotBlank @Size(max = 64) String region,
		boolean enabled,
		@NotEmpty @Size(max = 32) List<@NotNull @Valid Node> nodes
	) {}

	public record Node(@NotBlank @Size(max = 128) String name, @NotBlank String url,
		@Min(1) @Max(100) int weight, boolean enabled) {}

	public enum Period { M1, M5, M15, M30, H1, H4, D1, W1, MN1 }
	public record Chart(@NotBlank @Size(max = 64) String symbol, @NotNull Period period) {}
	public record Charts(
		@NotNull @Size(max = 7) List<@NotNull @Valid Chart> pc,
		@NotNull @Size(max = 7) List<@NotNull @Valid Chart> app,
		@NotNull @Size(max = 7) List<@NotNull @Valid Chart> web
	) {}

	public record Documents(@Size(max = 50000) String risk, @Size(max = 50000) String privacy,
		@Size(max = 50000) String disclaimer) {}

	public record Personalization(
		@NotBlank @Size(max = 128) String name,
		@NotBlank @Pattern(regexp = "#[0-9a-fA-F]{6}") String themeColor,
		String logoUrl, String iconUrl,
		@Size(max = 256) String companyName, @Email @Size(max = 256) String companyEmail,
		@Size(max = 256) String companyPhone, @Size(max = 256) String companyAddress,
		String websiteUrl, @Size(max = 256) String copyright,
		@Pattern(regexp = "[1-9][0-9]{0,18}") String defaultGroupId,
		@NotNull @Size(max = 100) List<@NotBlank @Size(max = 64) String> defaultSymbols,
		@NotNull @Valid Charts charts, @NotNull @Valid Documents documents
	) {}
}
