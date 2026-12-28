package org.trade.crm.parity.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
@TableName("trade_feedback")
public class FeedbackEntity implements Serializable {

	@TableId(value = "id", type = IdType.ASSIGN_ID)
	private Long id;

	private String tenantId;

	private Long clientId;

	private String clientName;

	private String content;

	private String contact;

	/** PENDING | REPLIED | ARCHIVED */
	private String status;

	private String replyContent;

	private String replyBy;

	private LocalDateTime replyTime;

	private Long createUser;

	private LocalDateTime createTime;

	private Long updateUser;

	private LocalDateTime updateTime;

	@TableLogic
	private Integer isDeleted;
}
