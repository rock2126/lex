package org.springblade.resource.parity.vo;

import lombok.Data;

import java.util.List;

@Data
public class DownloadJobListVO {
	private List<DownloadJobVO> records;
	private long total;
}
