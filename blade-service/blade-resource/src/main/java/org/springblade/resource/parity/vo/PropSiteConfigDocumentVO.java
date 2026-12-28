package org.springblade.resource.parity.vo;

import lombok.Data;

import java.util.Map;

@Data
public class PropSiteConfigDocumentVO {
	private String version;
	private String publishStatus;
	private String publishedAt;
	private String updatedAt;
	private Map<String, Map<String, Object>> locales;
}
