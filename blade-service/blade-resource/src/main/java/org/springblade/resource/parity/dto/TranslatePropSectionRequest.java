package org.springblade.resource.parity.dto;

import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
public class TranslatePropSectionRequest {
	private String sourceLanguage;
	private List<String> targetLanguages;
	private String section;
	private Map<String, Object> fields;
}
