package org.springblade.system.parity.vo;

import lombok.Data;

import java.util.List;

@Data
public class ManagerApiKeyListVO {
	private List<ManagerApiKeyVO> records;
	private long total;
	private long managerCount;
	private long tradingCount;
}
