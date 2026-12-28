package org.springblade.system.parity;

import org.junit.jupiter.api.Test;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.system.parity.dto.BrandSettingsDTO;
import org.springblade.system.parity.dto.BrandThemeTokensDTO;
import org.springblade.system.parity.entity.BrandSettingEntity;
import org.springblade.system.parity.mapper.BrandSettingMapper;
import org.springblade.system.parity.service.BrandSettingParityService;
import org.springblade.system.parity.support.BrandSettingsValidator;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class BrandSettingParityTest {

	private final BrandSettingMapper mapper = mock(BrandSettingMapper.class);
	private final BrandSettingParityService service = new BrandSettingParityService(mapper);

	@Test
	void returnsDefaultSettingsWhenTenantHasNoPersistedRow() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-brand");
			when(mapper.selectOne(any())).thenReturn(null);

			BrandSettingsDTO config = service.getConfig();
			assertEquals("LEX CRM Manager", config.getSystemTitle());
			assertEquals("#1677FF", config.getLightTheme().getBrandPrimary());
			assertEquals("#1668DC", config.getDarkTheme().getBrandPrimary());
		}
	}

	@Test
	void validatesHexTokensAndPersistsTenantScopedSettings() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-brand");
			auth.when(AuthUtil::getUserId).thenReturn(9L);

			BrandSettingsDTO invalidColor = BrandSettingsValidator.defaultConfig();
			invalidColor.setLightTheme(new BrandThemeTokensDTO("blue", "#4096FF", "#0958D9", "#1677FF"));
			assertThrows(ServiceException.class, () -> service.saveConfig(invalidColor));

			BrandSettingsDTO invalidLogo = BrandSettingsValidator.defaultConfig();
			invalidLogo.setLogoLightUrl("javascript:alert(1)");
			assertThrows(ServiceException.class, () -> service.saveConfig(invalidLogo));

			when(mapper.selectOne(any())).thenReturn(null);
			BrandSettingsDTO valid = BrandSettingsValidator.defaultConfig();
			valid.setSystemTitle("Apex FX Backoffice");
			valid.setLogoLightUrl("https://cdn.example.com/logo-light.png");

			BrandSettingsDTO saved = service.saveConfig(valid);
			assertEquals("Apex FX Backoffice", saved.getSystemTitle());
			verify(mapper).insert(argThat((BrandSettingEntity e) ->
				"tenant-brand".equals(e.getTenantId()) && "Apex FX Backoffice".equals(e.getSystemTitle())));
		}
	}

	@Test
	void failsClosedWhenTenantContextIsMissing() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("");
			ServiceException ex = assertThrows(ServiceException.class, service::getConfig);
			assertEquals("缺少租户上下文", ex.getMessage());
			verifyNoInteractions(mapper);
		}
	}
}
