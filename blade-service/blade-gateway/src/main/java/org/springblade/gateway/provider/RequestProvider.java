/*
 *      Copyright (c) 2018-2028, Chill Zhuang All rights reserved.
 *
 *  Redistribution and use in source and binary forms, with or without
 *  modification, are permitted provided that the following conditions are met:
 *
 *  Redistributions of source code must retain the above copyright notice,
 *  this list of conditions and the following disclaimer.
 *  Redistributions in binary form must reproduce the above copyright
 *  notice, this list of conditions and the following disclaimer in the
 *  documentation and/or other materials provided with the distribution.
 *  Neither the name of the dreamlu.net developer nor the names of its
 *  contributors may be used to endorse or promote products derived from
 *  this software without specific prior written permission.
 *  Author: Chill 庄骞 (smallchill@163.com)
 */
package org.springblade.gateway.provider;

import org.springframework.cloud.gateway.support.ServerWebExchangeUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.util.MultiValueMap;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;

/**
 * RequestProvider
 *
 * @author Chill
 */
public class RequestProvider {

	public static final String API_KEY_HEADER = "X-API-Key";

	public static boolean privatePayload(String path) {
		return path.contains("/crmApi/client/") || path.contains("/crmClient/")
			|| path.contains("/coreApi/account/") || path.contains("/paymentApi/report/funding/")
			|| path.contains("/manager-api-key/") || path.contains("/integrations/")
			|| path.contains("/crmApi/manager/checkGoogleCode")
			|| path.contains("/agent/v1/whoami");
	}

	/**
	 * Redacts raw API Key headers so plaintext credentials are never written to gateway logs.
	 */
	public static String redactHeaderValue(String headerName, String rawValue) {
		if (rawValue == null) {
			return "[REDACTED]";
		}
		if (API_KEY_HEADER.equalsIgnoreCase(headerName)) {
			return redactApiKeyToken(rawValue.trim());
		}
		if (HttpHeaders.AUTHORIZATION.equalsIgnoreCase(headerName)) {
			String trimmed = rawValue.trim();
			if (trimmed.length() > 7 && trimmed.substring(0, 7).equalsIgnoreCase("Bearer ")) {
				String token = trimmed.substring(7).trim();
				if (isLexApiKeyPrefix(token)) {
					return "Bearer " + redactApiKeyToken(token);
				}
			}
			if (isLexApiKeyPrefix(trimmed)) {
				return redactApiKeyToken(trimmed);
			}
		}
		return rawValue;
	}

	public static List<String> redactHeaderValues(String headerName, List<String> values) {
		if (values == null || values.isEmpty()) {
			return List.of();
		}
		if (!API_KEY_HEADER.equalsIgnoreCase(headerName) && !HttpHeaders.AUTHORIZATION.equalsIgnoreCase(headerName)) {
			return values;
		}
		return values.stream().map(v -> redactHeaderValue(headerName, v)).toList();
	}

	private static boolean isLexApiKeyPrefix(String token) {
		if (token == null) {
			return false;
		}
		String lower = token.toLowerCase(Locale.ROOT);
		return lower.startsWith("lex_mk_") || lower.startsWith("lex_tk_") || lower.startsWith("lex_");
	}

	private static String redactApiKeyToken(String token) {
		if (token == null || token.isEmpty()) {
			return "[REDACTED]";
		}
		String lower = token.toLowerCase(Locale.ROOT);
		if (lower.startsWith("lex_mk_")) {
			return "lex_mk_***";
		}
		if (lower.startsWith("lex_tk_")) {
			return "lex_tk_***";
		}
		if (lower.startsWith("lex_")) {
			return "lex_***";
		}
		return "[REDACTED]";
	}

	/**
	 * 获取原始url
	 *
	 * @param exchange
	 * @return
	 */
	public static String getOriginalRequestUrl(ServerWebExchange exchange) {
		ServerHttpRequest request = exchange.getRequest();
		LinkedHashSet<URI> uris = exchange.getAttribute(ServerWebExchangeUtils.GATEWAY_ORIGINAL_REQUEST_URL_ATTR);
		URI requestUri = (uris == null || uris.isEmpty()) ? request.getURI() : uris.stream().findFirst().orElse(request.getURI());
		MultiValueMap<String, String> queryParams = request.getQueryParams();
		return UriComponentsBuilder.fromPath(requestUri.getRawPath()).queryParams(queryParams).build().toUriString();
	}

}
