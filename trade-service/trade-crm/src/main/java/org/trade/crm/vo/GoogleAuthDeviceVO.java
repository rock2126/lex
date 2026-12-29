package org.trade.crm.vo;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

import java.util.Date;

@Data
public class GoogleAuthDeviceVO {

	@Schema(description = "验证器绑定记录ID")
	@JsonSerialize(using = ToStringSerializer.class)
	private Long id;

	@Schema(description = "验证器备注名")
	private String label;

	@Schema(description = "绑定时间")
	@JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss", timezone = "GMT+8")
	private Date createTime;

	@Schema(description = "最近使用时间")
	@JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss", timezone = "GMT+8")
	private Date lastUsedTime;
}
