package org.trade.market.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
@TableName("trade_quote_sync_task")
public class QuoteSyncTaskEntity implements Serializable {
	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;
	private String tenantId;
	private String configId;
	private LocalDateTime startTime;
	private LocalDateTime endTime;
	private String status;
	private String server;
	private String account;
	private String dataType;
	private String mode;
	private String fromTime;
	private String toTime;
	private Integer onlyQuoteSession;
	private String symbolSummary;
	private String symbolsJson;
	private Integer totalSymbols;
	private Integer successSymbols;
	private Integer failedSymbols;
	private Integer progressPercent;
	private String operator;
	private String errorSummary;
	private Long createUser;
	private LocalDateTime createTime;
	private Long updateUser;
	private LocalDateTime updateTime;
	@TableLogic
	private Integer isDeleted;
}
