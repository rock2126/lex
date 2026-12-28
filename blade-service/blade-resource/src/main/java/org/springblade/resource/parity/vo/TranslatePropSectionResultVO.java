package org.springblade.resource.parity.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class TranslatePropSectionResultVO {
	private Map<String, Map<String, Object>> translated;
}
