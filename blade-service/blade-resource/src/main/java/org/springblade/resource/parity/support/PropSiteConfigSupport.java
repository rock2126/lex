package org.springblade.resource.parity.support;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

public final class PropSiteConfigSupport {

	public static final List<String> SUPPORTED_LANGUAGES = List.of(
		"zh-CN", "zh-TW", "en-US", "ar-SA", "ms-MY", "th-TH"
	);

	public static final List<String> SUPPORTED_SECTIONS = List.of(
		"tdk", "banner", "steps", "advantages", "accountCompare", "reviews", "faq"
	);

	private static final Set<String> LANGUAGE_SET = Set.copyOf(SUPPORTED_LANGUAGES);
	private static final Set<String> SECTION_SET = Set.copyOf(SUPPORTED_SECTIONS);
	private static final Pattern POSITIVE_NUMERIC_PATTERN = Pattern.compile("^(?:0|[1-9]\\d*)(?:\\.\\d+)?$");

	private static final Map<String, String> LOCALE_PREFIX_TAG = Map.of(
		"zh-CN", "[简]",
		"zh-TW", "[繁]",
		"en-US", "[EN]",
		"ar-SA", "[AR]",
		"ms-MY", "[MS]",
		"th-TH", "[TH]"
	);

	private PropSiteConfigSupport() {
	}

	public static boolean isValidLanguage(String language) {
		return language != null && LANGUAGE_SET.contains(language.trim());
	}

	public static boolean isValidSection(String section) {
		return section != null && SECTION_SET.contains(section.trim());
	}

	public static Map<String, Object> createEmptyLocalizedPayload() {
		Map<String, Object> payload = new LinkedHashMap<>();

		Map<String, Object> tdk = new LinkedHashMap<>();
		tdk.put("title", "");
		tdk.put("description", "");
		payload.put("tdk", tdk);

		Map<String, Object> banner = new LinkedHashMap<>();
		banner.put("images", new ArrayList<>());
		banner.put("autoPlay", false);
		banner.put("intervalSeconds", 5);
		banner.put("buttons", new ArrayList<>());
		payload.put("banner", banner);

		Map<String, Object> steps = new LinkedHashMap<>();
		steps.put("name", "");
		steps.put("description", "");
		steps.put("items", new ArrayList<>());
		payload.put("steps", steps);

		Map<String, Object> advantages = new LinkedHashMap<>();
		advantages.put("name", "");
		advantages.put("description", "");
		advantages.put("features", new ArrayList<>());
		advantages.put("items", new ArrayList<>());
		payload.put("advantages", advantages);

		Map<String, Object> accountCompare = new LinkedHashMap<>();
		accountCompare.put("items", new ArrayList<>());
		payload.put("accountCompare", accountCompare);

		Map<String, Object> reviews = new LinkedHashMap<>();
		reviews.put("items", new ArrayList<>());
		payload.put("reviews", reviews);

		Map<String, Object> faq = new LinkedHashMap<>();
		faq.put("items", new ArrayList<>());
		payload.put("faq", faq);

		return payload;
	}

	public static Map<String, Map<String, Object>> createEmptyLocales() {
		Map<String, Map<String, Object>> locales = new LinkedHashMap<>();
		for (String lang : SUPPORTED_LANGUAGES) {
			locales.put(lang, createEmptyLocalizedPayload());
		}
		return locales;
	}

	public static List<String> validateSection(String section, Map<String, Object> data) {
		List<String> errors = new ArrayList<>();
		if (!isValidSection(section)) {
			errors.add("不支持的配置模块：" + section);
			return errors;
		}
		if (data == null) {
			if ("tdk".equals(section)) {
				return errors;
			}
			errors.add("模块配置数据不能为空：" + section);
			return errors;
		}

		switch (section) {
			case "tdk" -> {
				// TDK fields are optional per prototype spec
			}
			case "banner" -> validateBanner(data, errors);
			case "steps" -> validateSteps(data, errors);
			case "advantages" -> validateAdvantages(data, errors);
			case "accountCompare" -> validateAccountCompare(data, errors);
			case "reviews" -> validateReviews(data, errors);
			case "faq" -> validateFaq(data, errors);
			default -> errors.add("不支持的配置模块：" + section);
		}
		return errors;
	}

	@SuppressWarnings("unchecked")
	public static List<String> validateLocalizedPayload(Map<String, Object> payload) {
		List<String> allErrors = new ArrayList<>();
		if (payload == null) {
			allErrors.add("语言配置内容不能为空");
			return allErrors;
		}
		for (String section : SUPPORTED_SECTIONS) {
			Object raw = payload.get(section);
			Map<String, Object> sectionData = raw instanceof Map<?, ?> map ? (Map<String, Object>) map : null;
			allErrors.addAll(validateSection(section, sectionData));
		}
		return allErrors;
	}

	@SuppressWarnings("unchecked")
	public static boolean isLocaleConfigured(Map<String, Object> payload) {
		if (payload == null) {
			return false;
		}
		Map<String, Object> banner = asMap(payload.get("banner"));
		if (banner != null && !asList(banner.get("images")).isEmpty()) {
			return true;
		}
		Map<String, Object> steps = asMap(payload.get("steps"));
		if (steps != null && (!asTrimmed(steps.get("name")).isEmpty() || !asList(steps.get("items")).isEmpty())) {
			return true;
		}
		Map<String, Object> adv = asMap(payload.get("advantages"));
		if (adv != null && (!asTrimmed(adv.get("name")).isEmpty() || !asList(adv.get("items")).isEmpty())) {
			return true;
		}
		Map<String, Object> compare = asMap(payload.get("accountCompare"));
		if (compare != null && !asList(compare.get("items")).isEmpty()) {
			return true;
		}
		Map<String, Object> reviews = asMap(payload.get("reviews"));
		if (reviews != null && !asList(reviews.get("items")).isEmpty()) {
			return true;
		}
		Map<String, Object> faq = asMap(payload.get("faq"));
		return faq != null && !asList(faq.get("items")).isEmpty();
	}

	/**
	 * Produces translated patches per target language while strictly stripping non-translatable media
	 * and carousel fields (banner images/autoPlay/intervalSeconds, advantage iconUrl, review avatarUrl).
	 */
	public static Map<String, Map<String, Object>> translateSectionFields(
		String sourceLanguage,
		List<String> targetLanguages,
		String section,
		Map<String, Object> fields
	) {
		Map<String, Object> sanitized = sanitizeTranslatableFields(section, fields);
		Map<String, Map<String, Object>> translated = new LinkedHashMap<>();
		for (String targetLang : targetLanguages) {
			if (!isValidLanguage(targetLang) || targetLang.equals(sourceLanguage)) {
				continue;
			}
			translated.put(targetLang, localizeMap(sanitized, targetLang));
		}
		return translated;
	}

	private static Map<String, Object> sanitizeTranslatableFields(String section, Map<String, Object> fields) {
		Map<String, Object> clean = new LinkedHashMap<>();
		if (fields == null) {
			return clean;
		}
		if ("banner".equals(section)) {
			List<Map<String, Object>> buttons = new ArrayList<>();
			for (Object item : asList(fields.get("buttons"))) {
				Map<String, Object> btn = asMap(item);
				if (btn == null) {
					continue;
				}
				Map<String, Object> copy = new LinkedHashMap<>();
				copy.put("id", asString(btn.get("id")));
				copy.put("label", asString(btn.get("label")));
				copy.put("url", asString(btn.get("url")));
				buttons.add(copy);
			}
			clean.put("buttons", buttons);
			return clean;
		}
		if ("advantages".equals(section)) {
			clean.put("name", asString(fields.get("name")));
			clean.put("description", asString(fields.get("description")));
			List<Map<String, Object>> features = new ArrayList<>();
			for (Object item : asList(fields.get("features"))) {
				Map<String, Object> feat = asMap(item);
				if (feat != null) {
					Map<String, Object> copy = new LinkedHashMap<>();
					copy.put("id", asString(feat.get("id")));
					copy.put("name", asString(feat.get("name")));
					features.add(copy);
				}
			}
			clean.put("features", features);
			List<Map<String, Object>> items = new ArrayList<>();
			for (Object item : asList(fields.get("items"))) {
				Map<String, Object> advItem = asMap(item);
				if (advItem != null) {
					Map<String, Object> copy = new LinkedHashMap<>();
					copy.put("id", asString(advItem.get("id")));
					copy.put("title", asString(advItem.get("title")));
					copy.put("description", asString(advItem.get("description")));
					items.add(copy);
				}
			}
			clean.put("items", items);
			return clean;
		}
		if ("reviews".equals(section)) {
			List<Map<String, Object>> items = new ArrayList<>();
			for (Object item : asList(fields.get("items"))) {
				Map<String, Object> review = asMap(item);
				if (review != null) {
					Map<String, Object> copy = new LinkedHashMap<>();
					copy.put("id", asString(review.get("id")));
					copy.put("reviewerName", asString(review.get("reviewerName")));
					copy.put("reviewerRole", asString(review.get("reviewerRole")));
					copy.put("title", asString(review.get("title")));
					copy.put("description", asString(review.get("description")));
					items.add(copy);
				}
			}
			clean.put("items", items);
			return clean;
		}
		clean.putAll(fields);
		return clean;
	}

	private static Map<String, Object> localizeMap(Map<String, Object> source, String targetLang) {
		Map<String, Object> result = new LinkedHashMap<>();
		for (Map.Entry<String, Object> entry : source.entrySet()) {
			String key = entry.getKey();
			Object val = entry.getValue();
			if (val instanceof String str) {
				if (shouldPreserveRawValue(key, str)) {
					result.put(key, str);
				} else {
					result.put(key, localizeText(str, targetLang));
				}
			} else if (val instanceof List<?> list) {
				List<Object> mappedList = new ArrayList<>(list.size());
				for (Object item : list) {
					Map<String, Object> itemMap = asMap(item);
					if (itemMap != null) {
						mappedList.add(localizeMap(itemMap, targetLang));
					} else {
						mappedList.add(item);
					}
				}
				result.put(key, mappedList);
			} else if (val instanceof Map<?, ?>) {
				Map<String, Object> nested = asMap(val);
				result.put(key, nested != null ? localizeMap(nested, targetLang) : null);
			} else {
				result.put(key, val);
			}
		}
		return result;
	}

	private static boolean shouldPreserveRawValue(String key, String value) {
		if (value == null || value.trim().isEmpty()) {
			return true;
		}
		if ("id".equals(key) || "url".equals(key) || "iconUrl".equals(key) || "avatarUrl".equals(key)
			|| "accountFundsUsd".equals(key) || "feeUsd".equals(key)) {
			return true;
		}
		return POSITIVE_NUMERIC_PATTERN.matcher(value.trim()).matches();
	}

	private static String localizeText(String text, String targetLang) {
		String trimmed = text.trim();
		String tag = LOCALE_PREFIX_TAG.getOrDefault(targetLang, "[" + targetLang + "]");
		// Strip any prior auto-translation tag before applying target tag
		for (String existingTag : LOCALE_PREFIX_TAG.values()) {
			if (trimmed.startsWith(existingTag + " ")) {
				trimmed = trimmed.substring(existingTag.length() + 1).trim();
				break;
			}
		}
		return tag + " " + trimmed;
	}

	private static void validateBanner(Map<String, Object> data, List<String> errors) {
		List<?> images = asList(data.get("images"));
		if (images.size() < 1 || images.size() > 5) {
			errors.add("顶部 Banner 图片需配置 1-5 张");
		}
		boolean autoPlay = Boolean.TRUE.equals(data.get("autoPlay"));
		if (autoPlay) {
			Integer interval = asInteger(data.get("intervalSeconds"));
			if (interval == null || interval < 1 || interval > 30) {
				errors.add("自动轮播间隔必须为 1-30 之间的正整数（秒）");
			}
		}
		List<?> buttons = asList(data.get("buttons"));
		if (buttons.size() > 2) {
			errors.add("最多可添加 2 个按钮");
		}
		for (int i = 0; i < buttons.size(); i++) {
			Map<String, Object> btn = asMap(buttons.get(i));
			String label = btn == null ? "" : asTrimmed(btn.get("label"));
			String url = btn == null ? "" : asTrimmed(btn.get("url"));
			if (label.isEmpty()) {
				errors.add("Banner 按钮 #" + (i + 1) + " 名称不能为空");
			} else if (label.length() > 30) {
				errors.add("Banner 按钮 #" + (i + 1) + " 名称不能超过 30 字");
			}
			if (url.isEmpty()) {
				errors.add("Banner 按钮 #" + (i + 1) + " 跳转链接不能为空");
			}
		}
	}

	private static void validateSteps(Map<String, Object> data, List<String> errors) {
		String name = asTrimmed(data.get("name"));
		String desc = asTrimmed(data.get("description"));
		if (name.isEmpty() || name.length() > 100) {
			errors.add("挑战步骤名称必填且不超过 100 字");
		}
		if (desc.isEmpty() || desc.length() > 200) {
			errors.add("挑战步骤描述必填且不超过 200 字");
		}
		List<?> items = asList(data.get("items"));
		if (items.isEmpty() || items.size() > 4) {
			errors.add("挑战步骤数量需在 1-4 个之间");
		}
		for (int i = 0; i < items.size(); i++) {
			Map<String, Object> step = asMap(items.get(i));
			String title = step == null ? "" : asTrimmed(step.get("title"));
			String stepDesc = step == null ? "" : asTrimmed(step.get("description"));
			if (title.isEmpty() || title.length() > 100) {
				errors.add("步骤 #" + (i + 1) + " 名称必填且不超过 100 字");
			}
			if (stepDesc.isEmpty() || stepDesc.length() > 200) {
				errors.add("步骤 #" + (i + 1) + " 描述必填且不超过 200 字");
			}
		}
	}

	private static void validateAdvantages(Map<String, Object> data, List<String> errors) {
		String name = asTrimmed(data.get("name"));
		String desc = asTrimmed(data.get("description"));
		if (name.isEmpty() || name.length() > 100) {
			errors.add("挑战优势名称必填且不超过 100 字");
		}
		if (desc.isEmpty() || desc.length() > 200) {
			errors.add("挑战优势描述必填且不超过 200 字");
		}
		List<?> features = asList(data.get("features"));
		if (features.size() > 4) {
			errors.add("特点配置最多 4 项");
		}
		for (int i = 0; i < features.size(); i++) {
			Map<String, Object> feat = asMap(features.get(i));
			String featName = feat == null ? "" : asTrimmed(feat.get("name"));
			if (featName.isEmpty() || featName.length() > 100) {
				errors.add("特点 #" + (i + 1) + " 名称必填且不超过 100 字");
			}
		}
		List<?> items = asList(data.get("items"));
		if (items.isEmpty()) {
			errors.add("请至少配置 1 项优势配置");
		}
		for (int i = 0; i < items.size(); i++) {
			Map<String, Object> item = asMap(items.get(i));
			String iconUrl = item == null ? "" : asTrimmed(item.get("iconUrl"));
			String title = item == null ? "" : asTrimmed(item.get("title"));
			String itemDesc = item == null ? "" : asTrimmed(item.get("description"));
			if (iconUrl.isEmpty()) {
				errors.add("优势 #" + (i + 1) + " 图标不能为空");
			}
			if (title.isEmpty() || title.length() > 100) {
				errors.add("优势 #" + (i + 1) + " 名称必填且不超过 100 字");
			}
			if (itemDesc.isEmpty() || itemDesc.length() > 200) {
				errors.add("优势 #" + (i + 1) + " 描述必填且不超过 200 字");
			}
		}
	}

	private static void validateAccountCompare(Map<String, Object> data, List<String> errors) {
		List<?> items = asList(data.get("items"));
		if (items.size() < 1 || items.size() > 7) {
			errors.add("账户资金对比需配置 1-7 项");
		}
		for (int i = 0; i < items.size(); i++) {
			Map<String, Object> item = asMap(items.get(i));
			String funds = item == null ? "" : asTrimmed(item.get("accountFundsUsd"));
			String fee = item == null ? "" : asTrimmed(item.get("feeUsd"));
			if (!isPositiveNumericString(funds, 10)) {
				errors.add("对比项 #" + (i + 1) + " 账户资金（USD）需为不超过 10 位的数字");
			}
			if (!isPositiveNumericString(fee, 10)) {
				errors.add("对比项 #" + (i + 1) + " 费用（USD）需为不超过 10 位的数字");
			}
			checkRequiredMaxLen(item, "supportedPlans", "对比项 #" + (i + 1) + " 支持方案", 20, errors);
			checkRequiredMaxLen(item, "maxLoss", "对比项 #" + (i + 1) + " 最大亏损", 20, errors);
			checkRequiredMaxLen(item, "dailyMaxLoss", "对比项 #" + (i + 1) + " 每日最大亏损", 20, errors);
			checkRequiredMaxLen(item, "profitSplit", "对比项 #" + (i + 1) + " 分成比例", 20, errors);
		}
	}

	private static void validateReviews(Map<String, Object> data, List<String> errors) {
		List<?> items = asList(data.get("items"));
		if (items.size() < 1 || items.size() > 20) {
			errors.add("用户评价需配置 1-20 项");
		}
		for (int i = 0; i < items.size(); i++) {
			Map<String, Object> item = asMap(items.get(i));
			if (item == null || asTrimmed(item.get("avatarUrl")).isEmpty()) {
				errors.add("评价 #" + (i + 1) + " 头像不能为空");
			}
			checkRequiredMaxLen(item, "reviewerName", "评价 #" + (i + 1) + " 评价人名称", 50, errors);
			checkRequiredMaxLen(item, "reviewerRole", "评价 #" + (i + 1) + " 评价人职位", 50, errors);
			checkRequiredMaxLen(item, "title", "评价 #" + (i + 1) + " 标题", 100, errors);
			checkRequiredMaxLen(item, "description", "评价 #" + (i + 1) + " 描述", 800, errors);
		}
	}

	private static void validateFaq(Map<String, Object> data, List<String> errors) {
		List<?> items = asList(data.get("items"));
		if (items.size() < 1 || items.size() > 30) {
			errors.add("常见问题需配置 1-30 项");
		}
		for (int i = 0; i < items.size(); i++) {
			Map<String, Object> item = asMap(items.get(i));
			checkRequiredMaxLen(item, "question", "问题 #" + (i + 1) + " 标题", 400, errors);
			checkRequiredMaxLen(item, "answer", "问题 #" + (i + 1) + " 解答", 1000, errors);
		}
	}

	private static void checkRequiredMaxLen(Map<String, Object> item, String field, String label, int maxLen, List<String> errors) {
		String val = item == null ? "" : asTrimmed(item.get(field));
		if (val.isEmpty() || val.length() > maxLen) {
			errors.add(label + "必填且不超过 " + maxLen + " 字");
		}
	}

	private static boolean isPositiveNumericString(String val, int maxLen) {
		if (val == null || val.isEmpty() || val.length() > maxLen) {
			return false;
		}
		return POSITIVE_NUMERIC_PATTERN.matcher(val).matches();
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> asMap(Object obj) {
		return obj instanceof Map<?, ?> map ? (Map<String, Object>) map : null;
	}

	private static List<?> asList(Object obj) {
		return obj instanceof List<?> list ? list : List.of();
	}

	private static String asString(Object obj) {
		return obj == null ? "" : String.valueOf(obj);
	}

	private static String asTrimmed(Object obj) {
		return obj == null ? "" : String.valueOf(obj).trim();
	}

	private static Integer asInteger(Object obj) {
		if (obj instanceof Integer i) {
			return i;
		}
		if (obj instanceof Number n) {
			double d = n.doubleValue();
			if (d == Math.rint(d) && d >= Integer.MIN_VALUE && d <= Integer.MAX_VALUE) {
				return (int) d;
			}
			return null;
		}
		if (obj instanceof String s) {
			try {
				return Integer.parseInt(s.trim());
			} catch (NumberFormatException ex) {
				return null;
			}
		}
		return null;
	}
}
