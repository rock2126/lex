package org.springblade.resource.parity.dto;

import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
public class CreateDownloadExportRequest {
	private String moduleCode;
	private String moduleEnglishName;
	private String rowCount;
	private Map<String, Object> filters;
	private List<String> visibleColumns;
}
