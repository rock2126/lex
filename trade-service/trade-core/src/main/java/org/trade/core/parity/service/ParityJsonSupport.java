package org.trade.core.parity.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collections;
import java.util.List;
import java.util.Map;

public final class ParityJsonSupport {

	public static final DateTimeFormatter DT_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

	private static final ObjectMapper MAPPER = new ObjectMapper()
		.configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

	private ParityJsonSupport() {
	}

	public static String toJson(Object value) {
		if (value == null) {
			return null;
		}
		try {
			return MAPPER.writeValueAsString(value);
		} catch (Exception e) {
			throw new ServiceException("JSON 序列化失败: " + e.getMessage());
		}
	}

	public static <T> T fromJson(String json, Class<T> type, T defaultValue) {
		if (!StringUtils.hasText(json)) {
			return defaultValue;
		}
		try {
			return MAPPER.readValue(json, type);
		} catch (Exception e) {
			return defaultValue;
		}
	}

	public static <T> List<T> fromJsonList(String json, TypeReference<List<T>> typeRef) {
		if (!StringUtils.hasText(json)) {
			return Collections.emptyList();
		}
		try {
			List<T> list = MAPPER.readValue(json, typeRef);
			return list != null ? list : Collections.emptyList();
		} catch (Exception e) {
			return Collections.emptyList();
		}
	}

	public static <K, V> Map<K, V> fromJsonMap(String json, TypeReference<Map<K, V>> typeRef) {
		if (!StringUtils.hasText(json)) {
			return Collections.emptyMap();
		}
		try {
			Map<K, V> map = MAPPER.readValue(json, typeRef);
			return map != null ? map : Collections.emptyMap();
		} catch (Exception e) {
			return Collections.emptyMap();
		}
	}

	public static String requireTenantId() {
		String tenantId = AuthUtil.getTenantId();
		if (!StringUtils.hasText(tenantId)) {
			throw new ServiceException("缺少租户上下文");
		}
		return tenantId;
	}

	public static String resolveOperator() {
		String name = AuthUtil.getUserName();
		if (StringUtils.hasText(name)) {
			return name;
		}
		Long userId = AuthUtil.getUserId();
		return userId != null ? String.valueOf(userId) : "system";
	}

	public static Long parseId(String raw, String field) {
		if (!StringUtils.hasText(raw)) {
			throw new ServiceException(field + " 不能为空");
		}
		try {
			return Long.parseLong(raw.trim());
		} catch (Exception e) {
			throw new ServiceException("无效的 " + field + ": " + raw);
		}
	}

	public static BigDecimal parseDecimal(String raw, String field) {
		if (!StringUtils.hasText(raw)) {
			throw new ServiceException(field + " 不能为空");
		}
		try {
			return new BigDecimal(raw.trim());
		} catch (Exception e) {
			throw new ServiceException(field + " 必须是合法数值: " + raw);
		}
	}

	public static String formatDateTime(LocalDateTime dt) {
		return dt != null ? dt.format(DT_FORMATTER) : null;
	}

	public static LocalDateTime parseDateTime(String raw, boolean endOfDay) {
		if (!StringUtils.hasText(raw)) {
			return null;
		}
		String trimmed = raw.trim();
		try {
			if (trimmed.length() == 10) {
				LocalDate d = LocalDate.parse(trimmed);
				return endOfDay ? d.atTime(23, 59, 59) : d.atStartOfDay();
			}
			return LocalDateTime.parse(trimmed.replace('T', ' '), DT_FORMATTER);
		} catch (Exception e) {
			return null;
		}
	}
}
