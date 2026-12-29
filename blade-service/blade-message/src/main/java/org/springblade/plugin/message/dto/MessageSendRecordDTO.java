package org.springblade.plugin.message.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;
import org.springblade.plugin.message.enums.MessageStatusEnum;
import org.springframework.format.annotation.DateTimeFormat;

import java.util.Date;
import java.util.List;

@Data
public class MessageSendRecordDTO {
	@DateTimeFormat(pattern = "yyyy-MM-dd HH:mm:ss")
	@Schema(description = "开始时间")
	private Date startTime;

	@Schema(description = "结束时间")
	@DateTimeFormat(pattern = "yyyy-MM-dd HH:mm:ss")
	private Date endTime;

	@Schema(description = "状态（SENDING待发送，SUCCESS已发送，FAIL发送失败）")
	private MessageStatusEnum status;

	@Schema(description = "多选发送状态")
	private List<MessageStatusEnum> statuses;

	@Schema(description = "标题")
	private String title;

	@Schema(description = "发布人账号、接收人或组 ID")
	private String actor;

}
