package org.springblade.resource.parity;

import org.junit.jupiter.api.Test;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.resource.parity.dto.SavePropSectionRequest;
import org.springblade.resource.parity.dto.TranslatePropSectionRequest;
import org.springblade.resource.parity.entity.PropSiteConfigEntity;
import org.springblade.resource.parity.mapper.PropSiteConfigMapper;
import org.springblade.resource.parity.service.PropSiteConfigParityService;
import org.springblade.resource.parity.support.PropSiteConfigSupport;
import org.springblade.resource.parity.vo.PropPublishResultVO;
import org.springblade.resource.parity.vo.TranslatePropSectionResultVO;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PropSiteConfigParityTest {

	private final PropSiteConfigMapper mapper = mock(PropSiteConfigMapper.class);
	private final PropSiteConfigParityService service = new PropSiteConfigParityService(mapper);

	@Test
	void validatesAllSevenPropSections() {
		Map<String, Object> validLocale = buildCompleteValidLocale();
		assertTrue(PropSiteConfigSupport.validateLocalizedPayload(validLocale).isEmpty());

		// Banner: 0 images invalid, >2 buttons invalid
		Map<String, Object> badBanner = Map.of(
			"images", List.of(),
			"autoPlay", true,
			"intervalSeconds", 99,
			"buttons", List.of(
				Map.of("id", "1", "label", "A", "url", "/a"),
				Map.of("id", "2", "label", "B", "url", "/b"),
				Map.of("id", "3", "label", "C", "url", "/c")
			)
		);
		assertTrue(PropSiteConfigSupport.validateSection("banner", badBanner).size() >= 3);

		// AccountCompare: non-numeric USD invalid
		Map<String, Object> badCompare = Map.of(
			"items", List.of(Map.of(
				"id", "c1",
				"accountFundsUsd", "abc",
				"supportedPlans", "2-Step",
				"maxLoss", "10%",
				"dailyMaxLoss", "5%",
				"profitSplit", "80%",
				"feeUsd", "-10"
			))
		);
		assertFalse(PropSiteConfigSupport.validateSection("accountCompare", badCompare).isEmpty());

		// FAQ: empty list invalid
		assertFalse(PropSiteConfigSupport.validateSection("faq", Map.of("items", List.of())).isEmpty());
	}

	@Test
	void saveSectionAndPublishIncrementVersion() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-prop");
			auth.when(AuthUtil::getUserId).thenReturn(5L);

			PropSiteConfigEntity[] store = new PropSiteConfigEntity[1];
			when(mapper.selectOne(any())).thenAnswer(inv -> store[0]);
			when(mapper.insert(any(PropSiteConfigEntity.class))).thenAnswer(inv -> {
				PropSiteConfigEntity e = inv.getArgument(0);
				e.setId(3001L);
				store[0] = e;
				return 1;
			});
			when(mapper.updateById(any(PropSiteConfigEntity.class))).thenAnswer(inv -> {
				store[0] = inv.getArgument(0);
				return 1;
			});

			Map<String, Object> fullLocale = buildCompleteValidLocale();
			for (String section : PropSiteConfigSupport.SUPPORTED_SECTIONS) {
				SavePropSectionRequest req = new SavePropSectionRequest();
				req.setLanguage("zh-CN");
				req.setSection(section);
				@SuppressWarnings("unchecked")
				Map<String, Object> data = (Map<String, Object>) fullLocale.get(section);
				req.setData(data);
				var doc = service.saveSection(req);
				assertEquals("MODIFIED", doc.getPublishStatus());
			}

			PropPublishResultVO published = service.publish();
			assertEquals("1", published.getVersion());
			assertNotNull(published.getPublishedAt());
			assertEquals("PUBLISHED", store[0].getPublishStatus());
			assertNotNull(store[0].getPublishedJson());

			// Unsupported language rejected
			SavePropSectionRequest badLang = new SavePropSectionRequest();
			badLang.setLanguage("fr-FR");
			badLang.setSection("tdk");
			badLang.setData(Map.of("title", "x"));
			assertThrows(ServiceException.class, () -> service.saveSection(badLang));
		}
	}

	@Test
	void machineTranslateStripsNonTranslatableBannerMediaFields() {
		TranslatePropSectionRequest req = new TranslatePropSectionRequest();
		req.setSourceLanguage("zh-CN");
		req.setTargetLanguages(List.of("en-US", "th-TH"));
		req.setSection("banner");
		req.setFields(Map.of(
			"images", List.of("https://cdn.example.com/banner1.png"),
			"autoPlay", true,
			"intervalSeconds", 5,
			"buttons", List.of(Map.of("id", "b1", "label", "立即挑战", "url", "https://prop.example.com/start"))
		));

		TranslatePropSectionResultVO res = service.translate(req);
		assertEquals(2, res.getTranslated().size());
		Map<String, Object> enPatch = res.getTranslated().get("en-US");
		assertFalse(enPatch.containsKey("images"));
		assertFalse(enPatch.containsKey("autoPlay"));
		assertFalse(enPatch.containsKey("intervalSeconds"));
		assertTrue(enPatch.containsKey("buttons"));
	}

	@Test
	void failsClosedWhenTenantContextIsMissing() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn(null);
			ServiceException ex = assertThrows(ServiceException.class, service::detail);
			assertEquals("缺少租户上下文", ex.getMessage());
			verifyNoInteractions(mapper);
		}
	}

	private static Map<String, Object> buildCompleteValidLocale() {
		Map<String, Object> locale = new LinkedHashMap<>();
		locale.put("tdk", Map.of("title", "VTS Prop", "description", "Funded trading"));
		locale.put("banner", Map.of(
			"images", List.of("https://cdn.example.com/b1.png"),
			"autoPlay", true,
			"intervalSeconds", 5,
			"buttons", List.of(Map.of("id", "btn1", "label", "Start Challenge", "url", "https://example.com/start"))
		));
		locale.put("steps", Map.of(
			"name", "Challenge Steps",
			"description", "Three clear steps",
			"items", List.of(Map.of("id", "s1", "title", "Step 1", "description", "Pass evaluation"))
		));
		locale.put("advantages", Map.of(
			"name", "Why Choose Us",
			"description", "Fast payouts",
			"features", List.of(Map.of("id", "f1", "name", "Zero commission")),
			"items", List.of(Map.of("id", "a1", "iconUrl", "https://cdn.example.com/i1.png", "title", "High Split", "description", "Up to 90%"))
		));
		locale.put("accountCompare", Map.of(
			"items", List.of(Map.of(
				"id", "ac1",
				"accountFundsUsd", "100000",
				"supportedPlans", "1-Step / 2-Step",
				"maxLoss", "10%",
				"dailyMaxLoss", "5%",
				"profitSplit", "85%",
				"feeUsd", "499"
			))
		));
		locale.put("reviews", Map.of(
			"items", List.of(Map.of(
				"id", "r1",
				"avatarUrl", "https://cdn.example.com/av1.png",
				"reviewerName", "Alex",
				"reviewerRole", "Funded Trader",
				"title", "Smooth payouts",
				"description", "Received payout within 24 hours."
			))
		));
		locale.put("faq", Map.of(
			"items", List.of(Map.of(
				"id", "q1",
				"question", "How fast is payout?",
				"answer", "Within 24 hours after approval."
			))
		));
		return locale;
	}
}
