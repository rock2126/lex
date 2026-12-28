package org.springblade.resource.parity.dto;

import lombok.Data;

import java.util.Map;

@Data
public class SavePropSectionRequest {
	private String language;
	private String section;
	private Map<String, Object> data;
}
